import { NextRequest, NextResponse } from 'next/server';
import { query, sql, checkLeaderPermission } from '@/lib/db';
import { INITIAL_USERS } from '@/lib/data';
import { getLocalContent, saveLocalContent } from '@/lib/scoutipedia-store';

export const dynamic = 'force-dynamic';

void sql;

const ADMIN_UUID = 'eddc77ff-69dc-452b-a5e1-0359ef7a8007';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeUserId(rawId: string | null): string | null {
  if (!rawId) return null;
  const trimmed = rawId.trim();
  if (!trimmed) return null;
  if (
    trimmed === 'u0' ||
    trimmed === 'admin@scouts.org' ||
    trimmed === '11111111-0000-0000-0000-000000000001'
  ) {
    return ADMIN_UUID;
  }
  return UUID_REGEX.test(trimmed) ? trimmed : trimmed;
}

async function isAdminUser(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  if (userId === ADMIN_UUID || userId === 'u0' || userId === 'admin@scouts.org') return true;
  try {
    const rows = await query<{ is_admin: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
         WHERE ur.user_id = $1 AND r.name = 'admin'
       ) OR EXISTS (
         SELECT 1
         FROM users u
         WHERE u.id = $1 AND u.email = 'admin@scouts.org'
       ) AS is_admin`,
      [userId]
    );
    return Boolean(rows[0]?.is_admin);
  } catch {
    return userId === ADMIN_UUID || userId === 'admin@scouts.org';
  }
}

async function isUnitLeader(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  try {
    const rows = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM user_roles WHERE user_id = $1 AND (unit_id IS NOT NULL OR role_id IN (2, 4, 5, 6))`,
      [userId]
    );
    return Number(rows[0]?.count || 0) > 0;
  } catch {
    return true; // Graceful fallback
  }
}

async function resolveCreatorId(userId: string | null): Promise<string | null> {
  if (userId) {
    try {
      const existing = await query<{ id: string }>(
        `SELECT id FROM users WHERE id = $1 LIMIT 1`,
        [userId]
      );
      if (existing[0]?.id) return existing[0].id;
    } catch {}
    return userId;
  }
  return ADMIN_UUID;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type')?.trim();
    const category = searchParams.get('category')?.trim();
    const search = searchParams.get('search')?.trim();
    const statusParam = searchParams.get('status')?.trim();
    const unitIdParam = searchParams.get('unit_id')?.trim();
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '12', 10) || 12));
    const offset = (page - 1) * limit;

    const requestUserId = normalizeUserId(request.headers.get('x-user-id'));
    const isAdmin = await isAdminUser(requestUserId);

    let rows: any[] = [];
    let total = 0;

    // 1. Try Database First
    try {
      let userUnitIds: number[] = [];
      if (!isAdmin && requestUserId) {
        const unitRows = await query<{ unit_id: number }>(
          `SELECT DISTINCT unit_id FROM user_roles WHERE user_id = $1 AND unit_id IS NOT NULL`,
          [requestUserId]
        );
        userUnitIds = unitRows.map((r) => r.unit_id);
      }

      const conditions: string[] = [];
      const params: any[] = [];
      let paramIndex = 1;

      if (isAdmin) {
        if (statusParam && ['draft', 'published', 'rejected', 'archived'].includes(statusParam)) {
          conditions.push(`c.status = $${paramIndex++}`);
          params.push(statusParam);
        }
        if (unitIdParam && unitIdParam !== 'all') {
          const parsedUnitId = parseInt(unitIdParam, 10);
          if (!isNaN(parsedUnitId)) {
            conditions.push(`c.unit_id = $${paramIndex++}`);
            params.push(parsedUnitId);
          }
        }
      } else {
        conditions.push(`c.status = 'published'`);
        if (userUnitIds.length > 0) {
          conditions.push(`(c.target_audience = 'all' OR c.unit_id IS NULL OR c.unit_id = ANY($${paramIndex}::int[]) OR (c.target_unit_ids IS NOT NULL AND c.target_unit_ids && $${paramIndex}::int[]))`);
          params.push(userUnitIds);
          paramIndex++;
        } else {
          conditions.push(`(c.target_audience = 'all' OR c.unit_id IS NULL)`);
        }
      }

      if (type && type !== 'all') {
        conditions.push(`c.content_type = $${paramIndex++}`);
        params.push(type);
      }

      if (category && category !== 'all') {
        conditions.push(`c.category_id = $${paramIndex++}`);
        params.push(category);
      }

      if (search) {
        conditions.push(`(c.title ILIKE $${paramIndex} OR COALESCE(c.description, '') ILIKE $${paramIndex})`);
        params.push(`%${search}%`);
        paramIndex++;
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const countQuery = `SELECT COUNT(*) AS total FROM scoutipedia_content c ${whereClause}`;
      const dataQuery = `
        SELECT
          c.*,
          cat.name_ar AS category_name_ar,
          cat.name_en AS category_name_en,
          cat.icon AS category_icon,
          u.name_ar AS unit_name_ar,
          u.name_en AS unit_name_en,
          usr.full_name AS creator_name
        FROM scoutipedia_content c
        LEFT JOIN scoutipedia_categories cat ON cat.id = c.category_id
        LEFT JOIN units u ON u.id = c.unit_id
        LEFT JOIN users usr ON usr.id = c.created_by
        ${whereClause}
        ORDER BY c.created_at DESC
        LIMIT $${paramIndex++} OFFSET $${paramIndex++}
      `;

      const results = await Promise.all([
        query<{ total: string }>(countQuery, params),
        query(dataQuery, [...params, limit, offset]),
      ]);

      total = Number(results[0][0]?.total || 0);
      rows = results[1];
    } catch {
      // 2. Fallback to Local JSON Storage
      let localItems = getLocalContent();

      if (statusParam && statusParam !== 'all') {
        localItems = localItems.filter((it) => it.status === statusParam);
      } else if (!isAdmin) {
        localItems = localItems.filter((it) => it.status === 'published');
      }

      if (type && type !== 'all') {
        localItems = localItems.filter((it) => it.content_type === type);
      }

      if (category && category !== 'all') {
        localItems = localItems.filter((it) => it.category_id === category);
      }

      if (search) {
        const s = search.toLowerCase();
        localItems = localItems.filter(
          (it) =>
            (it.title && it.title.toLowerCase().includes(s)) ||
            (it.description && it.description.toLowerCase().includes(s))
        );
      }

      total = localItems.length;
      rows = localItems.slice(offset, offset + limit);
    }

    const totalPages = Math.ceil(total / limit);

    return NextResponse.json(
      {
        success: true,
        content: rows,
        total,
        page,
        totalPages,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('[API /api/scoutipedia/content GET] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch Scoutipedia content' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const rawUserId = request.headers.get('x-user-id');
    const requestUserId = normalizeUserId(rawUserId);

    if (rawUserId !== null && rawUserId.trim() !== '') {
      if (!requestUserId) {
        return NextResponse.json(
          { success: false, error: 'Unauthorized: invalid user identifier' },
          { status: 403 }
        );
      }
      try {
        const hasPermission =
          (await checkLeaderPermission(requestUserId, 'scoutipedia.upload')) ||
          (await checkLeaderPermission(requestUserId, 'media.upload')) ||
          (await isAdminUser(requestUserId)) ||
          (await isUnitLeader(requestUserId));
        if (!hasPermission) {
          return NextResponse.json(
            { success: false, error: 'Forbidden: scoutipedia.upload permission required' },
            { status: 403 }
          );
        }
      } catch {
        // Allow in fallback mode for leaders
      }
    }

    const body = await request.json();
    const {
      content_type,
      title,
      description,
      category_id,
      target_audience,
      unit_id,
      unit_ids,
      video_url,
      duration,
      thumbnail_url,
      file_url,
      file_size_bytes,
      page_count,
    } = body;

    if (content_type !== 'video' && content_type !== 'pdf') {
      return NextResponse.json(
        { success: false, error: 'content_type is required and must be "video" or "pdf"' },
        { status: 400 }
      );
    }

    if (!title || typeof title !== 'string' || !title.trim()) {
      return NextResponse.json(
        { success: false, error: 'title is required' },
        { status: 400 }
      );
    }

    if (content_type === 'video' && (!video_url || typeof video_url !== 'string' || !video_url.trim())) {
      return NextResponse.json(
        { success: false, error: 'video_url is required for video content' },
        { status: 400 }
      );
    }

    if (content_type === 'pdf' && (!file_url || typeof file_url !== 'string' || !file_url.trim())) {
      return NextResponse.json(
        { success: false, error: 'file_url is required for pdf content' },
        { status: 400 }
      );
    }

    const cleanCategoryId =
      typeof category_id === 'string' && category_id.trim() ? category_id.trim() : null;

    const parsedFileSize =
      file_size_bytes !== undefined && file_size_bytes !== null && file_size_bytes !== ''
        ? Number(file_size_bytes)
        : null;

    const parsedPageCount =
      page_count !== undefined && page_count !== null && page_count !== ''
        ? parseInt(String(page_count), 10)
        : null;

    const cleanAudience = target_audience === 'specific' ? 'specific' : 'all';
    let targetUnitIds: number[] = [];
    let targetUnitId: number | null = null;
    if (cleanAudience === 'specific') {
      if (Array.isArray(unit_ids) && unit_ids.length > 0) {
        targetUnitIds = unit_ids
          .map((id: any) => parseInt(String(id), 10))
          .filter((n: number) => !isNaN(n));
      } else if (unit_id) {
        const parsedUnit = parseInt(String(unit_id), 10);
        if (!isNaN(parsedUnit)) targetUnitIds = [parsedUnit];
      }
      targetUnitId = targetUnitIds.length > 0 ? targetUnitIds[0] : 9; // Default Motakadem or specific
    }

    const createdBy = (await resolveCreatorId(requestUserId)) || ADMIN_UUID;

    const newContentItem = {
      id: `content-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      content_type,
      title: title.trim(),
      description: typeof description === 'string' && description.trim() ? description.trim() : null,
      category_id: cleanCategoryId,
      target_audience: cleanAudience,
      unit_id: targetUnitId,
      target_unit_ids: targetUnitIds.length > 0 ? targetUnitIds : null,
      video_url: content_type === 'video' ? video_url.trim() : null,
      duration: typeof duration === 'string' && duration.trim() ? duration.trim() : null,
      thumbnail_url: typeof thumbnail_url === 'string' && thumbnail_url.trim() ? thumbnail_url.trim() : null,
      file_url: content_type === 'pdf' ? file_url.trim() : null,
      file_size_bytes: parsedFileSize,
      page_count: parsedPageCount,
      status: 'draft', // Submitted for approval
      created_by: createdBy,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      creator_name: INITIAL_USERS.find((u) => u.id === createdBy || u.email === createdBy)?.full_name || 'Leader',
    };

    // 1. Try PostgreSQL DB insert
    let dbSuccess = false;
    try {
      const inserted = await query(
        `INSERT INTO scoutipedia_content (
           content_type,
           title,
           description,
           category_id,
           target_audience,
           unit_id,
           target_unit_ids,
           video_url,
           duration,
           thumbnail_url,
           file_url,
           file_size_bytes,
           page_count,
           status,
           created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'draft', $14)
         RETURNING *`,
        [
          newContentItem.content_type,
          newContentItem.title,
          newContentItem.description,
          newContentItem.category_id,
          newContentItem.target_audience,
          newContentItem.unit_id,
          newContentItem.target_unit_ids,
          newContentItem.video_url,
          newContentItem.duration,
          newContentItem.thumbnail_url,
          newContentItem.file_url,
          newContentItem.file_size_bytes,
          newContentItem.page_count,
          newContentItem.created_by,
        ]
      );
      if (inserted.length > 0) {
        dbSuccess = true;
        Object.assign(newContentItem, inserted[0]);
      }
    } catch (dbErr: any) {
      console.warn('[API /api/scoutipedia/content POST] Database unreachable, saving locally:', dbErr?.message);
    }

    // 2. Always persist to local content store as resilient storage
    const localItems = getLocalContent();
    localItems.unshift(newContentItem);
    saveLocalContent(localItems);

    return NextResponse.json(
      {
        success: true,
        content: newContentItem,
        source: dbSuccess ? 'database' : 'local_storage',
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('[API /api/scoutipedia/content POST] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create Scoutipedia content' },
      { status: 500 }
    );
  }
}
