import { NextRequest, NextResponse } from 'next/server';
import { getDriveClient } from '@/lib/google-auth';
import { query, sql } from '@/lib/db';
import { buildActorPermissionContext } from '@/lib/server-permissions';
import { checkPermission } from '@/lib/permissions';
import { matchFolderToUnitId, matchesAssignedEvent, normalizeEventSlug } from '@/lib/media-auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const YEAR_FOLDER_ID = process.env.GOOGLE_DRIVE_YEAR_FOLDER_ID || '1Rr5ZjtUESEgZBYHnL83n5jxi_x_kCrKY';
const EVENTS_FOLDER_ID = process.env.GOOGLE_DRIVE_EVENTS_FOLDER_ID || '1qTz_YJSTWGujpovGrqS_0M68JQvpnhmN';

const DEFAULT_TEAMS = [
  'Ashbal A',
  'Ashbal B',
  'Zahrat A',
  'Zahrat B',
  'Kashafa A',
  'Kashafa B',
  'Morshdat A',
  'Morshdat B',
  'Motakadem',
  'Ra2edat',
  'Gawala',
  'Leadership Staff',
];

const DEFAULT_EVENTS = ['Camp', 'Sports Day', 'Nady Kashfy'];

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userIdParam =
    searchParams.get('userId') ||
    request.headers.get('x-user-id') ||
    request.headers.get('x-actor-user-id') ||
    null;
  const requestedUnitIdParam = searchParams.get('unitId');
  const requestedEventIdParam = searchParams.get('eventId') || searchParams.get('folderId');

  // Resolve actor scope & permission if userId is provided
  let actorContext: Awaited<ReturnType<typeof buildActorPermissionContext>> | null = null;
  if (userIdParam) {
    actorContext = await buildActorPermissionContext(userIdParam);
    const hasMediaAccess =
      checkPermission(actorContext.ctx, 'media.view_all') ||
      checkPermission(actorContext.ctx, 'media.upload');

    if (!hasMediaAccess) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Missing media access permission' },
        { status: 403 }
      );
    }

    if (actorContext.scope.scope_type !== 'global') {
      if (requestedUnitIdParam && !isNaN(Number(requestedUnitIdParam))) {
        const reqUnit = Number(requestedUnitIdParam);
        if (!actorContext.effectiveUnitIds.includes(reqUnit)) {
          return NextResponse.json(
            { success: false, error: 'Forbidden: Requested team folder is outside your assigned scope' },
            { status: 403 }
          );
        }
      }
      if (requestedEventIdParam) {
        const allowedEvents = actorContext.scope.event_ids || [];
        if (
          !matchesAssignedEvent(
            { id: requestedEventIdParam, name: requestedEventIdParam, eventId: requestedEventIdParam },
            allowedEvents
          )
        ) {
          return NextResponse.json(
            { success: false, error: 'Forbidden: Requested event folder is outside your assigned scope' },
            { status: 403 }
          );
        }
      }
    }
  }

  let teamFolders: { id: string; name: string; unit_id: number | null }[] = [];
  let eventFolders: { id: string; name: string; event_id: string }[] = [];
  let isFallback = false;
  let errorDetails: string | undefined;

  try {
    const { drive } = getDriveClient();

    const yearChildrenRes = await drive.files.list({
      q: `'${YEAR_FOLDER_ID}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
      fields: 'files(id, name)',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      pageSize: 50,
    });

    const yearFolders = yearChildrenRes.data.files || [];
    teamFolders = yearFolders
      .filter((f) => f.name !== 'Events')
      .map((f) => ({
        id: f.id!,
        name: f.name!,
        unit_id: matchFolderToUnitId(f.name!, f.id!),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const eventsChildrenRes = await drive.files.list({
      q: `'${EVENTS_FOLDER_ID}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
      fields: 'files(id, name)',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      pageSize: 50,
    });

    eventFolders = (eventsChildrenRes.data.files || [])
      .map((f) => ({
        id: f.id!,
        name: f.name!,
        event_id: normalizeEventSlug(f.name!),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error: any) {
    console.error('[MediaFolders API] Error fetching Drive folders (using DB/defaults):', error?.message);
    isFallback = true;
    errorDetails = error?.message || String(error);
  }

  if (teamFolders.length === 0) {
    teamFolders = DEFAULT_TEAMS.map((name) => {
      const unitId = matchFolderToUnitId(name);
      return {
        id: unitId ? `unit-${unitId}` : `default-${name}`,
        name,
        unit_id: unitId,
      };
    });
  }

  // Merge DB media_events into eventFolders
  try {
    const dbEvents = await query<{ id: string; name: string; drive_folder_id: string | null }>(
      `SELECT id, name, drive_folder_id FROM media_events ORDER BY name ASC`
    );
    if (eventFolders.length === 0) {
      eventFolders = (dbEvents.length > 0
        ? dbEvents
        : DEFAULT_EVENTS.map((name) => ({ id: normalizeEventSlug(name), name, drive_folder_id: null }))
      ).map((e) => ({
        id: e.drive_folder_id || e.id,
        name: e.name,
        event_id: e.id,
      }));
    } else {
      for (const ef of eventFolders) {
        await query(
          `INSERT INTO media_events (id, name, drive_folder_id) VALUES (@id, @name, @dfid)
           ON CONFLICT (id) DO UPDATE SET drive_folder_id = COALESCE(EXCLUDED.drive_folder_id, media_events.drive_folder_id)`,
          [
            { name: 'id', type: sql.NVarChar(150), value: ef.event_id },
            { name: 'name', type: sql.NVarChar(150), value: ef.name },
            { name: 'dfid', type: sql.NVarChar(255), value: ef.id },
          ]
        ).catch(() => {});
      }
      for (const dbe of dbEvents) {
        if (!eventFolders.some((ef) => ef.event_id === dbe.id || ef.name.toLowerCase() === dbe.name.toLowerCase())) {
          eventFolders.push({
            id: dbe.drive_folder_id || dbe.id,
            name: dbe.name,
            event_id: dbe.id,
          });
        }
      }
    }
  } catch {
    if (eventFolders.length === 0) {
      eventFolders = DEFAULT_EVENTS.map((name) => ({
        id: normalizeEventSlug(name),
        name,
        event_id: normalizeEventSlug(name),
      }));
    }
  }

  // Apply strict scope filtering when scope_type !== 'global'
  if (actorContext && actorContext.scope.scope_type !== 'global') {
    const allowedUnitIds = actorContext.effectiveUnitIds;
    const allowedEventIds = actorContext.scope.event_ids || [];

    teamFolders = teamFolders.filter(
      (f) => f.unit_id !== null && allowedUnitIds.includes(f.unit_id)
    );
    eventFolders = eventFolders.filter((f) =>
      matchesAssignedEvent({ id: f.id, name: f.name, eventId: f.event_id }, allowedEventIds)
    );
  }

  return NextResponse.json({
    success: true,
    isFallback,
    ...(errorDetails ? { errorDetails } : {}),
    year: '2026-2027',
    yearFolderId: YEAR_FOLDER_ID,
    eventsFolderId: EVENTS_FOLDER_ID,
    scopeType: actorContext?.scope.scope_type || 'global',
    teams: teamFolders,
    events: eventFolders,
  });
}

// POST: Create a new folder inside the Events container (requires media.manage_events #26)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const folderName = (body.folderName || '').trim();
    const actorUserId =
      body.actorUserId ||
      body.userId ||
      request.headers.get('x-user-id') ||
      request.headers.get('x-actor-user-id') ||
      '';

    if (!actorUserId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: actorUserId is required' },
        { status: 401 }
      );
    }

    const actorContext = await buildActorPermissionContext(actorUserId);
    if (!checkPermission(actorContext.ctx, 'media.manage_events')) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Missing media.manage_events permission' },
        { status: 403 }
      );
    }

    if (!folderName) {
      return NextResponse.json({ error: 'Folder name is required' }, { status: 400 });
    }

    const eventId = normalizeEventSlug(folderName);
    let driveFolderId: string | null = null;
    let alreadyExisted = false;

    try {
      const { drive } = getDriveClient();

      const checkRes = await drive.files.list({
        q: `'${EVENTS_FOLDER_ID}' in parents and name = '${folderName.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
        fields: 'files(id, name)',
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      });

      if (checkRes.data.files && checkRes.data.files.length > 0) {
        driveFolderId = checkRes.data.files[0].id || null;
        alreadyExisted = true;
      } else {
        const created = await drive.files.create({
          requestBody: {
            name: folderName,
            mimeType: 'application/vnd.google-apps.folder',
            parents: [EVENTS_FOLDER_ID],
          },
          fields: 'id, name',
          supportsAllDrives: true,
        });
        driveFolderId = created.data.id || null;
      }
    } catch (driveErr: any) {
      console.warn('[MediaFolders API] Drive offline when creating event folder, persisting in DB:', driveErr?.message);
    }

    await query(
      `
      INSERT INTO media_events (id, name, drive_folder_id, created_by)
      VALUES (@id, @name, @dfid, @createdBy)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        drive_folder_id = COALESCE(EXCLUDED.drive_folder_id, media_events.drive_folder_id)
      `,
      [
        { name: 'id', type: sql.NVarChar(150), value: eventId },
        { name: 'name', type: sql.NVarChar(150), value: folderName },
        { name: 'dfid', type: sql.NVarChar(255), value: driveFolderId },
        { name: 'createdBy', type: sql.UniqueIdentifier, value: actorContext.ctx.userId },
      ]
    );

    return NextResponse.json({
      success: true,
      alreadyExisted,
      folder: {
        id: driveFolderId || eventId,
        event_id: eventId,
        name: folderName,
      },
    });
  } catch (error: any) {
    console.error('[MediaFolders API] Error creating folder:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to create folder on Google Drive' },
      { status: 500 }
    );
  }
}
