import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { INITIAL_USERS } from '@/lib/data';
import {
  type RotationItem,
  loadRotationData,
  saveRotationData,
  getRotationWeekNumber,
} from '@/lib/scoutipedia-store';

export const dynamic = 'force-dynamic';

function getWeekNumber(d: Date = new Date()): number {
  return getRotationWeekNumber(d);
}

export async function GET() {
  try {
    const data = loadRotationData();
    let rotationList: RotationItem[] = data.rotation;
    let availableUsers: any[] = [];

    // Try reading from DB if available
    try {
      const rows = await query<any>(
        `SELECT r.id, r.user_id, r.rotation_order, r.week_start, r.week_end, r.is_active,
                u.email as user_email, u.full_name as user_full_name
         FROM scoutipedia_reviewer_rotation r
         LEFT JOIN users u ON u.id = r.user_id
         ORDER BY r.rotation_order ASC`
      );
      if (rows && rows.length > 0) {
        rotationList = rows.map((r) => ({
          id: Number(r.id),
          user_id: String(r.user_id),
          rotation_order: Number(r.rotation_order),
          week_start: r.week_start ? String(r.week_start) : null,
          week_end: r.week_end ? String(r.week_end) : null,
          is_active: Boolean(r.is_active),
          user_email: r.user_email || '',
          user_full_name: r.user_full_name || '',
        }));
      }

      const userRows = await query<any>(
        `SELECT id, email, full_name FROM users WHERE is_active = TRUE ORDER BY full_name ASC`
      );
      if (userRows && userRows.length > 0) {
        availableUsers = userRows;
      }
    } catch {
      // DB offline, file/memory rotationList used
    }

    if (availableUsers.length === 0) {
      availableUsers = INITIAL_USERS.map((u) => ({
        id: u.id,
        email: u.email,
        full_name: u.full_name,
      }));
    }

    const currentWeekNumber = getWeekNumber();
    const activeItems = rotationList.filter((r) => r.is_active);
    const todayStr = new Date().toISOString().split('T')[0];

    // Determine current active reviewer:
    let currentActiveUserId: string | null = null;

    if (data.manual_active_user_id) {
      // Manual override set by admin/leader
      const found = activeItems.find((r) => r.user_id === data.manual_active_user_id || String(r.id) === String(data.manual_active_user_id));
      if (found) {
        currentActiveUserId = found.user_id;
      }
    }

    if (!currentActiveUserId && activeItems.length > 0) {
      // Match current date against calendar week_start and week_end
      const dateMatch = activeItems.find(
        (r) => r.week_start && r.week_end && todayStr >= r.week_start && todayStr <= r.week_end
      );
      if (dateMatch) {
        currentActiveUserId = dateMatch.user_id;
      } else {
        // Fallback to sequential week calculation
        const activeIndex = (currentWeekNumber - 1) % activeItems.length;
        currentActiveUserId = activeItems[activeIndex]?.user_id || null;
      }
    }

    const currentRotationIndex = activeItems.findIndex((r) => r.user_id === currentActiveUserId);
    const nextIndex = activeItems.length > 1 && currentRotationIndex >= 0
      ? (currentRotationIndex + 1) % activeItems.length
      : -1;
    const nextActiveUserId = nextIndex >= 0 ? activeItems[nextIndex]?.user_id : null;

    const formattedRotation = rotationList.map((item, idx) => ({
      ...item,
      is_current_week: item.user_id === currentActiveUserId,
      is_next_week: item.user_id === nextActiveUserId,
      week_label: `Week ${currentWeekNumber + (idx - (currentRotationIndex >= 0 ? currentRotationIndex : 0))}`,
    }));

    return NextResponse.json({
      success: true,
      current_week_number: currentWeekNumber,
      current_reviewer_user_id: currentActiveUserId,
      next_reviewer_user_id: nextActiveUserId,
      rotation: formattedRotation,
      available_users: availableUsers,
    });
  } catch (error: any) {
    console.error('[API /api/scoutipedia/rotation GET] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch rotation' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, user_id, rotation_order, is_active, active_rotation_id, week_start, week_end, id } = body;

    const data = loadRotationData();
    let rotationList = data.rotation;
    let manualActiveUserId = data.manual_active_user_id;

    if (action === 'set_active_reviewer') {
      if (active_rotation_id !== undefined) {
        if (active_rotation_id === null || active_rotation_id === 'none' || active_rotation_id === 0) {
          manualActiveUserId = null;
        } else {
          const match = rotationList.find((r) => r.id === Number(active_rotation_id) || r.user_id === String(active_rotation_id));
          manualActiveUserId = match ? match.user_id : String(active_rotation_id);
        }
      } else if (user_id) {
        manualActiveUserId = String(user_id);
      }

      saveRotationData({
        manual_active_user_id: manualActiveUserId,
        rotation: rotationList,
      });

      return NextResponse.json({
        success: true,
        message: 'Active weekly reviewer updated successfully',
        current_reviewer_user_id: manualActiveUserId,
      });
    }

    if (action === 'update_dates') {
      const targetId = id ? Number(id) : null;
      const targetUserId = user_id;

      try {
        if (targetId) {
          await query(
            `UPDATE scoutipedia_reviewer_rotation SET week_start = $1, week_end = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3`,
            [week_start || null, week_end || null, targetId]
          );
        } else if (targetUserId) {
          await query(
            `UPDATE scoutipedia_reviewer_rotation SET week_start = $1, week_end = $2, updated_at = CURRENT_TIMESTAMP WHERE user_id = $3`,
            [week_start || null, week_end || null, targetUserId]
          );
        }
      } catch {}

      rotationList = rotationList.map((r) => {
        if ((targetId && r.id === targetId) || (targetUserId && r.user_id === targetUserId)) {
          return {
            ...r,
            week_start: week_start || null,
            week_end: week_end || null,
          };
        }
        return r;
      });

      saveRotationData({
        manual_active_user_id: manualActiveUserId,
        rotation: rotationList,
      });

      return NextResponse.json({ success: true, message: 'Calendar rotation dates updated successfully.' });
    }

    if (action === 'add_user') {
      if (!user_id) {
        return NextResponse.json({ success: false, error: 'user_id is required' }, { status: 400 });
      }

      const existingUser = INITIAL_USERS.find((u) => u.id === user_id);
      const newOrder = rotation_order || rotationList.length + 1;
      const newItem: RotationItem = {
        id: Date.now(),
        user_id,
        rotation_order: newOrder,
        week_start: week_start || null,
        week_end: week_end || null,
        is_active: true,
        user_email: existingUser?.email || '',
        user_full_name: existingUser?.full_name || 'Leader',
      };

      try {
        await query(
          `INSERT INTO scoutipedia_reviewer_rotation (user_id, rotation_order, week_start, week_end, is_active) VALUES ($1, $2, $3, $4, TRUE)`,
          [user_id, newOrder, week_start || null, week_end || null]
        );
      } catch {}

      rotationList.push(newItem);
      saveRotationData({
        manual_active_user_id: manualActiveUserId,
        rotation: rotationList,
      });

      return NextResponse.json({ success: true, message: 'Reviewer added to rotation', item: newItem });
    }

    if (action === 'remove_user') {
      const targetUserId = user_id;
      if (!targetUserId) {
        return NextResponse.json({ success: false, error: 'user_id is required' }, { status: 400 });
      }

      try {
        await query(`DELETE FROM scoutipedia_reviewer_rotation WHERE user_id = $1`, [targetUserId]);
      } catch {}

      rotationList = rotationList.filter((r) => r.user_id !== targetUserId);
      if (manualActiveUserId === targetUserId) {
        manualActiveUserId = null;
      }

      saveRotationData({
        manual_active_user_id: manualActiveUserId,
        rotation: rotationList,
      });

      return NextResponse.json({ success: true, message: 'Reviewer removed from rotation' });
    }

    if (action === 'toggle_active') {
      const targetUserId = user_id;
      if (!targetUserId) {
        return NextResponse.json({ success: false, error: 'user_id is required' }, { status: 400 });
      }

      try {
        await query(
          `UPDATE scoutipedia_reviewer_rotation SET is_active = $1, updated_at = CURRENT_TIMESTAMP WHERE user_id = $2`,
          [Boolean(is_active), targetUserId]
        );
      } catch {}

      rotationList = rotationList.map((r) =>
        r.user_id === targetUserId ? { ...r, is_active: Boolean(is_active) } : r
      );

      saveRotationData({
        manual_active_user_id: manualActiveUserId,
        rotation: rotationList,
      });

      return NextResponse.json({ success: true, message: 'Status updated' });
    }

    if (action === 'reorder') {
      const { items } = body;
      if (Array.isArray(items)) {
        rotationList = items.map((it: any, idx: number) => ({
          ...it,
          rotation_order: idx + 1,
        }));
      }

      saveRotationData({
        manual_active_user_id: manualActiveUserId,
        rotation: rotationList,
      });

      return NextResponse.json({ success: true, message: 'Rotation reordered successfully' });
    }

    return NextResponse.json({ success: false, error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error: any) {
    console.error('[API /api/scoutipedia/rotation POST] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update rotation' },
      { status: 500 }
    );
  }
}
