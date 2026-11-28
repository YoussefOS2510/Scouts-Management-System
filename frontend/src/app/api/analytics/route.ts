import { NextRequest, NextResponse } from 'next/server';
import { query, sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'executive';
    const unitId = searchParams.get('unitId');

    if (type === 'executive') {
      const [unitStats, catStats, countsRes, globalAttRes, equipHealthRes, submissionRes] =
        await Promise.all([
          query(`
            WITH member_counts AS (
              SELECT unit_id, COUNT(*)::int AS scouts
              FROM members
              WHERE is_active = TRUE
              GROUP BY unit_id
            ),
            session_stats AS (
              SELECT
                s.unit_id,
                COUNT(DISTINCT s.id)::int AS total_sessions,
                COALESCE(ROUND(AVG(CASE WHEN r.status IN ('present', 'late') THEN 100.0 ELSE 0.0 END), 1), 0.0) AS rate
              FROM attendance_sessions s
              LEFT JOIN attendance_records r ON r.session_id = s.id
              GROUP BY s.unit_id
            ),
            unit_leaders AS (
              SELECT DISTINCT ON (ur.unit_id)
                ur.unit_id,
                usr.full_name AS leader
              FROM user_roles ur
              JOIN users usr ON usr.id = ur.user_id
              WHERE ur.unit_id IS NOT NULL AND ur.role_id = 4
              ORDER BY ur.unit_id, usr.full_name ASC
            )
            SELECT
              u.id AS "unitId",
              u.name_ar,
              u.name_en,
              COALESCE(mc.scouts, 0) AS scouts,
              COALESCE(ss.total_sessions, 0) AS total_sessions,
              COALESCE(ss.rate, 0.0) AS rate,
              ul.leader
            FROM units u
            LEFT JOIN member_counts mc ON mc.unit_id = u.id
            LEFT JOIN session_stats ss ON ss.unit_id = u.id
            LEFT JOIN unit_leaders ul ON ul.unit_id = u.id
            ORDER BY u.id ASC
          `),
          query(`
            SELECT
              c.id,
              c.name AS category,
              COALESCE((SELECT SUM(e2.total_quantity) FROM equipment e2 WHERE e2.category_id = c.id), 0)::int AS total,
              COALESCE((
                SELECT SUM(bi.quantity)
                FROM equipment e3
                JOIN booking_items bi ON bi.equipment_id = e3.id
                JOIN bookings b ON b.id = bi.booking_id AND b.status IN ('approved', 'checked_out')
                WHERE e3.category_id = c.id
              ), 0)::int AS booked
            FROM equipment_categories c
            ORDER BY c.id ASC
          `),
          query(`
            SELECT
              (SELECT COUNT(*)::int FROM members WHERE is_active = TRUE) AS total_members,
              (SELECT COUNT(*)::int FROM users WHERE is_active = TRUE) AS total_users
          `),
          query(`
            SELECT
              COALESCE(ROUND(AVG(CASE WHEN status IN ('present', 'late') THEN 100.0 ELSE 0.0 END), 1), 0.0) AS rate,
              COUNT(*)::int AS total_records
            FROM attendance_records
          `),
          query(`
            SELECT
              COALESCE(SUM(total_quantity), 0)::int AS total_qty,
              COALESCE(SUM(CASE WHEN LOWER(COALESCE(condition, 'good')) IN ('good', 'excellent', 'new') THEN total_quantity ELSE 0 END), 0)::int AS ready_qty
            FROM equipment
          `),
          query(`
            SELECT COUNT(DISTINCT unit_id)::int AS units_with_sessions
            FROM attendance_sessions
          `),
        ]);

      const formattedUnits = unitStats.map((u: any) => {
        const hasRealSessions = Number(u.total_sessions) > 0;
        const rate = hasRealSessions ? Number(u.rate) : 0;
        return {
          unitId: Number(u.unitId),
          name_ar: u.name_ar,
          name_en: u.name_en,
          scouts: Number(u.scouts) || 0,
          totalSessions: Number(u.total_sessions) || 0,
          rate,
          hasRealSessions,
          leader: u.leader || null,
          status: !hasRealSessions
            ? 'neutral'
            : rate >= 92
            ? 'top'
            : rate >= 85
            ? 'optimal'
            : 'warning',
        };
      });

      const formattedCats = catStats.map((c: any) => {
        const total = Number(c.total) || 0;
        const booked = Number(c.booked) || 0;
        const percent = total > 0 ? Math.min(100, Math.round((booked / total) * 100)) : 0;
        return {
          category: c.category,
          total,
          booked,
          percent,
        };
      });

      const totalMembers = Number(countsRes[0]?.total_members || 0);
      const totalUsers = Number(countsRes[0]?.total_users || 0);
      const totalQty = Number(equipHealthRes[0]?.total_qty || 0);
      const readyQty = Number(equipHealthRes[0]?.ready_qty || 0);
      const unitsWithSessions = Number(submissionRes[0]?.units_with_sessions || 0);

      return NextResponse.json({
        success: true,
        totalMembers,
        totalUsers,
        totalRegistered: totalMembers + totalUsers,
        overallAttendanceRate: Number(globalAttRes[0]?.rate || 0),
        totalAttendanceRecords: Number(globalAttRes[0]?.total_records || 0),
        warehouseHealth: {
          totalQty,
          readyQty,
          repairQty: Math.max(0, totalQty - readyQty),
          healthPercent: totalQty > 0 ? Math.round((readyQty / totalQty) * 1000) / 10 : 0,
        },
        rosterSubmission: {
          unitsWithSessions,
          totalUnits: formattedUnits.length,
          percent:
            formattedUnits.length > 0
              ? Math.round((unitsWithSessions / formattedUnits.length) * 100)
              : 0,
        },
        unitPerformance: formattedUnits,
        categoryUtilization: formattedCats,
      });
    }

    if (type === 'team') {
      const targetUnit = unitId ? Number(unitId) : 5;
      const unitParam = [{ name: 'uid', type: sql.Int, value: targetUnit }];

      const [unitInfo, members, sessionsRows, recs, patrolsRes] = await Promise.all([
        query(`SELECT id, code, name_ar, name_en FROM units WHERE id = @uid`, unitParam),
        query(
          `
          SELECT
            m.id,
            m.member_code,
            m.full_name_ar AS name_ar,
            m.full_name_en AS name_en,
            m.academic_year,
            m.patrol_id,
            m.father_phone,
            m.mother_phone,
            p.name_ar AS patrol_name_ar,
            p.name_en AS patrol_name_en
          FROM members m
          LEFT JOIN patrols p ON p.id = m.patrol_id
          WHERE m.unit_id = @uid AND m.is_active = TRUE
          ORDER BY m.full_name_ar ASC
          `,
          unitParam
        ),
        query(
          `
          SELECT
            id,
            TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date,
            session_title
          FROM attendance_sessions
          WHERE unit_id = @uid
          ORDER BY session_date DESC, created_at DESC
          `,
          unitParam
        ),
        query(
          `
          SELECT
            r.session_id,
            r.member_id,
            r.status,
            r.notes,
            TO_CHAR(s.session_date, 'YYYY-MM-DD') AS session_date
          FROM attendance_records r
          JOIN attendance_sessions s ON s.id = r.session_id
          WHERE s.unit_id = @uid
          ORDER BY s.session_date DESC, s.created_at DESC
          `,
          unitParam
        ),
        query(`SELECT id, name_ar, name_en FROM patrols WHERE unit_id = @uid`, unitParam),
      ]);

      const currentUnit = unitInfo[0] || {
        id: targetUnit,
        code: '',
        name_ar: '',
        name_en: '',
      };

      const totalSessions = sessionsRows.length;

      // Group records by member_id (already sorted newest-first by session_date DESC)
      const recsByMember = new Map<string, any[]>();
      const recsBySession = new Map<string, any[]>();
      for (const r of recs) {
        const mKey = String(r.member_id);
        if (!recsByMember.has(mKey)) recsByMember.set(mKey, []);
        recsByMember.get(mKey)!.push(r);

        const sKey = String(r.session_id);
        if (!recsBySession.has(sKey)) recsBySession.set(sKey, []);
        recsBySession.get(sKey)!.push(r);
      }

      const scoutStats = members.map((m: any) => {
        const memberRecs = recsByMember.get(String(m.id)) || [];
        const present = memberRecs.filter((r: any) => r.status === 'present').length;
        const late = memberRecs.filter((r: any) => r.status === 'late').length;
        const excused = memberRecs.filter((r: any) => r.status === 'excused').length;
        const absent = memberRecs.filter((r: any) => r.status === 'absent').length;

        const recordedCount = memberRecs.length;
        const denom = totalSessions > 0 ? Math.max(recordedCount, totalSessions) : 0;
        const rate = denom > 0 ? Math.round(((present + late) / denom) * 100) : 0;

        // Real consecutive absences starting from most recent session
        let consecutiveAbsences = 0;
        for (const rec of memberRecs) {
          if (rec.status === 'absent') {
            consecutiveAbsences += 1;
          } else {
            break;
          }
        }

        const status: 'perfect' | 'regular' | 'needs_followup' =
          totalSessions === 0
            ? 'regular'
            : rate === 100
            ? 'perfect'
            : rate < 75 || consecutiveAbsences >= 2
            ? 'needs_followup'
            : 'regular';

        return {
          id: m.id,
          member_code: m.member_code,
          name_ar: m.name_ar,
          name_en: m.name_en,
          academic_year: m.academic_year || '—',
          patrol_id: m.patrol_id,
          patrol_name_ar: m.patrol_name_ar || 'بدون طليعة',
          patrol_name_en: m.patrol_name_en || 'Unassigned',
          totalSessions,
          presentSessions: present,
          absentSessions: absent,
          excusedSessions: excused,
          lateSessions: late,
          attendanceRate: rate,
          consecutiveAbsences,
          father_phone: m.father_phone,
          mother_phone: m.mother_phone,
          status,
        };
      });

      const patrolStats = patrolsRes.map((p: any) => {
        const pScouts = scoutStats.filter((s: any) => s.patrol_id === p.id);
        const pRate =
          pScouts.length > 0 && totalSessions > 0
            ? Math.round(
                pScouts.reduce((acc: number, curr: any) => acc + curr.attendanceRate, 0) /
                  pScouts.length
              )
            : 0;
        return {
          patrolId: p.id,
          name_ar: p.name_ar,
          name_en: p.name_en,
          scoutCount: pScouts.length,
          attendanceRate: pRate,
          perfectAttendanceCount: pScouts.filter((s: any) => s.status === 'perfect').length,
          status:
            totalSessions === 0
              ? 'optimal'
              : pRate >= 92
              ? 'top'
              : pRate >= 80
              ? 'optimal'
              : 'warning',
        };
      });

      const overallRate =
        scoutStats.length > 0 && totalSessions > 0
          ? Math.round(
              scoutStats.reduce((acc: number, curr: any) => acc + curr.attendanceRate, 0) /
                scoutStats.length
            )
          : 0;

      const totalPresent = recs.filter((r: any) => r.status === 'present').length;
      const totalAbsent = recs.filter((r: any) => r.status === 'absent').length;
      const totalExcused = recs.filter((r: any) => r.status === 'excused').length;
      const totalLate = recs.filter((r: any) => r.status === 'late').length;

      const avgPresent = totalSessions > 0 ? Math.round(totalPresent / totalSessions) : 0;
      const avgAbsent = totalSessions > 0 ? Math.round(totalAbsent / totalSessions) : 0;
      const avgExcused = totalSessions > 0 ? Math.round(totalExcused / totalSessions) : 0;
      const avgLate = totalSessions > 0 ? Math.round(totalLate / totalSessions) : 0;

      const sessionsHistory = sessionsRows.slice(0, 10).map((s: any) => {
        const sRecs = recsBySession.get(String(s.id)) || [];
        const sPresent = sRecs.filter(
          (r: any) => r.status === 'present' || r.status === 'late'
        ).length;
        const rate = sRecs.length > 0 ? Math.round((sPresent / sRecs.length) * 100) : 0;
        return {
          date: s.session_date,
          title_ar: s.session_title,
          title_en: s.session_title,
          rate,
        };
      });

      const excuseCounts = new Map<string, number>();
      for (const r of recs) {
        if (r.status === 'excused') {
          const reason = (r.notes || '').trim() || 'غير محدد';
          excuseCounts.set(reason, (excuseCounts.get(reason) || 0) + 1);
        }
      }
      const totalExcusedRecs = Array.from(excuseCounts.values()).reduce((a, b) => a + b, 0);
      const excuseBreakdown = Array.from(excuseCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([reason, count]) => ({
          category_ar: reason,
          category_en: reason === 'غير محدد' ? 'Unspecified' : reason,
          count,
          percentage: totalExcusedRecs > 0 ? Math.round((count / totalExcusedRecs) * 100) : 0,
        }));

      return NextResponse.json({
        success: true,
        data: {
          unitId: currentUnit.id,
          unitCode: currentUnit.code,
          unitName_ar: currentUnit.name_ar,
          unitName_en: currentUnit.name_en,
          totalScouts: members.length,
          overallAttendanceRate: overallRate,
          totalSessionsHeld: totalSessions,
          avgPresentPerSession: avgPresent,
          avgAbsentPerSession: avgAbsent,
          avgExcusedPerSession: avgExcused,
          avgLatePerSession: avgLate,
          patrolStats,
          patrolsStats: patrolStats,
          sessionsHistory,
          excuseBreakdown,
          allScoutsStats: scoutStats,
          honorRoll: scoutStats.filter((s: any) => s.status === 'perfect'),
          needsFollowUp: scoutStats.filter((s: any) => s.status === 'needs_followup'),
        },
      });
    }

    return NextResponse.json({ success: false, error: 'Unknown analytics type' }, { status: 400 });
  } catch (error: any) {
    console.error('[API /api/analytics GET] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch analytics' },
      { status: 500 }
    );
  }
}
