import {
  Role,
  Permission,
  UserRole,
  UserPermissionOverride,
  UserScope,
  Unit,
  RolePattern,
  PermissionTargetContext,
} from './types';
import { INITIAL_UNITS, ROLE_PRESETS_METADATA } from './data';

export interface PermissionContext {
  userId: string;
  userEmail?: string | null;
  roles: Role[];
  userRoles: UserRole[];
  userScopes?: UserScope[];
  units?: Unit[];
  permissions: Permission[];
  rolePermissions: { roleId: number; permissionId: number }[];
  overrides: UserPermissionOverride[];
}

export type PermissionOverrideState = 'inherited' | 'granted' | 'revoked';

export const ROOT_ADMIN_ID = 'eddc77ff-69dc-452b-a5e1-0359ef7a8007';
export const ROOT_ADMIN_EMAIL = 'admin@scouts.org';

export const USER_ID_MAP: Record<string, string> = {
  'u0': 'eddc77ff-69dc-452b-a5e1-0359ef7a8007',
  '11111111-0000-0000-0000-000000000001': 'eddc77ff-69dc-452b-a5e1-0359ef7a8007',
  'u1': '11111111-0000-0000-0000-000000000002',
  'u2': '11111111-0000-0000-0000-000000000003',
  'u5': '11111111-0000-0000-0000-000000000004',
  'u4': '2739285c-5a29-4be9-bb2d-bab2bdb14b8f',
  '11111111-0000-0000-0000-000000000005': '2739285c-5a29-4be9-bb2d-bab2bdb14b8f',
  'u11': '11111111-0000-0000-0000-000000000011',
  'u12': '11111111-0000-0000-0000-000000000012',
  'u13': '11111111-0000-0000-0000-000000000013',
  'u14': '11111111-0000-0000-0000-000000000014',
  'u3': '11111111-0000-0000-0000-000000000015',
  'u16': '11111111-0000-0000-0000-000000000016',
  'u17': '11111111-0000-0000-0000-000000000017',
  'u18': '4793dc11-03f4-42b4-bef6-6ab845dcec52',
  '11111111-0000-0000-0000-000000000018': '4793dc11-03f4-42b4-bef6-6ab845dcec52',
  'u19': '11111111-0000-0000-0000-000000000019',
  'u20': '11111111-0000-0000-0000-000000000020',
  'u21': '11111111-0000-0000-0000-000000000021',
  'u22': '11111111-0000-0000-0000-000000000022',
};

export function normalizeUserId(id?: string | null): string {
  if (!id) return '';
  return USER_ID_MAP[id] || id;
}

export function isSameUser(id1?: string | null, id2?: string | null): boolean {
  if (!id1 || !id2) return false;
  return normalizeUserId(id1).toLowerCase() === normalizeUserId(id2).toLowerCase();
}

export function isRootAdminUser(userId?: string | null, email?: string | null): boolean {
  if (email && email.trim().toLowerCase() === ROOT_ADMIN_EMAIL) return true;
  if (!userId) return false;
  const norm = normalizeUserId(userId).toLowerCase();
  return norm === ROOT_ADMIN_ID || userId === 'u0';
}

const GLOBAL_RESOURCE_KEYS = new Set([
  'inventory.view',
  'inventory.manage',
  'inventory.approve',
  'handicrafts.view',
  'handicrafts.manage',
  'handicrafts.approve',
  'admin.system_logs',
]);

const MEDIA_KEYS = new Set(['media.upload', 'media.view_all']);

const SECRETARY_ALLOWED_TEAM_KEYS = new Set([
  'members.view',
  'members.create_edit',
  'members.view_confidential',
  'members.promote',
  'attendance.take',
  'attendance.edit_history',
  'attendance.export',
  'attendance.analytics',
  'inventory.view',
  'inventory.book',
  'handicrafts.view',
  'handicrafts.book',
]);

export const ROLE_HIERARCHY_RANK: Record<string, number> = {
  system_admin: 100,
  admin: 100,
  general_leader: 90,
  secretary_leader: 80,
  sector_leader: 70,
  general_group_leader: 60,
  secretary: 50,
  group_leader: 40,
  media_leader: 40,
  inventory_leader: 40,
  handicrafts_leader: 40,
  scout: 10,
};

export function getRoleRank(roleName?: string | null): number {
  if (!roleName) return 0;
  return ROLE_HIERARCHY_RANK[roleName] ?? 40;
}

export function getPrimaryRole(
  userId: string,
  userRoles: UserRole[],
  roles: Role[]
): Role | null {
  const assignment = userRoles.find((ur) => isSameUser(ur.user_id, userId));
  if (!assignment) return null;
  return roles.find((r) => Number(r.id) === Number(assignment.role_id)) || null;
}

/**
 * Returns default permission IDs for a given role preset + optional Pattern (A/B/C)
 */
export function getPresetDefaultPermissionIds(
  roleName: string,
  pattern?: RolePattern,
  rolePermissions?: { roleId: number; permissionId: number }[],
  roles?: Role[]
): number[] {
  if (roleName === 'inventory_leader' && pattern) {
    if (pattern === 'A') return [1, 9, 10];
    if (pattern === 'B') return [1, 9, 10, 12];
    if (pattern === 'C') return [9, 11, 12];
  }
  if (roleName === 'handicrafts_leader' && pattern) {
    if (pattern === 'A') return [1, 21, 22];
    if (pattern === 'B') return [1, 21, 22, 24];
    if (pattern === 'C') return [21, 23, 24];
  }
  if (roles && rolePermissions) {
    const rObj = roles.find((r) => r.name === roleName);
    if (rObj) {
      return rolePermissions
        .filter((rp) => Number(rp.roleId) === Number(rObj.id))
        .map((rp) => Number(rp.permissionId));
    }
  }
  const meta = ROLE_PRESETS_METADATA.find((m) => m.name === roleName);
  if (!meta) return [];
  switch (roleName) {
    case 'system_admin':
    case 'admin':
      return Array.from({ length: 27 }, (_, i) => i + 1);
    case 'general_leader':
      return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 21, 22, 23, 24, 25, 26];
    case 'sector_leader':
      return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16, 17, 21, 22, 25, 26];
    case 'general_group_leader':
      return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16, 21, 22, 25];
    case 'group_leader':
      return [1, 9, 10, 21, 22];
    case 'media_leader':
      return [13, 14];
    case 'inventory_leader':
      return [1, 9, 10];
    case 'handicrafts_leader':
      return [1, 21, 22];
    case 'secretary_leader':
      return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16, 17, 21, 22, 25];
    case 'secretary':
      return [1, 2, 4, 5, 6, 7, 8, 9, 10, 15, 21, 22];
    case 'scout':
      return [18, 19, 20];
    default:
      return [];
  }
}

export function validateScopeInput(
  scope: Partial<UserScope>,
  units: Unit[] = INITIAL_UNITS
): { valid: boolean; error?: string } {
  const scopeType = scope.scope_type || 'teams';
  if (!['global', 'sector', 'age_group', 'teams', 'events'].includes(scopeType)) {
    return { valid: false, error: `Invalid scope_type: ${scopeType}` };
  }
  if (scopeType === 'sector') {
    if (scope.sector !== 'boys' && scope.sector !== 'girls') {
      return { valid: false, error: 'Sector scope requires sector = "boys" or "girls"' };
    }
  }
  if (scopeType === 'age_group') {
    if (scope.age_gender !== 'male' && scope.age_gender !== 'female') {
      return {
        valid: false,
        error: 'Age Group scope must be strictly "male" OR "female" (cannot hold both simultaneously)',
      };
    }
    if (!scope.stage_group) {
      return { valid: false, error: 'Age Group scope requires a stage_group' };
    }
    const targetGender = scope.age_gender === 'male' ? 'boys' : 'girls';
    const matching = units.filter(
      (u) => u.stage_group === scope.stage_group && u.gender === targetGender
    );
    if (matching.length === 0) {
      return {
        valid: false,
        error: `No units match stage "${scope.stage_group}" with gender "${scope.age_gender}"`,
      };
    }
  }
  return { valid: true };
}

/**
 * Resolves a user's UserScope from explicit userScopes or falls back safely to userRoles.
 */
export function getUserScope(
  ctx: Pick<PermissionContext, 'userRoles' | 'roles' | 'userScopes'>,
  userId: string
): UserScope {
  const explicit = ctx.userScopes?.find((s) => isSameUser(s.user_id, userId));
  if (explicit) {
    return {
      ...explicit,
      unit_ids: Array.isArray(explicit.unit_ids) ? explicit.unit_ids.map(Number) : [],
      event_ids: Array.isArray(explicit.event_ids) ? explicit.event_ids.map(String) : [],
    };
  }

  const primaryRole = getPrimaryRole(userId, ctx.userRoles, ctx.roles);
  const roleName = primaryRole?.name || '';
  const assignedUnitIds = Array.from(
    new Set(
      ctx.userRoles
        .filter(
          (ur) =>
            isSameUser(ur.user_id, userId) &&
            ur.unit_id !== null &&
            ur.unit_id !== undefined
        )
        .map((ur) => Number(ur.unit_id))
    )
  );

  if (
    isRootAdminUser(userId) ||
    roleName === 'system_admin' ||
    roleName === 'admin' ||
    roleName === 'general_leader' ||
    roleName === 'secretary_leader'
  ) {
    return {
      user_id: userId,
      scope_type: 'global',
      unit_ids: [],
      event_ids: [],
    };
  }

  return {
    user_id: userId,
    scope_type: 'teams',
    unit_ids: assignedUnitIds,
    event_ids: [],
  };
}

/**
 * Computes effective unit IDs for a UserScope.
 */
export function resolveScopeUnitIds(
  scope: UserScope,
  units: Unit[] = INITIAL_UNITS
): number[] {
  if (scope.scope_type === 'global') {
    return units.map((u) => u.id);
  }
  if (scope.scope_type === 'sector') {
    return units
      .filter(
        (u) =>
          (scope.sector === 'boys' && u.gender === 'boys') ||
          (scope.sector === 'girls' && u.gender === 'girls') ||
          (Boolean(scope.include_gawala) && u.code === 'rovers')
      )
      .map((u) => u.id);
  }
  if (scope.scope_type === 'age_group') {
    if (scope.age_gender !== 'male' && scope.age_gender !== 'female') {
      return [];
    }
    const targetGender = scope.age_gender === 'male' ? 'boys' : 'girls';
    return units
      .filter(
        (u) => u.stage_group === scope.stage_group && u.gender === targetGender
      )
      .map((u) => u.id);
  }
  return Array.isArray(scope.unit_ids) ? scope.unit_ids.map(Number) : [];
}

/**
 * Multi-Dimensional RBAC/ABAC Permission Evaluation Engine.
 * Mirrors PostgreSQL fn_check_leader_permission identically.
 */
export function checkPermission(
  ctx: PermissionContext,
  permissionKey: string,
  target?: number | null | PermissionTargetContext
): boolean {
  if (!ctx.userId) return false;

  const targetUnitId =
    typeof target === 'object' && target !== null ? target.unitId ?? null : target ?? null;
  const targetEventId =
    typeof target === 'object' && target !== null ? target.eventId ?? null : null;

  // 1. Root Admin Bypass
  if (isRootAdminUser(ctx.userId, ctx.userEmail)) {
    return true;
  }

  const primaryRole = getPrimaryRole(ctx.userId, ctx.userRoles, ctx.roles);
  const roleName = primaryRole?.name || '';

  // 2. Hard Guardrails
  if (permissionKey === 'admin.system_logs' && roleName !== 'system_admin' && roleName !== 'admin') {
    return false;
  }
  if (permissionKey === 'members.delete' && roleName === 'secretary') {
    return false;
  }

  const perm = ctx.permissions.find((p) => p.key === permissionKey);
  if (!perm) return false;

  // 3. Resolve Multi-Dimensional Scope
  const units = ctx.units && ctx.units.length > 0 ? ctx.units : INITIAL_UNITS;
  const scope = getUserScope(ctx, ctx.userId);
  const isGlobalScope = scope.scope_type === 'global';
  const effectiveUnitIds = resolveScopeUnitIds(scope, units);
  const effectiveEventIds = scope.event_ids || [];

  // 4. Scope Gate Check
  const isGlobalResourceKey = GLOBAL_RESOURCE_KEYS.has(permissionKey);
  const isMediaKey = MEDIA_KEYS.has(permissionKey);

  if (!isGlobalScope && !isGlobalResourceKey) {
    if (isMediaKey) {
      if (targetUnitId !== null && targetUnitId !== undefined) {
        if (!effectiveUnitIds.includes(Number(targetUnitId))) return false;
      } else if (targetEventId !== null && targetEventId !== undefined) {
        const normEvent = String(targetEventId).trim().toLowerCase();
        const matchesEvent = effectiveEventIds.some(
          (e) => e.trim().toLowerCase() === normEvent
        );
        if (!matchesEvent) return false;
      } else {
        if (effectiveUnitIds.length === 0 && effectiveEventIds.length === 0) {
          return false;
        }
      }
    } else {
      if (targetUnitId !== null && targetUnitId !== undefined) {
        if (!effectiveUnitIds.includes(Number(targetUnitId))) return false;
      } else {
        if (effectiveUnitIds.length === 0) return false;
      }
    }
  }

  // 5. Base Role / Pattern Default Evaluation
  let baseGranted = false;
  if (
    (roleName === 'inventory_leader' || roleName === 'handicrafts_leader') &&
    scope.role_pattern &&
    ['A', 'B', 'C'].includes(scope.role_pattern)
  ) {
    const patternPermIds = getPresetDefaultPermissionIds(roleName, scope.role_pattern);
    baseGranted = patternPermIds.includes(Number(perm.id));
  } else if (primaryRole) {
    baseGranted = ctx.rolePermissions.some(
      (rp) =>
        Number(rp.roleId) === Number(primaryRole.id) &&
        Number(rp.permissionId) === Number(perm.id)
    );
  }

  // 6. Direct Overrides Evaluation
  if (targetUnitId !== null && targetUnitId !== undefined) {
    const unitOverride = ctx.overrides.find(
      (ov) =>
        isSameUser(ov.user_id, ctx.userId) &&
        Number(ov.permission_id) === Number(perm.id) &&
        Number(ov.unit_id) === Number(targetUnitId)
    );
    if (unitOverride) return Boolean(unitOverride.is_granted);

    const globalOverride = ctx.overrides.find(
      (ov) =>
        isSameUser(ov.user_id, ctx.userId) &&
        Number(ov.permission_id) === Number(perm.id) &&
        (ov.unit_id === null || ov.unit_id === undefined)
    );
    if (globalOverride) return Boolean(globalOverride.is_granted);

    return baseGranted;
  }

  // targetUnitId is null/undefined
  const globalOverride = ctx.overrides.find(
    (ov) =>
      isSameUser(ov.user_id, ctx.userId) &&
      Number(ov.permission_id) === Number(perm.id) &&
      (ov.unit_id === null || ov.unit_id === undefined)
  );
  if (globalOverride) return Boolean(globalOverride.is_granted);

  if (effectiveUnitIds.length > 0) {
    const hasUnitOverrides = ctx.overrides.some(
      (ov) =>
        isSameUser(ov.user_id, ctx.userId) &&
        Number(ov.permission_id) === Number(perm.id) &&
        ov.unit_id !== null &&
        ov.unit_id !== undefined
    );
    if (hasUnitOverrides) {
      return effectiveUnitIds.some((uId) => {
        const unitOv = ctx.overrides.find(
          (ov) =>
            isSameUser(ov.user_id, ctx.userId) &&
            Number(ov.permission_id) === Number(perm.id) &&
            Number(ov.unit_id) === Number(uId)
        );
        return unitOv ? Boolean(unitOv.is_granted) : baseGranted;
      });
    }
  }

  return baseGranted;
}

/**
 * Returns whether a permission is explicitly granted, revoked, or inherited from role
 */
export function getOverrideState(
  ctx: PermissionContext,
  permissionId: number,
  targetUnitId?: number | null
): PermissionOverrideState {
  const cleanPermId = Number(permissionId);

  if (targetUnitId !== null && targetUnitId !== undefined) {
    const unitMatch = ctx.overrides.find(
      (ov) =>
        isSameUser(ov.user_id, ctx.userId) &&
        Number(ov.permission_id) === cleanPermId &&
        Number(ov.unit_id) === Number(targetUnitId)
    );
    if (unitMatch) return unitMatch.is_granted ? 'granted' : 'revoked';
  }

  const globalMatch = ctx.overrides.find(
    (ov) =>
      isSameUser(ov.user_id, ctx.userId) &&
      Number(ov.permission_id) === cleanPermId &&
      (ov.unit_id === null || ov.unit_id === undefined)
  );
  if (globalMatch) return globalMatch.is_granted ? 'granted' : 'revoked';

  const anyMatch = ctx.overrides.find(
    (ov) =>
      isSameUser(ov.user_id, ctx.userId) &&
      Number(ov.permission_id) === cleanPermId
  );
  if (anyMatch) return anyMatch.is_granted ? 'granted' : 'revoked';

  return 'inherited';
}

export interface DelegationValidationParams {
  actorCtx: PermissionContext;
  targetUserId?: string | null;
  targetEmail?: string | null;
  action:
    | 'override'
    | 'set_toggles'
    | 'reset_module'
    | 'reset_all'
    | 'assign_roles'
    | 'update_scope'
    | 'apply_preset'
    | 'create_leader'
    | 'delete_leader';
  newRoleId?: number | null;
  newScope?: Partial<UserScope> | null;
  grantPermissionIds?: number[];
  revokePermissionIds?: number[];
}

/**
 * Shared Anti-Escalation & Hierarchical Delegation Guardrail.
 * Used identically on client UI (/admin/permissions) and server API (POST /api/permissions).
 */
export function validateDelegationAction(
  params: DelegationValidationParams
): { allowed: boolean; reason?: string } {
  const {
    actorCtx,
    targetUserId,
    targetEmail,
    action,
    newRoleId,
    newScope,
    grantPermissionIds = [],
    revokePermissionIds = [],
  } = params;

  if (!actorCtx.userId) {
    return { allowed: false, reason: 'Actor authentication required' };
  }

  const units = actorCtx.units && actorCtx.units.length > 0 ? actorCtx.units : INITIAL_UNITS;
  const isActorRoot = isRootAdminUser(actorCtx.userId, actorCtx.userEmail);
  const actorRole = getPrimaryRole(actorCtx.userId, actorCtx.userRoles, actorCtx.roles);
  const actorRoleName = actorRole?.name || '';
  const actorRank = isActorRoot ? 100 : getRoleRank(actorRoleName);
  const isActorSysAdmin = isActorRoot || actorRoleName === 'system_admin' || actorRoleName === 'admin';

  // Protect Root Admin unconditionally from deletion, role downgrade, scope narrowing, or revokes
  if (targetUserId && isRootAdminUser(targetUserId, targetEmail)) {
    if (action === 'delete_leader') {
      return { allowed: false, reason: 'Root System Administrator cannot be deleted' };
    }
    if (action === 'assign_roles' || action === 'apply_preset' || action === 'update_scope') {
      return { allowed: false, reason: 'Root System Administrator role and global scope cannot be modified' };
    }
    if (revokePermissionIds.length > 0) {
      return { allowed: false, reason: 'Root System Administrator permissions cannot be revoked' };
    }
  }

  // Validate new scope shape if provided
  if (newScope) {
    const scopeCheck = validateScopeInput(newScope, units);
    if (!scopeCheck.valid) {
      return { allowed: false, reason: scopeCheck.error };
    }
  }

  // Actor must hold users.manage_roles (or be system_admin)
  if (!isActorSysAdmin && !checkPermission(actorCtx, 'users.manage_roles')) {
    return { allowed: false, reason: 'Forbidden: Missing users.manage_roles permission' };
  }

  const targetRole = targetUserId
    ? getPrimaryRole(targetUserId, actorCtx.userRoles, actorCtx.roles)
    : null;
  const targetRoleName = targetRole?.name || '';
  const targetRank = getRoleRank(targetRoleName);
  const targetScope = targetUserId ? getUserScope(actorCtx, targetUserId) : null;

  // Hard rule: Secretary cannot grant members.delete (#25)
  if (
    (targetRoleName === 'secretary' ||
      (newRoleId && actorCtx.roles.find((r) => Number(r.id) === Number(newRoleId))?.name === 'secretary')) &&
    grantPermissionIds.includes(25)
  ) {
    return { allowed: false, reason: 'Forbidden: Secretary role cannot hold members.delete' };
  }

  // System Admin can manage anyone else (except root admin protected above)
  if (isActorSysAdmin) {
    return { allowed: true };
  }

  // Non-system_admin cannot modify system_admin accounts
  if (targetRoleName === 'system_admin' || targetRoleName === 'admin') {
    return { allowed: false, reason: 'Forbidden: Cannot modify System Administrator accounts' };
  }

  // Hierarchy check: Actor can only manage strictly subordinate roles
  if (targetUserId && actorRank <= targetRank) {
    return {
      allowed: false,
      reason: 'Forbidden: Cannot modify peers at the same level or superior leaders',
    };
  }

  if (newRoleId !== undefined && newRoleId !== null) {
    const newRoleObj = actorCtx.roles.find((r) => Number(r.id) === Number(newRoleId));
    if (!newRoleObj) {
      return { allowed: false, reason: 'Invalid target roleId' };
    }
    if (newRoleObj.name === 'system_admin' || newRoleObj.name === 'admin') {
      return { allowed: false, reason: 'Forbidden: Cannot assign System Administrator role' };
    }
    if (actorRank <= getRoleRank(newRoleObj.name)) {
      return {
        allowed: false,
        reason: 'Forbidden: Cannot promote a leader to your own level or higher',
      };
    }
  }

  // Scope containment check
  const actorScope = getUserScope(actorCtx, actorCtx.userId);
  const actorUnitIds = resolveScopeUnitIds(actorScope, units);

  if (actorScope.scope_type !== 'global') {
    if (targetScope) {
      if (targetScope.scope_type === 'global') {
        return { allowed: false, reason: 'Forbidden: Target leader has Global scope outside your scope' };
      }
      const targetUnitIds = resolveScopeUnitIds(targetScope, units);
      if (targetUnitIds.some((id) => !actorUnitIds.includes(id))) {
        return {
          allowed: false,
          reason: 'Forbidden: Target leader is assigned to units outside your scope',
        };
      }
    }

    if (newScope) {
      if (newScope.scope_type === 'global') {
        return { allowed: false, reason: 'Forbidden: Cannot grant Global scope' };
      }
      const proposedScope: UserScope = {
        user_id: targetUserId || '',
        scope_type: newScope.scope_type || 'teams',
        sector: newScope.sector ?? null,
        include_gawala: Boolean(newScope.include_gawala),
        stage_group: newScope.stage_group ?? null,
        age_gender: newScope.age_gender ?? null,
        unit_ids: newScope.unit_ids || [],
        event_ids: newScope.event_ids || [],
      };
      const proposedUnitIds = resolveScopeUnitIds(proposedScope, units);
      if (proposedUnitIds.some((id) => !actorUnitIds.includes(id))) {
        return {
          allowed: false,
          reason: 'Forbidden: Assigned units/sector/age-group exceed your own scope',
        };
      }
    }
  }

  // Special Secretary restrictions
  if (actorRoleName === 'secretary') {
    if (action === 'create_leader' || action === 'delete_leader' || action === 'assign_roles' || action === 'apply_preset') {
      return {
        allowed: false,
        reason: 'Forbidden: Team Secretaries can only toggle team-scoped permissions for leaders in their team(s)',
      };
    }
    if (newScope && newScope.scope_type && newScope.scope_type !== 'teams') {
      return {
        allowed: false,
        reason: 'Forbidden: Team Secretaries cannot change scope away from teams',
      };
    }
    if (!targetScope || targetScope.scope_type !== 'teams' || resolveScopeUnitIds(targetScope, units).length === 0) {
      return {
        allowed: false,
        reason: 'Forbidden: Team Secretaries can only manage team-scoped leaders within their exact team(s)',
      };
    }
  }

  // Anti-Escalation: Actor can only grant/revoke permissions they themselves hold
  const allToggledIds = Array.from(new Set([...grantPermissionIds, ...revokePermissionIds]));
  for (const permId of allToggledIds) {
    const permObj = actorCtx.permissions.find((p) => Number(p.id) === Number(permId));
    if (!permObj) {
      return { allowed: false, reason: `Unknown permission ID ${permId}` };
    }
    if (actorRoleName === 'secretary') {
      if (permObj.key === 'members.delete' || !SECRETARY_ALLOWED_TEAM_KEYS.has(permObj.key)) {
        return {
          allowed: false,
          reason: `Forbidden: Secretary cannot toggle "${permObj.key}"`,
        };
      }
    }
    if (!checkPermission(actorCtx, permObj.key)) {
      return {
        allowed: false,
        reason: `Forbidden: Privilege escalation blocked — you do not hold "${permObj.key}"`,
      };
    }
  }

  return { allowed: true };
}
