import { query, sql } from './db';
import {
  PermissionContext,
  normalizeUserId,
  getUserScope,
  resolveScopeUnitIds,
} from './permissions';
import {
  Permission,
  Role,
  UserRole,
  UserPermissionOverride,
  UserScope,
  Unit,
} from './types';

export interface ServerRbacState {
  permissions: Permission[];
  roles: Role[];
  rolePermissions: { roleId: number; permissionId: number }[];
  userRoles: UserRole[];
  overrides: UserPermissionOverride[];
  userScopes: UserScope[];
  units: Unit[];
}

export async function loadServerRbacState(): Promise<ServerRbacState> {
  const [permissions, roles, rolePermissions, overrides, userRoles, userScopes, units] =
    await Promise.all([
      query(`SELECT id, "key", category, description_en, description_ar FROM permissions ORDER BY id`),
      query(`SELECT id, name, description FROM roles ORDER BY id`),
      query(`SELECT role_id, permission_id FROM role_permissions`),
      query(`SELECT id, user_id, permission_id, unit_id, is_granted FROM user_permission_overrides`),
      query(`SELECT id, user_id, role_id, unit_id FROM user_roles`),
      query(`SELECT id, user_id, scope_type, sector, include_gawala, stage_group, age_gender, unit_ids, event_ids, role_pattern, updated_by, updated_at FROM user_scopes`),
      query(`SELECT id, code, name_ar, name_en, stage_group, gender, is_leadership, target_grade FROM units ORDER BY id`),
    ]);

  return {
    permissions: permissions.map((p: any) => ({
      id: Number(p.id),
      key: p.key,
      category: p.category,
      description_en: p.description_en,
      description_ar: p.description_ar,
    })),
    roles: roles.map((r: any) => ({
      id: Number(r.id),
      name: r.name,
      description: r.description,
    })),
    rolePermissions: rolePermissions.map((rp: any) => ({
      roleId: Number(rp.role_id ?? rp.roleid ?? rp.roleId),
      permissionId: Number(rp.permission_id ?? rp.permissionid ?? rp.permissionId),
    })),
    overrides: overrides.map((ov: any) => ({
      id: Number(ov.id),
      user_id: ov.user_id,
      permission_id: Number(ov.permission_id),
      unit_id: ov.unit_id !== null && ov.unit_id !== undefined ? Number(ov.unit_id) : null,
      is_granted: Boolean(ov.is_granted),
    })),
    userRoles: userRoles.map((ur: any) => ({
      id: Number(ur.id),
      user_id: ur.user_id,
      role_id: Number(ur.role_id),
      unit_id: ur.unit_id !== null && ur.unit_id !== undefined ? Number(ur.unit_id) : null,
    })),
    userScopes: userScopes.map((us: any) => ({
      id: Number(us.id),
      user_id: us.user_id,
      scope_type: us.scope_type,
      sector: us.sector || null,
      include_gawala: Boolean(us.include_gawala),
      stage_group: us.stage_group || null,
      age_gender: us.age_gender || null,
      unit_ids: Array.isArray(us.unit_ids) ? us.unit_ids.map(Number) : [],
      event_ids: Array.isArray(us.event_ids) ? us.event_ids.map(String) : [],
      role_pattern: us.role_pattern || null,
      updated_by: us.updated_by || null,
      updated_at: us.updated_at ? String(us.updated_at) : undefined,
    })),
    units: units.map((u: any) => ({
      id: Number(u.id),
      code: u.code,
      name_ar: u.name_ar,
      name_en: u.name_en,
      stage_group: u.stage_group,
      gender: u.gender,
      is_leadership: Boolean(u.is_leadership),
      target_grade: u.target_grade,
    })),
  };
}

export async function buildActorPermissionContext(
  userId: string,
  state?: ServerRbacState
): Promise<{ ctx: PermissionContext; scope: UserScope; effectiveUnitIds: number[]; email: string | null }> {
  const rbac = state || (await loadServerRbacState());
  const normId = normalizeUserId(userId);
  const userRows = await query<{ id: string; email: string }>(
    `SELECT id, email FROM users WHERE id = @uid LIMIT 1`,
    { uid: { type: sql.UniqueIdentifier, value: normId } }
  );
  const email = userRows[0]?.email || null;
  const resolvedId = userRows[0]?.id || normId;

  const ctx: PermissionContext = {
    userId: resolvedId,
    userEmail: email,
    roles: rbac.roles,
    userRoles: rbac.userRoles,
    userScopes: rbac.userScopes,
    units: rbac.units,
    permissions: rbac.permissions,
    rolePermissions: rbac.rolePermissions,
    overrides: rbac.overrides,
  };

  const scope = getUserScope(ctx, resolvedId);
  const effectiveUnitIds = resolveScopeUnitIds(scope, rbac.units);
  return { ctx, scope, effectiveUnitIds, email };
}
