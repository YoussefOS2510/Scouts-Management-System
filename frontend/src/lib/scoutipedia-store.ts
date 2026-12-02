import fs from 'fs';
import path from 'path';

const ADMIN_UUID = 'eddc77ff-69dc-452b-a5e1-0359ef7a8007';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveLibFilePath(filename: string): string {
  const directPath = path.join(process.cwd(), 'src', 'lib', filename);
  if (fs.existsSync(directPath)) return directPath;
  const frontendPath = path.join(process.cwd(), 'frontend', 'src', 'lib', filename);
  if (fs.existsSync(frontendPath)) return frontendPath;
  if (fs.existsSync(path.join(process.cwd(), 'src'))) {
    return directPath;
  }
  return frontendPath;
}

export function normalizeScoutipediaUserId(rawId: string | null): string | null {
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

// ---------------------------------------------------------------------------
// Content local JSON storage
// ---------------------------------------------------------------------------

export function getLocalContent(): any[] {
  try {
    const filePath = resolveLibFilePath('scoutipedia_content.json');
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('[scoutipedia_content] Failed to read local content file:', err);
  }
  return [];
}

export function saveLocalContent(items: any[]): boolean {
  try {
    const filePath = resolveLibFilePath('scoutipedia_content.json');
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(items, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[scoutipedia_content] Failed to save local content file:', err);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Guides local JSON storage
// ---------------------------------------------------------------------------

export function getLocalGuides(): any[] {
  try {
    const filePath = resolveLibFilePath('scoutipedia_guides.json');
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('[scoutipedia_guides] Failed to read local guides file:', err);
  }
  return [];
}

export function saveLocalGuides(items: any[]): boolean {
  try {
    const filePath = resolveLibFilePath('scoutipedia_guides.json');
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(items, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[scoutipedia_guides] Failed to save local guides file:', err);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Notifications local JSON storage
// ---------------------------------------------------------------------------

export interface AppNotification {
  id: string;
  user_id: string;
  title_ar: string;
  title_en: string;
  message_ar: string;
  message_en: string;
  type: 'approved' | 'rejected' | 'info';
  content_id?: string | null;
  content_title?: string | null;
  content_type?: 'video' | 'pdf' | 'guide' | null;
  rejection_notes?: string | null;
  is_read: boolean;
  created_at: string;
}

export function getStoredNotifications(): AppNotification[] {
  try {
    const filePath = resolveLibFilePath('notifications.json');
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('[notifications] Failed to read notifications.json:', err);
  }
  return [];
}

export function saveStoredNotifications(notifs: AppNotification[]): boolean {
  try {
    const filePath = resolveLibFilePath('notifications.json');
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(notifs, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('[notifications] Failed to write notifications.json:', err);
    return false;
  }
}

export function addNotification(
  notification: Omit<AppNotification, 'id' | 'created_at' | 'is_read'>
): AppNotification {
  const notifs = getStoredNotifications();
  const newNotif: AppNotification = {
    ...notification,
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    created_at: new Date().toISOString(),
    is_read: false,
  };
  notifs.unshift(newNotif);
  if (notifs.length > 200) notifs.length = 200;
  saveStoredNotifications(notifs);
  return newNotif;
}

// ---------------------------------------------------------------------------
// Reviewer Rotation local JSON storage
// ---------------------------------------------------------------------------

export interface RotationItem {
  id: number;
  user_id: string;
  rotation_order: number;
  week_start: string | null;
  week_end: string | null;
  is_active: boolean;
  user_email?: string;
  user_full_name?: string;
}

export interface StoredRotationData {
  manual_active_user_id: string | null;
  rotation: RotationItem[];
}

export const DEFAULT_ROTATION: RotationItem[] = [
  {
    id: 1,
    user_id: 'eddc77ff-69dc-452b-a5e1-0359ef7a8007',
    rotation_order: 1,
    week_start: '2026-11-23',
    week_end: '2026-11-29',
    is_active: true,
    user_email: 'admin@scouts.org',
    user_full_name: 'مدير النظام (System Admin)',
  },
  {
    id: 2,
    user_id: 'user-leader-1',
    rotation_order: 2,
    week_start: '2026-11-30',
    week_end: '2026-12-06',
    is_active: true,
    user_email: 'leader@scouts.org',
    user_full_name: 'قائد كشفي (Test Leader)',
  },
  {
    id: 3,
    user_id: 'user-uploader-1',
    rotation_order: 3,
    week_start: '2026-12-07',
    week_end: '2026-12-13',
    is_active: true,
    user_email: 'uploader@scouts.org',
    user_full_name: 'مسؤول رفع المحتوى (Content Uploader)',
  },
];

let memoryRotation: RotationItem[] = [...DEFAULT_ROTATION];
let memoryManualActiveUserId: string | null = null;

export function loadRotationData(): StoredRotationData {
  try {
    const filePath = resolveLibFilePath('scoutipedia_rotation.json');
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.rotation)) {
        memoryRotation = parsed.rotation;
        memoryManualActiveUserId = parsed.manual_active_user_id || null;
        return {
          manual_active_user_id: memoryManualActiveUserId,
          rotation: memoryRotation,
        };
      }
    }
  } catch (err) {
    console.warn('[Rotation Store] Error reading storage file, falling back to memory:', err);
  }
  return {
    manual_active_user_id: memoryManualActiveUserId,
    rotation: memoryRotation,
  };
}

export function saveRotationData(data: StoredRotationData): void {
  memoryRotation = data.rotation;
  memoryManualActiveUserId = data.manual_active_user_id;
  try {
    const filePath = resolveLibFilePath('scoutipedia_rotation.json');
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[Rotation Store] Error writing storage file:', err);
  }
}

export function getRotationWeekNumber(d: Date = new Date()): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export async function isUserWeeklyReviewer(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const normId = normalizeScoutipediaUserId(userId);
  const data = loadRotationData();
  const activeItems = data.rotation.filter((r) => r.is_active);
  if (activeItems.length === 0) return false;

  if (data.manual_active_user_id) {
    return data.manual_active_user_id === normId || data.manual_active_user_id === userId;
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const dateMatch = activeItems.find(
    (r) => r.week_start && r.week_end && todayStr >= r.week_start && todayStr <= r.week_end
  );
  if (dateMatch) {
    return dateMatch.user_id === normId || dateMatch.user_id === userId;
  }

  const currentWeekNumber = getRotationWeekNumber();
  const activeIdx = (currentWeekNumber - 1) % activeItems.length;
  const current = activeItems[activeIdx];
  return current?.user_id === normId || current?.user_id === userId;
}
