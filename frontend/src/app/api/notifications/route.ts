import { NextRequest, NextResponse } from 'next/server';
import {
  getStoredNotifications,
  saveStoredNotifications,
  addNotification,
} from '@/lib/scoutipedia-store';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawUserId = request.headers.get('x-user-id') || searchParams.get('user_id');
    const allNotifs = getStoredNotifications();

    if (!rawUserId) {
      return NextResponse.json({ success: true, notifications: allNotifs });
    }

    const trimmed = rawUserId.trim().toLowerCase();
    const userNotifs = allNotifs.filter((n) => {
      const nUid = (n.user_id || '').toLowerCase();
      // Match exact ID or admin fallback aliases
      if (nUid === trimmed) return true;
      if (
        (trimmed === 'u0' || trimmed === 'admin@scouts.org' || trimmed === 'eddc77ff-69dc-452b-a5e1-0359ef7a8007') &&
        (nUid === 'u0' || nUid === 'admin@scouts.org' || nUid === 'eddc77ff-69dc-452b-a5e1-0359ef7a8007')
      ) {
        return true;
      }
      return false;
    });

    const unreadCount = userNotifs.filter((n) => !n.is_read).length;

    return NextResponse.json({
      success: true,
      notifications: userNotifs,
      unreadCount,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch notifications' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, id, user_id, notification } = body;

    let notifs = getStoredNotifications();

    if (action === 'create' && notification) {
      const created = addNotification(notification);
      return NextResponse.json({ success: true, notification: created });
    }

    if (action === 'mark_read' && id) {
      notifs = notifs.map((n) => (n.id === id ? { ...n, is_read: true } : n));
      saveStoredNotifications(notifs);
      return NextResponse.json({ success: true, notifications: notifs });
    }

    if (action === 'mark_all_read' && user_id) {
      const targetUid = user_id.trim().toLowerCase();
      notifs = notifs.map((n) => {
        const nUid = (n.user_id || '').toLowerCase();
        if (
          nUid === targetUid ||
          ((targetUid === 'u0' || targetUid === 'admin@scouts.org' || targetUid === 'eddc77ff-69dc-452b-a5e1-0359ef7a8007') &&
           (nUid === 'u0' || nUid === 'admin@scouts.org' || nUid === 'eddc77ff-69dc-452b-a5e1-0359ef7a8007'))
        ) {
          return { ...n, is_read: true };
        }
        return n;
      });
      saveStoredNotifications(notifs);
      return NextResponse.json({ success: true, notifications: notifs });
    }

    if (action === 'delete' && id) {
      notifs = notifs.filter((n) => n.id !== id);
      saveStoredNotifications(notifs);
      return NextResponse.json({ success: true, notifications: notifs });
    }

    return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update notifications' },
      { status: 500 }
    );
  }
}
