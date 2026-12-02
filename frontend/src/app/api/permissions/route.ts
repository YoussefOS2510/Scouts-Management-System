import { NextRequest, NextResponse } from 'next/server';
import { query, checkLeaderPermission, sql } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { DEFAULT_BASE_PASSWORD } from '@/lib/password-rules';
import {
  loadServerRbacState,
  buildActorPermissionContext,
} from '@/lib/server-permissions';
import {
  normalizeUserId,
  validateDelegationAction,
  validateScopeInput,
  getPresetDefaultPermissionIds,
  resolveScopeUnitIds,
} from '@/lib/permissions';
import { UserScope } from '@/lib/types';

export const dynamic = 'force-dynamic';

const USERS_SELECT_SQL = `
  SELECT
    id,
    email,
    full_name,
    full_name_en,
    phone,
    university_faculty,
    academic_year,
    TO_CHAR(date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
    address,
    father_of_confession,
    church_services,
    is_active,
    COALESCE(must_change_password, TRUE) AS must_change_password
  FROM users
  ORDER BY full_name
`;

async function upsertUserScope(
  userId: string,
  scope: Partial<UserScope>,
  updatedBy: string
) {
  const scopeType = scope.scope_type || 'teams';
  const sector = scopeType === 'sector' ? scope.sector || null : null;
  const includeGawala = scopeType === 'sector' ? Boolean(scope.include_gawala) : false;
  const stageGroup = scopeType === 'age_group' ? scope.stage_group || null : null;
  const ageGender = scopeType === 'age_group' ? scope.age_gender || null : null;
  const unitIds =
    scopeType === 'teams' || scopeType === 'events'
      ? Array.isArray(scope.unit_ids)
        ? Array.from(new Set(scope.unit_ids.map(Number).filter((n) => !isNaN(n) && n > 0)))
        : []
      : [];
  const eventIds = Array.isArray(scope.event_ids)
    ? Array.from(new Set(scope.event_ids.map((e) => String(e).trim()).filter(Boolean)))
    : [];
  const rolePattern = scope.role_pattern && ['A', 'B', 'C'].includes(scope.role_pattern)
    ? scope.role_pattern
    : null;

  await query(
    `
    INSERT INTO user_scopes (
      user_id, scope_type, sector, include_gawala, stage_group, age_gender,
      unit_ids, event_ids, role_pattern, updated_by, updated_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7::int[], $8::text[], $9, $10, CURRENT_TIMESTAMP)
    ON CONFLICT (user_id) DO UPDATE SET
      scope_type = EXCLUDED.scope_type,
      sector = EXCLUDED.sector,
      include_gawala = EXCLUDED.include_gawala,
      stage_group = EXCLUDED.stage_group,
      age_gender = EXCLUDED.age_gender,
      unit_ids = EXCLUDED.unit_ids,
      event_ids = EXCLUDED.event_ids,
      role_pattern = EXCLUDED.role_pattern,
      updated_by = EXCLUDED.updated_by,
      updated_at = CURRENT_TIMESTAMP
    `,
    [
      userId,
      scopeType,
      sector,
      includeGawala,
      stageGroup,
      ageGender,
      unitIds,
      eventIds,
      rolePattern,
      updatedBy,
    ]
  );
}

export async function GET() {
  try {
    const [rbac, users, mediaEvents] = await Promise.all([
      loadServerRbacState(),
      query(USERS_SELECT_SQL),
      query(`SELECT id, name, drive_folder_id FROM media_events ORDER BY name ASC`),
    ]);

    return NextResponse.json({
      success: true,
      permissions: rbac.permissions,
      roles: rbac.roles,
      rolePermissions: rbac.rolePermissions,
      overrides: rbac.overrides,
      userRoles: rbac.userRoles,
      userScopes: rbac.userScopes,
      users,
      units: rbac.units,
      mediaEvents,
    });
  } catch (error: any) {
    console.error('Error fetching permissions from ScoutsDB:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Database query error' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action } = body;

    const rawActorId =
      body.actorUserId ||
      req.headers.get('x-actor-user-id') ||
      req.headers.get('x-user-id') ||
      '';

    if (!rawActorId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: actorUserId is required' },
        { status: 401 }
      );
    }

    const rbac = await loadServerRbacState();
    const actorInfo = await buildActorPermissionContext(rawActorId, rbac);
    if (!actorInfo.email) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Unknown actor account' },
        { status: 403 }
      );
    }

    const actorId = actorInfo.ctx.userId;

    if (action === 'override') {
      const { userId, permissionIds, unitId, unitIds, isGranted } = body;
      if (!userId || !Array.isArray(permissionIds)) {
        return NextResponse.json({ success: false, error: 'Missing userId or permissionIds' }, { status: 400 });
      }
      const normTargetId = normalizeUserId(userId);
      const targetUserRows = await query<{ email: string }>(
        `SELECT email FROM users WHERE id = @uid LIMIT 1`,
        { uid: { type: sql.UniqueIdentifier, value: normTargetId } }
      );

      const permIdsNum = permissionIds.map(Number);
      const delegationCheck = validateDelegationAction({
        actorCtx: actorInfo.ctx,
        targetUserId: normTargetId,
        targetEmail: targetUserRows[0]?.email || null,
        action: 'override',
        grantPermissionIds: isGranted ? permIdsNum : [],
        revokePermissionIds: isGranted ? [] : permIdsNum,
      });

      if (!delegationCheck.allowed) {
        return NextResponse.json(
          { success: false, error: delegationCheck.reason || 'Forbidden' },
          { status: 403 }
        );
      }

      const targetUnits: (number | null)[] = Array.isArray(unitIds)
        ? unitIds.map((u) => (u !== null && u !== undefined ? Number(u) : null))
        : [unitId !== null && unitId !== undefined ? Number(unitId) : null];

      for (const pId of permIdsNum) {
        for (const cleanUnitId of targetUnits) {
          if (cleanUnitId !== null) {
            await query(
              `
              INSERT INTO user_permission_overrides (user_id, permission_id, unit_id, is_granted, granted_by, updated_at)
              VALUES (@userId, @permId, @unitId, @isGranted, @grantedBy, CURRENT_TIMESTAMP)
              ON CONFLICT (user_id, permission_id, unit_id) WHERE unit_id IS NOT NULL
              DO UPDATE SET is_granted = EXCLUDED.is_granted, granted_by = EXCLUDED.granted_by, updated_at = CURRENT_TIMESTAMP
              `,
              {
                userId: { type: sql.UniqueIdentifier, value: normTargetId },
                permId: { type: sql.Int, value: pId },
                unitId: { type: sql.Int, value: cleanUnitId },
                isGranted: { type: sql.Bit, value: Boolean(isGranted) },
                grantedBy: { type: sql.UniqueIdentifier, value: actorId },
              }
            );
          } else {
            await query(
              `
              INSERT INTO user_permission_overrides (user_id, permission_id, unit_id, is_granted, granted_by, updated_at)
              VALUES (@userId, @permId, NULL, @isGranted, @grantedBy, CURRENT_TIMESTAMP)
              ON CONFLICT (user_id, permission_id) WHERE unit_id IS NULL
              DO UPDATE SET is_granted = EXCLUDED.is_granted, granted_by = EXCLUDED.granted_by, updated_at = CURRENT_TIMESTAMP
              `,
              {
                userId: { type: sql.UniqueIdentifier, value: normTargetId },
                permId: { type: sql.Int, value: pId },
                isGranted: { type: sql.Bit, value: Boolean(isGranted) },
                grantedBy: { type: sql.UniqueIdentifier, value: actorId },
              }
            );
          }
        }
      }
    } else if (action === 'set_toggles') {
      const { userId, grants = [], revokes = [], unitIds = [null] } = body;
      if (!userId) {
        return NextResponse.json({ success: false, error: 'Missing userId' }, { status: 400 });
      }
      const normTargetId = normalizeUserId(userId);
      const targetUserRows = await query<{ email: string }>(
        `SELECT email FROM users WHERE id = @uid LIMIT 1`,
        { uid: { type: sql.UniqueIdentifier, value: normTargetId } }
      );
      const grantIds = Array.isArray(grants) ? grants.map(Number) : [];
      const revokeIds = Array.isArray(revokes) ? revokes.map(Number) : [];

      const delegationCheck = validateDelegationAction({
        actorCtx: actorInfo.ctx,
        targetUserId: normTargetId,
        targetEmail: targetUserRows[0]?.email || null,
        action: 'set_toggles',
        grantPermissionIds: grantIds,
        revokePermissionIds: revokeIds,
      });

      if (!delegationCheck.allowed) {
        return NextResponse.json(
          { success: false, error: delegationCheck.reason || 'Forbidden' },
          { status: 403 }
        );
      }

      const targetUnits: (number | null)[] = Array.isArray(unitIds) && unitIds.length > 0
        ? unitIds.map((u: any) => (u !== null && u !== undefined ? Number(u) : null))
        : [null];

      const applyBatch = async (permIds: number[], granted: boolean) => {
        for (const pId of permIds) {
          for (const cleanUnitId of targetUnits) {
            if (cleanUnitId !== null) {
              await query(
                `
                INSERT INTO user_permission_overrides (user_id, permission_id, unit_id, is_granted, granted_by, updated_at)
                VALUES (@userId, @permId, @unitId, @isGranted, @grantedBy, CURRENT_TIMESTAMP)
                ON CONFLICT (user_id, permission_id, unit_id) WHERE unit_id IS NOT NULL
                DO UPDATE SET is_granted = EXCLUDED.is_granted, granted_by = EXCLUDED.granted_by, updated_at = CURRENT_TIMESTAMP
                `,
                {
                  userId: { type: sql.UniqueIdentifier, value: normTargetId },
                  permId: { type: sql.Int, value: pId },
                  unitId: { type: sql.Int, value: cleanUnitId },
                  isGranted: { type: sql.Bit, value: granted },
                  grantedBy: { type: sql.UniqueIdentifier, value: actorId },
                }
              );
            } else {
              await query(
                `
                INSERT INTO user_permission_overrides (user_id, permission_id, unit_id, is_granted, granted_by, updated_at)
                VALUES (@userId, @permId, NULL, @isGranted, @grantedBy, CURRENT_TIMESTAMP)
                ON CONFLICT (user_id, permission_id) WHERE unit_id IS NULL
                DO UPDATE SET is_granted = EXCLUDED.is_granted, granted_by = EXCLUDED.granted_by, updated_at = CURRENT_TIMESTAMP
                `,
                {
                  userId: { type: sql.UniqueIdentifier, value: normTargetId },
                  permId: { type: sql.Int, value: pId },
                  isGranted: { type: sql.Bit, value: granted },
                  grantedBy: { type: sql.UniqueIdentifier, value: actorId },
                }
              );
            }
          }
        }
      };

      await applyBatch(grantIds, true);
      await applyBatch(revokeIds, false);
    } else if (action === 'reset_module') {
      const { userId, permissionIds, unitId, unitIds } = body;
      if (!userId || !Array.isArray(permissionIds)) {
        return NextResponse.json({ success: false, error: 'Missing parameters' }, { status: 400 });
      }
      const normTargetId = normalizeUserId(userId);
      const targetUserRows = await query<{ email: string }>(
        `SELECT email FROM users WHERE id = @uid LIMIT 1`,
        { uid: { type: sql.UniqueIdentifier, value: normTargetId } }
      );
      const permIdsNum = permissionIds.map(Number);

      const delegationCheck = validateDelegationAction({
        actorCtx: actorInfo.ctx,
        targetUserId: normTargetId,
        targetEmail: targetUserRows[0]?.email || null,
        action: 'reset_module',
        grantPermissionIds: permIdsNum,
      });

      if (!delegationCheck.allowed) {
        return NextResponse.json(
          { success: false, error: delegationCheck.reason || 'Forbidden' },
          { status: 403 }
        );
      }

      const targetUnits: (number | null)[] = Array.isArray(unitIds)
        ? unitIds.map((u) => (u !== null && u !== undefined ? Number(u) : null))
        : [unitId !== null && unitId !== undefined ? Number(unitId) : null];

      for (const pId of permIdsNum) {
        for (const cleanUnitId of targetUnits) {
          if (cleanUnitId !== null) {
            await query(
              `DELETE FROM user_permission_overrides WHERE user_id = @userId AND permission_id = @permId AND unit_id = @unitId`,
              {
                userId: { type: sql.UniqueIdentifier, value: normTargetId },
                permId: { type: sql.Int, value: pId },
                unitId: { type: sql.Int, value: cleanUnitId },
              }
            );
          } else {
            await query(
              `DELETE FROM user_permission_overrides WHERE user_id = @userId AND permission_id = @permId AND unit_id IS NULL`,
              {
                userId: { type: sql.UniqueIdentifier, value: normTargetId },
                permId: { type: sql.Int, value: pId },
              }
            );
          }
        }
      }
    } else if (action === 'reset_all') {
      const { userId } = body;
      if (!userId) {
        return NextResponse.json({ success: false, error: 'Missing userId' }, { status: 400 });
      }
      const normTargetId = normalizeUserId(userId);
      const targetUserRows = await query<{ email: string }>(
        `SELECT email FROM users WHERE id = @uid LIMIT 1`,
        { uid: { type: sql.UniqueIdentifier, value: normTargetId } }
      );

      const delegationCheck = validateDelegationAction({
        actorCtx: actorInfo.ctx,
        targetUserId: normTargetId,
        targetEmail: targetUserRows[0]?.email || null,
        action: 'reset_all',
      });

      if (!delegationCheck.allowed) {
        return NextResponse.json(
          { success: false, error: delegationCheck.reason || 'Forbidden' },
          { status: 403 }
        );
      }

      await query(
        `DELETE FROM user_permission_overrides WHERE user_id = @userId`,
        { userId: { type: sql.UniqueIdentifier, value: normTargetId } }
      );
    } else if (action === 'assign_roles' || action === 'apply_preset' || action === 'update_scope') {
      const { userId, unitIds, roleId, scope, resetOverrides } = body;
      if (!userId) {
        return NextResponse.json({ success: false, error: 'Missing userId' }, { status: 400 });
      }
      const normTargetId = normalizeUserId(userId);
      const targetUserRows = await query<{ email: string }>(
        `SELECT email FROM users WHERE id = @uid LIMIT 1`,
        { uid: { type: sql.UniqueIdentifier, value: normTargetId } }
      );

      // Build normalized scope object
      const existingRole = rbac.userRoles.find((ur) => ur.user_id === normTargetId);
      const effectiveRoleId = roleId !== undefined && roleId !== null ? Number(roleId) : existingRole?.role_id;
      if (!effectiveRoleId) {
        return NextResponse.json({ success: false, error: 'Missing roleId' }, { status: 400 });
      }

      const roleObj = rbac.roles.find((r) => Number(r.id) === effectiveRoleId);
      if (!roleObj) {
        return NextResponse.json({ success: false, error: 'Invalid roleId' }, { status: 400 });
      }

      const parsedUnitIds: number[] = Array.isArray(scope?.unit_ids)
        ? scope.unit_ids.map(Number)
        : Array.isArray(unitIds)
        ? unitIds.map(Number)
        : [];

      const proposedScope: Partial<UserScope> = scope
        ? {
            scope_type: scope.scope_type || (parsedUnitIds.length === 0 ? 'global' : 'teams'),
            sector: scope.sector ?? null,
            include_gawala: Boolean(scope.include_gawala),
            stage_group: scope.stage_group ?? null,
            age_gender: scope.age_gender ?? null,
            unit_ids: parsedUnitIds,
            event_ids: Array.isArray(scope.event_ids) ? scope.event_ids.map(String) : [],
            role_pattern: scope.role_pattern ?? null,
          }
        : {
            scope_type: parsedUnitIds.length === 0 ? 'global' : 'teams',
            unit_ids: parsedUnitIds,
            event_ids: [],
          };

      const scopeValidation = validateScopeInput(proposedScope, rbac.units);
      if (!scopeValidation.valid) {
        return NextResponse.json(
          { success: false, error: scopeValidation.error },
          { status: 400 }
        );
      }

      const presetPermIds =
        resetOverrides
          ? getPresetDefaultPermissionIds(roleObj.name, proposedScope.role_pattern, rbac.rolePermissions, rbac.roles)
          : [];

      const delegationCheck = validateDelegationAction({
        actorCtx: actorInfo.ctx,
        targetUserId: normTargetId,
        targetEmail: targetUserRows[0]?.email || null,
        action,
        newRoleId: effectiveRoleId,
        newScope: proposedScope,
        grantPermissionIds: presetPermIds,
      });

      if (!delegationCheck.allowed) {
        return NextResponse.json(
          { success: false, error: delegationCheck.reason || 'Forbidden' },
          { status: 403 }
        );
      }

      // Sync user_roles
      await query(`DELETE FROM user_roles WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });

      const effectiveUnitIds = resolveScopeUnitIds(
        {
          user_id: normTargetId,
          scope_type: proposedScope.scope_type || 'teams',
          sector: proposedScope.sector ?? null,
          include_gawala: proposedScope.include_gawala,
          stage_group: proposedScope.stage_group ?? null,
          age_gender: proposedScope.age_gender ?? null,
          unit_ids: parsedUnitIds,
          event_ids: proposedScope.event_ids || [],
          role_pattern: proposedScope.role_pattern ?? null,
        },
        rbac.units
      );

      if (proposedScope.scope_type === 'global' || effectiveUnitIds.length === 0) {
        await query(
          `INSERT INTO user_roles (user_id, role_id, unit_id) VALUES (@userId, @roleId, NULL)`,
          {
            userId: { type: sql.UniqueIdentifier, value: normTargetId },
            roleId: { type: sql.Int, value: effectiveRoleId },
          }
        );
      } else {
        for (const uId of effectiveUnitIds) {
          await query(
            `INSERT INTO user_roles (user_id, role_id, unit_id) VALUES (@userId, @roleId, @unitId)`,
            {
              userId: { type: sql.UniqueIdentifier, value: normTargetId },
              roleId: { type: sql.Int, value: effectiveRoleId },
              unitId: { type: sql.Int, value: uId },
            }
          );
        }
      }

      // Upsert user_scopes
      await upsertUserScope(normTargetId, proposedScope, actorId);

      // Clear overrides when switching presets if requested
      if (resetOverrides) {
        await query(`DELETE FROM user_permission_overrides WHERE user_id = @userId`, {
          userId: { type: sql.UniqueIdentifier, value: normTargetId },
        });
      }
    } else if (action === 'create_leader') {
      const {
        full_name,
        full_name_en,
        email,
        phone,
        university_faculty,
        academic_year,
        date_of_birth,
        address,
        father_of_confession,
        church_services,
        role_id,
        unit_ids,
        scope,
      } = body;
      if (!full_name || !email || !role_id) {
        return NextResponse.json({ success: false, error: 'Missing required leader fields' }, { status: 400 });
      }

      const parsedUnitIds: number[] = Array.isArray(scope?.unit_ids)
        ? scope.unit_ids.map(Number)
        : Array.isArray(unit_ids)
        ? unit_ids.map(Number)
        : [];
      const roleObj = rbac.roles.find((r) => Number(r.id) === Number(role_id));
      const defaultScopeType =
        scope?.scope_type ||
        (roleObj && ['system_admin', 'general_leader', 'secretary_leader'].includes(roleObj.name) && parsedUnitIds.length === 0
          ? 'global'
          : 'teams');

      const proposedScope: Partial<UserScope> = {
        scope_type: defaultScopeType,
        sector: scope?.sector ?? null,
        include_gawala: Boolean(scope?.include_gawala),
        stage_group: scope?.stage_group ?? null,
        age_gender: scope?.age_gender ?? null,
        unit_ids: parsedUnitIds,
        event_ids: Array.isArray(scope?.event_ids) ? scope.event_ids.map(String) : [],
        role_pattern: scope?.role_pattern ?? null,
      };

      const delegationCheck = validateDelegationAction({
        actorCtx: actorInfo.ctx,
        action: 'create_leader',
        newRoleId: Number(role_id),
        newScope: proposedScope,
      });

      if (!delegationCheck.allowed) {
        return NextResponse.json(
          { success: false, error: delegationCheck.reason || 'Forbidden' },
          { status: 403 }
        );
      }

      const existing = await query(`SELECT id FROM users WHERE LOWER(email) = LOWER(@email)`, {
        email: { type: sql.NVarChar(255), value: email.trim().toLowerCase() },
      });

      let userId = existing[0]?.id;

      if (!userId) {
        const cleanDob = date_of_birth && /^\d{4}-\d{2}-\d{2}$/.test(String(date_of_birth).trim())
          ? String(date_of_birth).trim()
          : null;
        const basePasswordHash = hashPassword(DEFAULT_BASE_PASSWORD);
        const insertUser = await query(
          `
          INSERT INTO users (
            email, password_hash, must_change_password, full_name, full_name_en, phone,
            university_faculty, academic_year, date_of_birth, address,
            father_of_confession, church_services, is_active
          )
          VALUES (
            @email, @passwordHash, TRUE, @fullName, @fullNameEn, @phone,
            @universityFaculty, @academicYear, @dateOfBirth, @address,
            @fatherOfConfession, @churchServices, TRUE
          )
          RETURNING id;
          `,
          {
            email: { type: sql.NVarChar(255), value: email.trim().toLowerCase() },
            passwordHash: { type: sql.NVarChar(255), value: basePasswordHash },
            fullName: { type: sql.NVarChar(150), value: full_name.trim() },
            fullNameEn: { type: sql.NVarChar(150), value: full_name_en?.trim() || null },
            phone: { type: sql.NVarChar(20), value: phone?.trim() || null },
            universityFaculty: { type: sql.NVarChar(200), value: university_faculty?.trim() || null },
            academicYear: { type: sql.NVarChar(100), value: academic_year?.trim() || null },
            dateOfBirth: { type: sql.Date, value: cleanDob },
            address: { type: sql.Text, value: address?.trim() || null },
            fatherOfConfession: { type: sql.NVarChar(150), value: father_of_confession?.trim() || null },
            churchServices: { type: sql.Text, value: church_services?.trim() || null },
          }
        );
        userId = insertUser[0]?.id;
      }

      await query(`DELETE FROM user_roles WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      const effectiveUnitIds = resolveScopeUnitIds(
        {
          user_id: userId,
          scope_type: proposedScope.scope_type || 'teams',
          sector: proposedScope.sector ?? null,
          include_gawala: proposedScope.include_gawala,
          stage_group: proposedScope.stage_group ?? null,
          age_gender: proposedScope.age_gender ?? null,
          unit_ids: parsedUnitIds,
          event_ids: proposedScope.event_ids || [],
          role_pattern: proposedScope.role_pattern ?? null,
        },
        rbac.units
      );

      if (proposedScope.scope_type === 'global' || effectiveUnitIds.length === 0) {
        await query(
          `INSERT INTO user_roles (user_id, role_id, unit_id) VALUES (@userId, @roleId, NULL)`,
          {
            userId: { type: sql.UniqueIdentifier, value: userId },
            roleId: { type: sql.Int, value: Number(role_id) },
          }
        );
      } else {
        for (const uId of effectiveUnitIds) {
          await query(
            `INSERT INTO user_roles (user_id, role_id, unit_id) VALUES (@userId, @roleId, @unitId)`,
            {
              userId: { type: sql.UniqueIdentifier, value: userId },
              roleId: { type: sql.Int, value: Number(role_id) },
              unitId: { type: sql.Int, value: uId },
            }
          );
        }
      }

      await upsertUserScope(userId, proposedScope, actorId);
    } else if (action === 'delete_leader') {
      const { userId } = body;
      if (!userId) {
        return NextResponse.json({ success: false, error: 'Missing userId to delete' }, { status: 400 });
      }

      const normTargetId = normalizeUserId(userId);
      const existing = await query(`SELECT id, email, full_name FROM users WHERE id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });

      if (existing.length === 0) {
        return NextResponse.json({ success: false, error: 'Leader not found' }, { status: 404 });
      }

      const targetLeader = existing[0];
      const delegationCheck = validateDelegationAction({
        actorCtx: actorInfo.ctx,
        targetUserId: normTargetId,
        targetEmail: targetLeader.email,
        action: 'delete_leader',
      });

      if (!delegationCheck.allowed) {
        return NextResponse.json(
          { success: false, error: delegationCheck.reason || 'Forbidden' },
          { status: 403 }
        );
      }

      const adminRes = await query(`SELECT id FROM users WHERE email = 'admin@scouts.org' LIMIT 1`);
      const rootAdminId = adminRes[0]?.id;

      await query(`DELETE FROM user_scopes WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });
      await query(`DELETE FROM user_permission_overrides WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });
      await query(`DELETE FROM user_roles WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });

      if (rootAdminId) {
        await query(`UPDATE attendance_sessions SET recorded_by = @adminId WHERE recorded_by = @userId`, {
          adminId: { type: sql.UniqueIdentifier, value: rootAdminId },
          userId: { type: sql.UniqueIdentifier, value: normTargetId },
        });
      }

      await query(`UPDATE bookings SET approved_by = NULL, reviewed_by_user_id = NULL WHERE approved_by = @userId OR reviewed_by_user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });
      await query(`DELETE FROM booking_items WHERE booking_id IN (SELECT id FROM bookings WHERE user_id = @userId)`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });
      await query(`DELETE FROM bookings WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });

      await query(`UPDATE handicraft_bookings SET approved_by = NULL, reviewed_by_user_id = NULL WHERE approved_by = @userId OR reviewed_by_user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });
      await query(`DELETE FROM handicraft_booking_items WHERE booking_id IN (SELECT id FROM handicraft_bookings WHERE user_id = @userId)`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });
      await query(`DELETE FROM handicraft_bookings WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });

      await query(`DELETE FROM media_upload_queue WHERE uploaded_by = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });
      await query(`DELETE FROM audit_logs WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });
      await query(`DELETE FROM users WHERE id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: normTargetId },
      });

      if (rootAdminId) {
        try {
          await query(
            `
            INSERT INTO audit_logs (user_id, unit_id, action_type, title_ar, title_en, description_ar, description_en)
            VALUES (
              @actorId,
              NULL,
              'leader_deleted',
              'حذف حساب قائد',
              'Leader Account Deleted',
              CONCAT('تم حذف حساب القائد ', @fullName, ' (', @email, ') نهائياً'),
              CONCAT('Permanently deleted leader account ', @fullName, ' (', @email, ')')
            )
            `,
            {
              actorId: { type: sql.UniqueIdentifier, value: actorId },
              fullName: { type: sql.NVarChar(150), value: targetLeader.full_name },
              email: { type: sql.NVarChar(255), value: targetLeader.email },
            }
          );
        } catch {}
      }
    } else if (action === 'update_leader_profile') {
      const {
        targetUserId,
        full_name,
        full_name_en,
        email,
        phone,
        university_faculty,
        academic_year,
        date_of_birth,
        address,
        father_of_confession,
        church_services,
      } = body;

      if (!targetUserId || !full_name?.trim() || !email?.trim()) {
        return NextResponse.json({ success: false, error: 'Missing required profile fields' }, { status: 400 });
      }

      const isSelf = actorId === targetUserId;
      const isRootAdmin = actorInfo.email.toLowerCase() === 'admin@scouts.org';

      let canManageOthers = isRootAdmin;
      if (!canManageOthers && !isSelf) {
        canManageOthers = await checkLeaderPermission(actorId, 'users.manage_roles', null);
      }

      if (!isSelf && !canManageOthers) {
        return NextResponse.json(
          { success: false, error: 'You can only edit your own profile' },
          { status: 403 }
        );
      }

      const normalizedEmail = email.trim().toLowerCase();
      const dupCheck = await query<{ id: string }>(
        `SELECT id FROM users WHERE LOWER(email) = @email AND id != @targetId LIMIT 1`,
        {
          email: { type: sql.NVarChar(255), value: normalizedEmail },
          targetId: { type: sql.UniqueIdentifier, value: targetUserId },
        }
      );
      if (dupCheck.length > 0) {
        return NextResponse.json(
          { success: false, error: 'This email is already in use by another leader' },
          { status: 409 }
        );
      }

      const cleanDob = date_of_birth && /^\d{4}-\d{2}-\d{2}$/.test(String(date_of_birth).trim())
        ? String(date_of_birth).trim()
        : null;

      await query(
        `
        UPDATE users
        SET
          full_name = @fullName,
          full_name_en = @fullNameEn,
          email = @email,
          phone = @phone,
          university_faculty = @universityFaculty,
          academic_year = @academicYear,
          date_of_birth = @dateOfBirth,
          address = @address,
          father_of_confession = @fatherOfConfession,
          church_services = @churchServices
        WHERE id = @targetId
        `,
        {
          targetId: { type: sql.UniqueIdentifier, value: targetUserId },
          fullName: { type: sql.NVarChar(150), value: full_name.trim() },
          fullNameEn: { type: sql.NVarChar(150), value: full_name_en?.trim() || null },
          email: { type: sql.NVarChar(255), value: normalizedEmail },
          phone: { type: sql.NVarChar(20), value: phone?.trim() || null },
          universityFaculty: { type: sql.NVarChar(200), value: university_faculty?.trim() || null },
          academicYear: { type: sql.NVarChar(100), value: academic_year?.trim() || null },
          dateOfBirth: { type: sql.Date, value: cleanDob },
          address: { type: sql.Text, value: address?.trim() || null },
          fatherOfConfession: { type: sql.NVarChar(150), value: father_of_confession?.trim() || null },
          churchServices: { type: sql.Text, value: church_services?.trim() || null },
        }
      );
    } else {
      return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
    }

    const [updatedRbac, users] = await Promise.all([
      loadServerRbacState(),
      query(USERS_SELECT_SQL),
    ]);

    return NextResponse.json({
      success: true,
      overrides: updatedRbac.overrides,
      userRoles: updatedRbac.userRoles,
      userScopes: updatedRbac.userScopes,
      users,
    });
  } catch (error: any) {
    console.error('Error modifying permissions in ScoutsDB:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Database update error' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    let userId: string | null = null;
    const { searchParams } = new URL(req.url);
    const paramId = searchParams.get('id') || searchParams.get('userId');
    const actorUserId =
      searchParams.get('actorUserId') ||
      req.headers.get('x-actor-user-id') ||
      req.headers.get('x-user-id') ||
      '';

    if (paramId) {
      userId = paramId;
    } else {
      try {
        const body = await req.json();
        userId = body.userId || body.id;
      } catch {}
    }

    if (!userId) {
      return NextResponse.json({ success: false, error: 'Missing userId to delete' }, { status: 400 });
    }

    const postReq = new NextRequest(req.url, {
      method: 'POST',
      body: JSON.stringify({ action: 'delete_leader', actorUserId, userId }),
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': actorUserId,
      },
    });
    return POST(postReq);
  } catch (error: any) {
    console.error('Error deleting leader in ScoutsDB:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Database delete error' },
      { status: 500 }
    );
  }
}
