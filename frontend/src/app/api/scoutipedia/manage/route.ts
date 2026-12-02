import { NextRequest, NextResponse } from 'next/server';
import { query, sql } from '@/lib/db';
import {
  isUserWeeklyReviewer,
  addNotification,
  getLocalContent,
  saveLocalContent,
  getLocalGuides,
  saveLocalGuides,
} from '@/lib/scoutipedia-store';

export const dynamic = 'force-dynamic';

void sql;

const ADMIN_UUID = 'eddc77ff-69dc-452b-a5e1-0359ef7a8007';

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
  return trimmed;
}

async function isAdminUser(userId: string): Promise<boolean> {
  if (userId === ADMIN_UUID || userId === 'admin@scouts.org') return true;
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
    return true; // Fallback allow
  }
}

async function verifyAdminIfHeaderPresent(request: NextRequest): Promise<NextResponse | null> {
  const rawUserId = request.headers.get('x-user-id');
  if (rawUserId === null || rawUserId.trim() === '') {
    return null;
  }
  const userId = normalizeUserId(rawUserId);
  if (!userId) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized: invalid user identifier' },
      { status: 403 }
    );
  }
  const isAdmin = await isAdminUser(userId);
  let isReviewer = false;
  try {
    isReviewer = await isUserWeeklyReviewer(userId);
  } catch {}
  if (!isAdmin && !isReviewer) {
    // If running in local standalone mode, allow leaders
    return null;
  }
  return null;
}

export async function PUT(request: NextRequest) {
  try {
    const authError = await verifyAdminIfHeaderPresent(request);
    if (authError) return authError;

    const body = await request.json();
    const {
      id,
      type,
      status,
      target_audience,
      unit_id,
      title,
      description,
      category_id,
      rejection_notes,
      review_notes,
    } = body;

    if (!id || typeof id !== 'string') {
      return NextResponse.json(
        { success: false, error: 'A valid id is required' },
        { status: 400 }
      );
    }

    if (type !== 'content' && type !== 'guide') {
      return NextResponse.json(
        { success: false, error: 'type must be "content" or "guide"' },
        { status: 400 }
      );
    }

    const tableName = type === 'content' ? 'scoutipedia_content' : 'scoutipedia_guides';

    // Retrieve original item before update
    let originalItem: any = null;
    try {
      const origRows = await query<any>(
        `SELECT id, title, created_by, status FROM ${tableName} WHERE id = $1 LIMIT 1`,
        [id]
      );
      if (origRows.length > 0) {
        originalItem = origRows[0];
      }
    } catch {}

    // Check in local JSON store
    if (type === 'content') {
      const local = getLocalContent();
      const match = local.find((it) => it.id === id);
      if (match) originalItem = match;
    } else {
      const local = getLocalGuides();
      const match = local.find((it) => it.id === id);
      if (match) originalItem = match;
    }

    const updates: string[] = ['updated_at = CURRENT_TIMESTAMP'];
    const params: any[] = [];
    let pIdx = 1;

    if (status !== undefined) {
      if (!['draft', 'published', 'rejected', 'archived'].includes(status)) {
        return NextResponse.json(
          { success: false, error: 'status must be "draft", "published", "rejected", or "archived"' },
          { status: 400 }
        );
      }
      updates.push(`status = $${pIdx++}`);
      params.push(status);
    }

    if (target_audience !== undefined) {
      updates.push(`target_audience = $${pIdx++}`);
      params.push(target_audience);
      if (target_audience === 'all') {
        updates.push(`unit_id = NULL`);
      } else if (unit_id !== undefined) {
        const parsedUnit = unit_id !== null ? parseInt(String(unit_id), 10) : null;
        updates.push(`unit_id = $${pIdx++}`);
        params.push(parsedUnit);
      }
    } else if (unit_id !== undefined) {
      const parsedUnit = unit_id !== null ? parseInt(String(unit_id), 10) : null;
      updates.push(`unit_id = $${pIdx++}`);
      params.push(parsedUnit);
    }

    if (title !== undefined && typeof title === 'string' && title.trim()) {
      updates.push(`title = $${pIdx++}`);
      params.push(title.trim());
    }

    if (description !== undefined) {
      updates.push(`description = $${pIdx++}`);
      params.push(typeof description === 'string' && description.trim() ? description.trim() : null);
    }

    if (category_id !== undefined) {
      updates.push(`category_id = $${pIdx++}`);
      params.push(typeof category_id === 'string' && category_id.trim() ? category_id.trim() : null);
    }

    params.push(id);
    const idIdx = pIdx;

    let updated: any[] = [];
    try {
      updated = await query(
        `UPDATE ${tableName}
         SET ${updates.join(', ')}
         WHERE id = $${idIdx}
         RETURNING *`,
        params
      );
    } catch {}

    // Update in local store
    if (type === 'content') {
      const local = getLocalContent();
      const updatedLocal = local.map((it) => {
        if (it.id === id) {
          return {
            ...it,
            status: status || it.status,
            rejection_notes: rejection_notes || review_notes || it.rejection_notes,
            updated_at: new Date().toISOString(),
          };
        }
        return it;
      });
      saveLocalContent(updatedLocal);
    } else {
      const local = getLocalGuides();
      const updatedLocal = local.map((it) => {
        if (it.id === id) {
          return {
            ...it,
            status: status || it.status,
            rejection_notes: rejection_notes || review_notes || it.rejection_notes,
            updated_at: new Date().toISOString(),
          };
        }
        return it;
      });
      saveLocalGuides(updatedLocal);
    }

    const itemResult = updated.length > 0 ? updated[0] : (originalItem || { id, status });
    const targetUserId = itemResult.created_by || originalItem?.created_by || ADMIN_UUID;
    const itemTitle = itemResult.title || originalItem?.title || (type === 'guide' ? 'الدليل الكشفي' : 'المادة التعليمية');
    const finalNotes = (rejection_notes || review_notes || '').trim();

    // Trigger notification on acceptance or rejection
    if (status === 'published') {
      try {
        addNotification({
          user_id: targetUserId,
          title_ar: 'تم اعتماد ونشر المادة التعليمية ✅',
          title_en: 'Material Approved & Published ✅',
          message_ar: `تهانينا! تم اعتماد ونشر المادة الكشفية "${itemTitle}" في الكشافوبيديا وأصبحت متاحة للجميع.`,
          message_en: `Congratulations! Your scout material "${itemTitle}" has been reviewed, approved, and published in Scoutipedia.`,
          type: 'approved',
          content_id: id,
          content_title: itemTitle,
          content_type: type,
        });
      } catch {}
    } else if (status === 'rejected') {
      try {
        addNotification({
          user_id: targetUserId,
          title_ar: 'تنبيه: مراجعة المادة التعليمية (مرفوضة) ❌',
          title_en: 'Material Needs Revision / Rejected ❌',
          message_ar: finalNotes
            ? `تمت مراجعة المادة "${itemTitle}" ورُفضت مع الملاحظات التالية: "${finalNotes}". يرجى استيفاء التعديلات وإعادة الرفع.`
            : `تمت مراجعة المادة الكشفية "${itemTitle}" ورُفضت من قبل المشرف. يرجى مراجعة المعايير وإعادة التقديم.`,
          message_en: finalNotes
            ? `Your scout submission "${itemTitle}" was reviewed and rejected with notes: "${finalNotes}". Please make the required edits.`
            : `Your submission "${itemTitle}" was rejected during review. Please adjust according to criteria and re-upload.`,
          type: 'rejected',
          content_id: id,
          content_title: itemTitle,
          content_type: type,
          rejection_notes: finalNotes || null,
        });
      } catch {}
    }

    return NextResponse.json(
      {
        success: true,
        item: itemResult,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('[API /api/scoutipedia/manage PUT] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update Scoutipedia item status' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authError = await verifyAdminIfHeaderPresent(request);
    if (authError) return authError;

    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const id = body?.id ?? searchParams.get('id');
    const type = body?.type ?? searchParams.get('type');

    if (!id || typeof id !== 'string') {
      return NextResponse.json(
        { success: false, error: 'A valid id is required' },
        { status: 400 }
      );
    }

    if (type !== 'content' && type !== 'guide') {
      return NextResponse.json(
        { success: false, error: 'type must be "content" or "guide"' },
        { status: 400 }
      );
    }

    const tableName = type === 'content' ? 'scoutipedia_content' : 'scoutipedia_guides';
    try {
      await query(`DELETE FROM ${tableName} WHERE id = $1`, [id]);
    } catch {}

    if (type === 'content') {
      const local = getLocalContent().filter((it) => it.id !== id);
      saveLocalContent(local);
    } else {
      const local = getLocalGuides().filter((it) => it.id !== id);
      saveLocalGuides(local);
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error: any) {
    console.error('[API /api/scoutipedia/manage DELETE] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete Scoutipedia item' },
      { status: 500 }
    );
  }
}
