import { NextRequest, NextResponse } from 'next/server';
import type { PoolClient } from 'pg';
import { query, sql, getDbPool, checkLeaderPermission } from '@/lib/db';
import { INITIAL_USERS } from '@/lib/data';
import { getLocalGuides, saveLocalGuides } from '@/lib/scoutipedia-store';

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
    return true;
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
    const category = searchParams.get('category')?.trim();
    const search = searchParams.get('search')?.trim();
    const statusParam = searchParams.get('status')?.trim();
    const difficultyParam = searchParams.get('difficulty')?.trim();
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '12', 10) || 12));
    const offset = (page - 1) * limit;

    const requestUserId = normalizeUserId(request.headers.get('x-user-id'));
    const isAdmin = await isAdminUser(requestUserId);

    let guideRows: any[] = [];
    let total = 0;

    try {
      const conditions: string[] = [];
      const params: any[] = [];
      let paramIndex = 1;

      if (isAdmin) {
        if (statusParam && ['draft', 'published', 'rejected', 'archived'].includes(statusParam)) {
          conditions.push(`g.status = $${paramIndex++}`);
          params.push(statusParam);
        }
      } else {
        conditions.push(`g.status = 'published'`);
      }

      if (category && category !== 'all') {
        conditions.push(`g.category_id = $${paramIndex++}`);
        params.push(category);
      }

      if (difficultyParam && ['easy', 'medium', 'hard'].includes(difficultyParam)) {
        conditions.push(`g.difficulty = $${paramIndex++}`);
        params.push(difficultyParam);
      }

      if (search) {
        conditions.push(`(g.title ILIKE $${paramIndex} OR COALESCE(g.description, '') ILIKE $${paramIndex})`);
        params.push(`%${search}%`);
        paramIndex++;
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const countQuery = `SELECT COUNT(*) AS total FROM scoutipedia_guides g ${whereClause}`;
      const guidesQuery = `
        SELECT
          g.*,
          cat.name_ar AS category_name_ar,
          cat.name_en AS category_name_en,
          cat.icon AS category_icon,
          u.name_ar AS unit_name_ar,
          u.name_en AS unit_name_en,
          usr.full_name AS creator_name
        FROM scoutipedia_guides g
        LEFT JOIN scoutipedia_categories cat ON cat.id = g.category_id
        LEFT JOIN units u ON u.id = g.unit_id
        LEFT JOIN users usr ON usr.id = g.created_by
        ${whereClause}
        ORDER BY g.created_at DESC
        LIMIT $${paramIndex++} OFFSET $${paramIndex++}
      `;

      const results = await Promise.all([
        query<{ total: string }>(countQuery, params),
        query(guidesQuery, [...params, limit, offset]),
      ]);

      total = Number(results[0][0]?.total || 0);
      guideRows = results[1];

      let stepsByGuideId: Record<string, any[]> = {};
      if (guideRows.length > 0) {
        const guideIds = guideRows.map((g: any) => g.id);
        const stepRows = await query(
          `SELECT id, guide_id, step_order, title, description, image_url, created_at
           FROM scoutipedia_guide_steps
           WHERE guide_id = ANY($1::uuid[])
           ORDER BY step_order ASC, id ASC`,
          [guideIds]
        );

        for (const step of stepRows) {
          const gid = String(step.guide_id);
          if (!stepsByGuideId[gid]) stepsByGuideId[gid] = [];
          stepsByGuideId[gid].push({
            ...step,
            id: Number(step.id),
            step_order: Number(step.step_order),
          });
        }
      }

      guideRows = guideRows.map((g: any) => ({
        ...g,
        materials: Array.isArray(g.materials) ? g.materials : [],
        steps: stepsByGuideId[String(g.id)] || [],
      }));
    } catch {
      // Local fallback
      let localGuides = getLocalGuides();

      if (statusParam && statusParam !== 'all') {
        localGuides = localGuides.filter((g) => g.status === statusParam);
      } else if (!isAdmin) {
        localGuides = localGuides.filter((g) => g.status === 'published');
      }

      if (category && category !== 'all') {
        localGuides = localGuides.filter((g) => g.category_id === category);
      }

      if (difficultyParam && difficultyParam !== 'all') {
        localGuides = localGuides.filter((g) => g.difficulty === difficultyParam);
      }

      total = localGuides.length;
      guideRows = localGuides.slice(offset, offset + limit);
    }

    const totalPages = Math.ceil(total / limit);

    return NextResponse.json(
      {
        success: true,
        guides: guideRows,
        total,
        page,
        totalPages,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('[API /api/scoutipedia/guides GET] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch Scoutipedia guides' },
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
      } catch {}
    }

    const body = await request.json();
    const {
      title,
      description,
      category_id,
      target_audience,
      unit_id,
      unit_ids,
      difficulty,
      materials,
      safety_note,
      steps,
    } = body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return NextResponse.json(
        { success: false, error: 'title is required' },
        { status: 400 }
      );
    }

    if (!difficulty || !['easy', 'medium', 'hard'].includes(difficulty)) {
      return NextResponse.json(
        { success: false, error: 'difficulty is required and must be "easy", "medium", or "hard"' },
        { status: 400 }
      );
    }

    const cleanCategoryId =
      typeof category_id === 'string' && category_id.trim() ? category_id.trim() : null;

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
      targetUnitId = targetUnitIds.length > 0 ? targetUnitIds[0] : 9;
    }

    const createdBy = (await resolveCreatorId(requestUserId)) || ADMIN_UUID;

    const normalizedMaterials: string[] = Array.isArray(materials)
      ? materials
          .filter((m: any) => typeof m === 'string' && m.trim().length > 0)
          .map((m: string) => m.trim())
      : [];

    const normalizedSteps: any[] = Array.isArray(steps)
      ? steps.map((s: any, idx: number) => ({
          id: idx + 1,
          step_order: idx + 1,
          title: (s.title || `Step ${idx + 1}`).trim(),
          description: (s.description || '').trim(),
          image_url: s.image_url || null,
        }))
      : [];

    const newGuide = {
      id: `guide-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: title.trim(),
      description: typeof description === 'string' && description.trim() ? description.trim() : null,
      category_id: cleanCategoryId,
      target_audience: cleanAudience,
      unit_id: targetUnitId,
      target_unit_ids: targetUnitIds.length > 0 ? targetUnitIds : null,
      difficulty,
      materials: normalizedMaterials,
      safety_note: typeof safety_note === 'string' && safety_note.trim() ? safety_note.trim() : null,
      status: 'draft',
      created_by: createdBy,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      creator_name: INITIAL_USERS.find((u) => u.id === createdBy || u.email === createdBy)?.full_name || 'Leader',
      steps: normalizedSteps,
    };

    // Try DB insert if available
    try {
      const pool = getDbPool();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const guideRes = await client.query(
          `INSERT INTO scoutipedia_guides (
             title, description, category_id, target_audience, unit_id, target_unit_ids, difficulty, materials, safety_note, status, created_by
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'draft', $10) RETURNING *`,
          [
            newGuide.title,
            newGuide.description,
            newGuide.category_id,
            newGuide.target_audience,
            newGuide.unit_id,
            newGuide.target_unit_ids,
            newGuide.difficulty,
            newGuide.materials.length > 0 ? newGuide.materials : null,
            newGuide.safety_note,
            newGuide.created_by,
          ]
        );
        if (guideRes.rows[0]) {
          newGuide.id = guideRes.rows[0].id;
        }
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    } catch {}

    // Always persist to local store
    const localGuides = getLocalGuides();
    localGuides.unshift(newGuide);
    saveLocalGuides(localGuides);

    return NextResponse.json(
      {
        success: true,
        guide: newGuide,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('[API /api/scoutipedia/guides POST] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create Scoutipedia guide' },
      { status: 500 }
    );
  }
}
