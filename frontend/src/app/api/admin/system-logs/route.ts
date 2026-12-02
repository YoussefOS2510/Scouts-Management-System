import { NextRequest, NextResponse } from 'next/server';
import { query, checkLeaderPermission, sql } from '@/lib/db';
import { normalizeUserId } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

const isUUID = (val: any): boolean =>
  typeof val === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawActorId =
      searchParams.get('userId') ||
      searchParams.get('actorUserId') ||
      request.headers.get('x-user-id') ||
      request.headers.get('x-actor-user-id') ||
      '';

    const actorId = normalizeUserId(rawActorId);
    if (!actorId || !isUUID(actorId)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: System Administrator access required (admin.system_logs)' },
        { status: 403 }
      );
    }

    const [roleRows, hasPerm] = await Promise.all([
      query<{ email: string; role_name: string }>(
        `SELECT LOWER(u.email) AS email, r.name AS role_name
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE u.id = @uid`,
        { uid: { type: sql.UniqueIdentifier, value: actorId } }
      ),
      checkLeaderPermission(actorId, 'admin.system_logs', null),
    ]);

    const isSystemAdmin = roleRows.some(
      (r) =>
        r.email === 'admin@scouts.org' ||
        r.role_name === 'system_admin' ||
        r.role_name === 'admin'
    );

    if (!isSystemAdmin || !hasPerm) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Only System Administrators with admin.system_logs may access technical system logs' },
        { status: 403 }
      );
    }

    const pingStart = performance.now();
    const [dbInfo, tableCounts, workerStats, recentFailedJobs, authEvents] = await Promise.all([
      query(`SELECT NOW() AS server_time, version() AS pg_version`),
      query(`
        SELECT
          (SELECT COUNT(*)::int FROM users) AS users_count,
          (SELECT COUNT(*)::int FROM members) AS members_count,
          (SELECT COUNT(*)::int FROM audit_logs) AS audit_logs_count,
          (SELECT COUNT(*)::int FROM user_scopes) AS user_scopes_count,
          (SELECT COUNT(*)::int FROM user_permission_overrides) AS overrides_count
      `),
      query(`
        SELECT status, COUNT(*)::int AS count
        FROM media_upload_queue
        GROUP BY status
      `),
      query(`
        SELECT id, file_name, status, retry_count, error_message, created_at
        FROM media_upload_queue
        WHERE status = 'failed' OR error_message IS NOT NULL
        ORDER BY created_at DESC
        LIMIT 20
      `),
      query(`
        SELECT
          a.id,
          a.action_type,
          a.title_en,
          a.title_ar,
          a.description_en,
          a.description_ar,
          TO_CHAR(a.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS timestamp,
          u.email AS actor_email,
          u.full_name AS actor_name
        FROM audit_logs a
        LEFT JOIN users u ON u.id = a.user_id
        WHERE a.action_type IN ('user_login', 'permission_overridden', 'leader_created', 'leader_deleted')
        ORDER BY a.created_at DESC
        LIMIT 40
      `),
    ]);
    const pingLatencyMs = Math.round((performance.now() - pingStart) * 100) / 100;

    return NextResponse.json({
      success: true,
      dbHealth: {
        status: 'healthy',
        pingLatencyMs,
        serverTime: dbInfo[0]?.server_time,
        postgresVersion: dbInfo[0]?.pg_version,
        counts: tableCounts[0] || {},
      },
      workerHealth: {
        queueBreakdown: workerStats,
        recentFailures: recentFailedJobs,
      },
      authAndSystemEvents: authEvents,
      runtime: {
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.round(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        env: process.env.NODE_ENV || 'development',
      },
    });
  } catch (error: any) {
    console.error('[API /api/admin/system-logs GET] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch technical system logs' },
      { status: 500 }
    );
  }
}
