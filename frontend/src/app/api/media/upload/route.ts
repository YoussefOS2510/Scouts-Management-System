import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { getDriveClient, loadOAuthTokens } from '@/lib/google-auth';
import { query, sql } from '@/lib/db';
import { buildActorPermissionContext } from '@/lib/server-permissions';
import { checkPermission } from '@/lib/permissions';
import { matchFolderToUnitId, matchesAssignedEvent } from '@/lib/media-auth';

export const dynamic = 'force-dynamic';

const ROOT_FOLDER_ID = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID || '16J2dvQglurhedNtC6BdwOek6bNcLiAMn';
const YEAR_FOLDER_ID = process.env.GOOGLE_DRIVE_YEAR_FOLDER_ID || '1Rr5ZjtUESEgZBYHnL83n5jxi_x_kCrKY';
const EVENTS_FOLDER_ID = process.env.GOOGLE_DRIVE_EVENTS_FOLDER_ID || '1qTz_YJSTWGujpovGrqS_0M68JQvpnhmN';
const CURRENT_YEAR = process.env.SCOUTS_CURRENT_YEAR || '2026-2027';

function getStagingDir(): string {
  const envDir = process.env.MEDIA_STAGING_DIR;
  if (envDir && path.isAbsolute(envDir)) {
    try {
      if (!fs.existsSync(envDir)) {
        fs.mkdirSync(envDir, { recursive: true });
      }
      return envDir;
    } catch {
      // Fallback if not writable (e.g. read-only filesystem)
    }
  }

  // Safe writable fallback for Serverless (Vercel / AWS Lambda) and local systems: os.tmpdir()
  const fallback = path.join(os.tmpdir(), 'scouts_staging_buffer');
  try {
    if (!fs.existsSync(fallback)) {
      fs.mkdirSync(fallback, { recursive: true });
    }
    return fallback;
  } catch {
    return os.tmpdir();
  }
}

async function findOrCreateFolder(drive: any, folderName: string, parentId?: string): Promise<string> {
  const queryParts = [
    `name = '${folderName.replace(/'/g, "\\'")}'`,
    `mimeType = 'application/vnd.google-apps.folder'`,
    `trashed = false`,
  ];
  if (parentId) {
    queryParts.push(`'${parentId}' in parents`);
  }

  const res = await drive.files.list({
    q: queryParts.join(' and '),
    fields: 'files(id, name)',
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });

  if (res.data.files && res.data.files.length > 0 && res.data.files[0].id) {
    return res.data.files[0].id;
  }

  const createMetadata: any = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    createMetadata.parents = [parentId];
  }

  const created = await drive.files.create({
    requestBody: createMetadata,
    fields: 'id, name',
    supportsAllDrives: true,
  });

  if (!created.data.id) {
    throw new Error(`Failed to create Google Drive folder: ${folderName}`);
  }

  return created.data.id;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const eventName = (formData.get('eventName') as string) || 'General_Event';
    const unitName = (formData.get('unitName') as string) || '';
    const unitIdRaw = formData.get('unitId') as string | null;
    const year = (formData.get('year') as string) || CURRENT_YEAR;

    let targetUnitId = 5;
    if (unitIdRaw && !isNaN(Number(unitIdRaw))) {
      targetUnitId = Number(unitIdRaw);
    } else if (unitName.trim()) {
      try {
        const uRes = await query(`SELECT id FROM units WHERE name_ar = @un OR name_en = @un OR code = @un LIMIT 1`, [
          { name: 'un', type: sql.NVarChar(100), value: unitName.trim() },
        ]);
        if (uRes.length > 0) {
          targetUnitId = Number(uRes[0].id);
        }
      } catch {}
    }

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    // Ensure staging directory exists on local or temporary volume
    const stagingDir = getStagingDir();

    // Write file to local staging buffer
    const tempFileName = `upload_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const stagingPath = path.join(stagingDir, tempFileName);

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    await fs.promises.writeFile(stagingPath, buffer);

    console.log(`[MediaUpload] Staged ${file.name} (${buffer.length} bytes) to ${stagingPath}`);

    const destinationType = (formData.get('destinationType') as string) || 'event';
    const formTargetFolderId = formData.get('targetFolderId') as string | null;
    const targetFolderName = (formData.get('targetFolderName') as string) || (formData.get('eventName') as string) || 'General';
    const targetEventId = (formData.get('eventId') as string | null) || formTargetFolderId;

    const userId =
      (formData.get('userId') as string) ||
      request.headers.get('x-user-id') ||
      request.headers.get('x-actor-user-id') ||
      '';

    if (!userId) {
      await fs.promises.unlink(stagingPath).catch(() => {});
      return NextResponse.json(
        { error: 'Unauthorized: userId is required for media upload' },
        { status: 401 }
      );
    }

    const actorContext = await buildActorPermissionContext(userId);
    if (!checkPermission(actorContext.ctx, 'media.upload')) {
      await fs.promises.unlink(stagingPath).catch(() => {});
      return NextResponse.json(
        { error: 'Forbidden: Missing media.upload permission' },
        { status: 403 }
      );
    }

    if (actorContext.scope.scope_type !== 'global') {
      if (destinationType === 'team') {
        const resolvedTargetUnitId =
          (unitIdRaw && !isNaN(Number(unitIdRaw)) ? Number(unitIdRaw) : null) ??
          matchFolderToUnitId(targetFolderName, formTargetFolderId);

        if (!resolvedTargetUnitId || !actorContext.effectiveUnitIds.includes(resolvedTargetUnitId)) {
          await fs.promises.unlink(stagingPath).catch(() => {});
          return NextResponse.json(
            { error: 'Forbidden: Target team folder is outside your assigned unit_ids scope.' },
            { status: 403 }
          );
        }
        targetUnitId = resolvedTargetUnitId;
      } else {
        const allowedEvents = actorContext.scope.event_ids || [];
        if (
          !matchesAssignedEvent(
            { id: formTargetFolderId, name: targetFolderName, eventId: targetEventId },
            allowedEvents
          )
        ) {
          await fs.promises.unlink(stagingPath).catch(() => {});
          return NextResponse.json(
            { error: 'Forbidden: Target event folder is outside your assigned event_ids scope.' },
            { status: 403 }
          );
        }
      }
    }

    const { drive, authMode, email } = getDriveClient();
    console.log(`[MediaUpload] Using Drive auth mode: ${authMode} (${email})`);

    let finalFolderId = formTargetFolderId;
    let folderPath = '';

    if (!finalFolderId) {
      if (destinationType === 'team') {
        const yearId = YEAR_FOLDER_ID || (await findOrCreateFolder(drive, year, ROOT_FOLDER_ID));
        finalFolderId = await findOrCreateFolder(drive, targetFolderName, yearId);
        folderPath = `/Scouts System/${year}/${targetFolderName}/`;
      } else {
        const yearId = YEAR_FOLDER_ID || (await findOrCreateFolder(drive, year, ROOT_FOLDER_ID));
        const eventsParentId = EVENTS_FOLDER_ID || (await findOrCreateFolder(drive, 'Events', yearId));
        finalFolderId = await findOrCreateFolder(drive, targetFolderName, eventsParentId);
        folderPath = `/Scouts System/${year}/Events/${targetFolderName}/`;
      }
    } else {
      folderPath = destinationType === 'team'
        ? `/Scouts System/${year}/${targetFolderName}/`
        : `/Scouts System/${year}/Events/${targetFolderName}/`;
    }

    // Stream upload to Google Drive
    console.log(`[MediaUpload] Uploading ${file.name} to Drive folder ${targetFolderName} (${finalFolderId})...`);

    const driveResponse = await drive.files.create({
      requestBody: {
        name: file.name,
        parents: [finalFolderId],
      },
      media: {
        mimeType: file.type || 'application/octet-stream',
        body: fs.createReadStream(stagingPath),
      },
      fields: 'id, name, webViewLink, webContentLink, thumbnailLink',
      supportsAllDrives: true,
    });

    const driveFileId = driveResponse.data.id;
    const webViewLink = driveResponse.data.webViewLink;

    // Remove local staging buffer file upon 200 OK
    try {
      if (fs.existsSync(stagingPath)) {
        await fs.promises.unlink(stagingPath);
        console.log(`[MediaUpload] Cleaned up local buffer file: ${stagingPath}`);
      }
    } catch (cleanupErr) {
      console.warn('[MediaUpload] Buffer unlink warning:', cleanupErr);
    }
    // Synchronize metadata with Microsoft SQL Server (ScoutsDB)
    try {
      const yearNum = parseInt(year) || 2026;
      await query(`
        INSERT INTO media_items (unit_id, year, file_name, title_ar, title_en, media_type, url, drive_file_id)
        VALUES (@unitId, @yr, @fn, @title, @title, @mtype, @url, @fid)
      `, [
        { name: 'unitId', type: sql.Int, value: targetUnitId },
        { name: 'yr', type: sql.Int, value: yearNum },
        { name: 'fn', type: sql.NVarChar(255), value: file.name },
        { name: 'title', type: sql.NVarChar(200), value: eventName || file.name },
        { name: 'mtype', type: sql.NVarChar(20), value: file.type.startsWith('video') ? 'video' : 'image' },
        { name: 'url', type: sql.NVarChar(sql.MAX), value: webViewLink || `https://drive.google.com/file/d/${driveFileId}/view` },
        { name: 'fid', type: sql.NVarChar(255), value: driveFileId },
      ]);
    } catch (dbErr) {
      console.warn('[MediaUpload] DB indexing warning:', dbErr);
    }

    return NextResponse.json({
      success: true,
      authMode,
      uploaderAccount: email,
      file: {
        id: driveFileId,
        name: file.name,
        size: file.size,
        mimeType: file.type,
        webViewLink,
        targetFolderId: finalFolderId,
        folderPath,
        uploadedAt: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error('[MediaUpload] Error handling upload:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to upload media to Google Drive' },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const tokens = loadOAuthTokens();
    const { drive, authMode, email } = getDriveClient();

    const res = await drive.files.list({
      q: `'${EVENTS_FOLDER_ID}' in parents and trashed = false`,
      fields: 'files(id, name, mimeType, webViewLink)',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });

    return NextResponse.json({
      year: CURRENT_YEAR,
      rootFolderId: ROOT_FOLDER_ID,
      eventsFolderId: EVENTS_FOLDER_ID,
      authMode,
      uploaderAccount: email,
      isOAuthConnected: Boolean(tokens?.refresh_token),
      eventFolders: res.data.files || [],
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        error: error?.message || 'Failed to fetch Drive events',
        isOAuthConnected: Boolean(loadOAuthTokens()?.refresh_token),
      },
      { status: 200 }
    );
  }
}
