'use client';

import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode, useCallback } from 'react';
import {
  User,
  Role,
  Unit,
  AuditLogEntry,
  AuditActionType,
  UserRole,
  Member,
  Patrol,
  MemberUnitHistory,
  MediaAlbum,
  MediaItem,
  ScoutAttendanceStats,
  Permission,
  UserPermissionOverride,
  UserScope,
  MediaEventItem,
  PermissionTargetContext,
} from './types';
import {
  INITIAL_USERS,
  INITIAL_ROLES,
  INITIAL_UNITS,
  INITIAL_USER_ROLES,
  INITIAL_PERMISSIONS,
  INITIAL_ROLE_PERMISSIONS,
  INITIAL_USER_OVERRIDES,
  INITIAL_AUDIT_LOGS,
  INITIAL_MEMBERS,
  INITIAL_PATROLS,
  INITIAL_MEMBER_UNIT_HISTORY,
  INITIAL_MEDIA_ALBUMS,
  INITIAL_MEDIA_ITEMS,
  INITIAL_SCOUT_SESSION_RECORDS,
  ScoutSessionRecord,
} from './data';
import {
  checkPermission,
  PermissionContext,
  isSameUser,
  normalizeUserId,
  getUserScope,
  resolveScopeUnitIds,
  isRootAdminUser,
} from './permissions';

interface AuthContextType {
  currentUser: User | null;
  currentMember: Member | null;
  currentRole: Role | null;
  currentUnit: Unit | null;
  isScout: boolean;
  userRoles: UserRole[];
  auditLogs: AuditLogEntry[];
  isSuperAdmin: boolean;
  isAuthReady: boolean;
  login: (
    identifier: string,
    password?: string
  ) => Promise<{ success: boolean; mustChangePassword?: boolean; error?: string }>;
  changePassword: (
    currentPassword: string | undefined,
    newPassword: string
  ) => Promise<{ success: boolean; error?: string }>;
  loginAs: (userId: string) => void;
  loginAsScout: (memberCode: string, pin: string) => { success: boolean; error?: string };
  loginAsMember: (memberId: string) => void;
  logout: () => void;
  can: (permissionKey: string, target?: number | null | PermissionTargetContext) => boolean;
  currentUserScope: UserScope | null;
  userScopes: UserScope[];
  mediaEvents: MediaEventItem[];
  logAction: (action: {
    action_type: AuditActionType;
    title_ar: string;
    title_en: string;
    description_ar: string;
    description_en: string;
    unit_id?: number | null;
    metadata?: Record<string, any>;
  }) => void;
  allUsers: User[];
  accessibleUnits: Unit[];
  assignLeaderUnit: (userId: string, unitId: number | null | number[], roleId?: number) => boolean;
  assignLeaderUnits: (userId: string, unitIds: number[], roleId?: number) => boolean;
  addMember: (memberData: Omit<Member, 'id'> & { id?: string }) => Promise<Member>;
  updateMember: (memberId: string, updates: Partial<Member>) => Promise<{ success: boolean; error?: string }>;
  deleteMember: (memberId: string) => Promise<boolean>;
  addLeader: (leaderData: {
    full_name: string;
    email: string;
    phone?: string;
    role_id: number;
    unit_id?: number | null;
    unit_ids?: number[];
  }) => User;
  updateLeaderProfile: (
    targetUserId: string,
    updates: Partial<User>
  ) => Promise<{ success: boolean; error?: string }>;
  deleteLeader: (userId: string) => Promise<boolean>;
  members: Member[];
  patrols: Patrol[];
  assignScoutPatrol: (memberId: string, patrolId: number | null) => boolean;
  batchAssignScoutPatrol: (memberIds: string[], patrolId: number | null) => Promise<boolean>;
  assignScoutRole: (memberId: string, patrolRole: string | null) => Promise<boolean>;
  unitCustomRoles: Record<number, string[]>;
  addUnitCustomRole: (unitId: number, roleName: string) => Promise<boolean>;
  removeUnitCustomRole: (unitId: number, roleName: string) => Promise<boolean>;
  getUnitRoles: (unitId: number) => string[];
  addPatrol: (unitId: number, nameAr: string, nameEn?: string) => Promise<Patrol | null>;
  updatePatrol: (patrolId: number, nameAr: string, nameEn?: string) => Promise<boolean>;
  reorderPatrols: (unitId: number, orderedIds: number[]) => Promise<boolean>;
  deletePatrol: (patrolId: number) => Promise<boolean>;
  scoutProgressionHistory: MemberUnitHistory[];
  getScoutAccessibleAlbums: (memberId?: string) => MediaAlbum[];
  getAlbumPhotos: (albumId: string) => MediaItem[];
  getScoutAttendanceStats: (memberId?: string) => ScoutAttendanceStats;
  getScoutSessionRecords: (memberId?: string) => ScoutSessionRecord[];
  // Permissions & Database state
  overrides: UserPermissionOverride[];
  permissions: Permission[];
  roles: Role[];
  rolePermissions: { roleId: number; permissionId: number }[];
  isDbConnected: boolean;
  isLoadingPermissions: boolean;
  isPermissionsLoaded: boolean;
  isMembersLoaded: boolean;
  updatePermissionOverride: (
    userId: string,
    permissionIds: number[],
    unitId: number | null | (number | null)[],
    isGranted: boolean
  ) => Promise<boolean>;
  setPermissionTogglesBatch: (
    userId: string,
    grants: number[],
    revokes: number[],
    unitIds?: (number | null)[]
  ) => Promise<{ success: boolean; error?: string }>;
  applyRolePresetAndScope: (params: {
    userId: string;
    roleId: number;
    scope: Partial<UserScope>;
    resetOverrides?: boolean;
  }) => Promise<{ success: boolean; error?: string }>;
  resetPermissionOverrides: (
    userId: string,
    permissionIds?: number[],
    unitId?: number | null | (number | null)[]
  ) => Promise<boolean>;
  refreshPermissions: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// LocalStorage Cache Keys for Instant Leader Permissions (Zero-flicker loading)
const CACHE_KEY_RBAC = 'scouts_cached_rbac_v3';
const CACHE_KEY_MEMBERS = 'scouts_cached_members_v2';
const CACHE_KEY_PATROLS = 'scouts_cached_patrols_v2';
const CACHE_KEY_UNIT_ROLES = 'scouts_cached_unit_roles_v1';
export const BASIC_SCOUT_ROLES = ['CP', 'CG', '3rd'] as const;

export function getScoutRolePriority(role?: string | null): number {
  const r = (role || '').trim().toUpperCase();
  if (r === 'CP') return 1;
  if (r === 'CG') return 2;
  if (r === '3RD') return 3;
  if (r.length > 0) return 4;
  return 5;
}

export function sortMembersByPatrolRole<T extends { patrol_role?: string | null }>(list: T[]): T[] {
  return [...list].sort((a, b) => getScoutRolePriority(a.patrol_role) - getScoutRolePriority(b.patrol_role));
}

export function getScoutRoleBadgeClass(role?: string | null): string {
  const r = (role || '').trim().toUpperCase();
  if (r === 'CP') {
    return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
  }
  if (r === 'CG') {
    return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800';
  }
  if (r === '3RD') {
    return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
  }
  return 'bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800';
}

interface CachedRbacState {
  users: User[];
  userRoles: UserRole[];
  userScopes?: UserScope[];
  mediaEvents?: MediaEventItem[];
  overrides: UserPermissionOverride[];
  permissions: Permission[];
  roles: Role[];
  rolePermissions: { roleId: number; permissionId: number }[];
  timestamp: number;
}

function getRbacCache(): CachedRbacState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CACHE_KEY_RBAC);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.userRoles)) {
        return parsed;
      }
    }
    // Fallback to legacy keys if present
    const legacyRoles = localStorage.getItem('scouts_user_roles');
    const legacyOverrides = localStorage.getItem('scouts_user_overrides');
    if (legacyRoles) {
      return {
        users: [],
        userRoles: JSON.parse(legacyRoles),
        overrides: legacyOverrides ? JSON.parse(legacyOverrides) : [],
        permissions: INITIAL_PERMISSIONS,
        roles: INITIAL_ROLES,
        rolePermissions: INITIAL_ROLE_PERMISSIONS,
        timestamp: Date.now(),
      };
    }
  } catch {}
  return null;
}

function saveRbacCache(data: Partial<CachedRbacState>) {
  if (typeof window === 'undefined') return;
  try {
    const current = getRbacCache() || {
      users: [],
      userRoles: [],
      overrides: [],
      permissions: INITIAL_PERMISSIONS,
      roles: INITIAL_ROLES,
      rolePermissions: INITIAL_ROLE_PERMISSIONS,
      timestamp: Date.now(),
    };
    const next: CachedRbacState = {
      users: data.users ?? current.users,
      userRoles: data.userRoles ?? current.userRoles,
      userScopes: data.userScopes ?? current.userScopes ?? [],
      mediaEvents: data.mediaEvents ?? current.mediaEvents ?? [],
      overrides: data.overrides ?? current.overrides,
      permissions: data.permissions ?? current.permissions,
      roles: data.roles ?? current.roles,
      rolePermissions: data.rolePermissions ?? current.rolePermissions,
      timestamp: Date.now(),
    };
    localStorage.setItem(CACHE_KEY_RBAC, JSON.stringify(next));
    if (data.userRoles) localStorage.setItem('scouts_user_roles', JSON.stringify(data.userRoles));
    if (data.overrides) localStorage.setItem('scouts_user_overrides', JSON.stringify(data.overrides));
  } catch {}
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);

  // Synchronously initialize current active identity from localStorage on first tick
  const [currentUserId, setCurrentUserId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const isLoggedOut = localStorage.getItem('scouts_auth_logged_out') === 'true';
      if (isLoggedOut) return '';
      const savedMemberId = localStorage.getItem('scouts_auth_member_id');
      if (savedMemberId) return '';
      const savedUserId = localStorage.getItem('scouts_auth_user_id');
      if (savedUserId) return savedUserId;
    } catch {}
    return '';
  });

  const [currentMemberId, setCurrentMemberId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const isLoggedOut = localStorage.getItem('scouts_auth_logged_out') === 'true';
      if (isLoggedOut) return '';
      const savedMemberId = localStorage.getItem('scouts_auth_member_id');
      if (savedMemberId) return savedMemberId;
    } catch {}
    return '';
  });

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Synchronously initialize cached RBAC so permissions are present on Frame 0
  const [users, setUsers] = useState<User[]>(() => {
    const cached = getRbacCache();
    return cached?.users?.length ? cached.users : [];
  });
  const [userRoles, setUserRoles] = useState<UserRole[]>(() => {
    const cached = getRbacCache();
    return cached?.userRoles?.length ? cached.userRoles : [];
  });
  const [overrides, setOverrides] = useState<UserPermissionOverride[]>(() => {
    const cached = getRbacCache();
    return cached?.overrides?.length ? cached.overrides : [];
  });
  const [permissions, setPermissions] = useState<Permission[]>(() => {
    const cached = getRbacCache();
    return cached?.permissions?.length ? cached.permissions : INITIAL_PERMISSIONS;
  });
  const [roles, setRoles] = useState<Role[]>(() => {
    const cached = getRbacCache();
    return cached?.roles?.length ? cached.roles : INITIAL_ROLES;
  });
  const [rolePermissions, setRolePermissions] = useState<{ roleId: number; permissionId: number }[]>(() => {
    const cached = getRbacCache();
    return cached?.rolePermissions?.length ? cached.rolePermissions : INITIAL_ROLE_PERMISSIONS;
  });
  const [userScopes, setUserScopes] = useState<UserScope[]>(() => {
    const cached = getRbacCache();
    return cached?.userScopes?.length ? cached.userScopes : [];
  });
  const [mediaEvents, setMediaEvents] = useState<MediaEventItem[]>(() => {
    const cached = getRbacCache();
    return cached?.mediaEvents?.length ? cached.mediaEvents : [
      { id: 'camp', name: 'Camp' },
      { id: 'sports_day', name: 'Sports Day' },
      { id: 'nady_kashfy', name: 'Nady Kashfy' },
    ];
  });

  const [members, setMembers] = useState<Member[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(CACHE_KEY_MEMBERS);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  });
  const [patrols, setPatrols] = useState<Patrol[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(CACHE_KEY_PATROLS);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  });
  const [unitCustomRoles, setUnitCustomRoles] = useState<Record<number, string[]>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem(CACHE_KEY_UNIT_ROLES);
      if (raw) return JSON.parse(raw);
    } catch {}
    return {};
  });

  const [isDbConnected, setIsDbConnected] = useState<boolean>(false);
  const [isLoadingPermissions, setIsLoadingPermissions] = useState<boolean>(() => {
    const cached = getRbacCache();
    return !(cached && cached.userRoles && cached.userRoles.length > 0);
  });
  const [isPermissionsLoaded, setIsPermissionsLoaded] = useState<boolean>(() => {
    const cached = getRbacCache();
    return Boolean(cached && cached.userRoles && cached.userRoles.length > 0);
  });
  const [isMembersLoaded, setIsMembersLoaded] = useState<boolean>(() => members.length > 0);

  // Fetch live state in parallel from PostgreSQL API routes
  const refreshPermissions = useCallback(async () => {
    try {
      const [permOutcome, memOutcome] = await Promise.allSettled([
        fetch('/api/permissions', { cache: 'no-store' }),
        fetch('/api/members', { cache: 'no-store' }),
      ]);

      if (permOutcome.status === 'fulfilled' && permOutcome.value.ok) {
        const data = await permOutcome.value.json();
        if (data.success) {
          setIsDbConnected(true);
          const nextUsers = Array.isArray(data.users) ? data.users : [];
          const nextUserRoles = Array.isArray(data.userRoles) ? data.userRoles : [];
          const nextOverrides = Array.isArray(data.overrides) ? data.overrides : [];
          const nextPermissions = Array.isArray(data.permissions) ? data.permissions : INITIAL_PERMISSIONS;
          const nextRoles = Array.isArray(data.roles) ? data.roles : INITIAL_ROLES;
          const nextRolePermissions = Array.isArray(data.rolePermissions) ? data.rolePermissions : INITIAL_ROLE_PERMISSIONS;
          const nextUserScopes = Array.isArray(data.userScopes) ? data.userScopes : [];
          const nextMediaEvents = Array.isArray(data.mediaEvents) ? data.mediaEvents : [];

          setUsers(nextUsers);
          setUserRoles(nextUserRoles);
          setOverrides(nextOverrides);
          setPermissions(nextPermissions);
          setRoles(nextRoles);
          setRolePermissions(nextRolePermissions);
          setUserScopes(nextUserScopes);
          if (nextMediaEvents.length > 0) setMediaEvents(nextMediaEvents);

          saveRbacCache({
            users: nextUsers,
            userRoles: nextUserRoles,
            userScopes: nextUserScopes,
            mediaEvents: nextMediaEvents.length > 0 ? nextMediaEvents : undefined,
            overrides: nextOverrides,
            permissions: nextPermissions,
            roles: nextRoles,
            rolePermissions: nextRolePermissions,
          });

          setIsLoadingPermissions(false);
          setIsPermissionsLoaded(true);
        }
      }

      if (memOutcome.status === 'fulfilled' && memOutcome.value.ok) {
        const memData = await memOutcome.value.json();
        if (memData.success) {
          if (Array.isArray(memData.members)) {
            setMembers(memData.members);
            try {
              localStorage.setItem(CACHE_KEY_MEMBERS, JSON.stringify(memData.members));
            } catch {}
          }
          if (Array.isArray(memData.patrols)) {
            setPatrols(memData.patrols);
            try {
              localStorage.setItem(CACHE_KEY_PATROLS, JSON.stringify(memData.patrols));
            } catch {}
          }
          if (memData.customRolesByUnit && typeof memData.customRolesByUnit === 'object') {
            setUnitCustomRoles(memData.customRolesByUnit);
            try {
              localStorage.setItem(CACHE_KEY_UNIT_ROLES, JSON.stringify(memData.customRolesByUnit));
            } catch {}
          }
        }
      }
      setIsMembersLoaded(true);
    } catch (err) {
      console.warn('Could not connect to ScoutsDB API routes:', err);
      setIsDbConnected(false);
      setIsLoadingPermissions(false);
      setIsMembersLoaded(true);
    }
  }, []);

  // Initialize auth session state from localStorage and fetch live DB on mount
  useEffect(() => {
    setIsAuthReady(true);
    refreshPermissions();
  }, [refreshPermissions]);

  const isScout = useMemo(() => Boolean(currentMemberId), [currentMemberId]);

  const currentMember = useMemo(() => {
    if (!currentMemberId) return null;
    return members.find((m) => m.id === currentMemberId) || null;
  }, [currentMemberId, members]);

  const currentUser = useMemo(() => {
    if (isScout && currentMember) {
      return {
        id: currentMember.id,
        email: currentMember.member_code,
        full_name: currentMember.full_name_ar,
        phone: currentMember.member_phone,
        is_active: currentMember.is_active,
      };
    }
    if (!currentUserId) return null;
    return (
      users.find((u) => isSameUser(u.id, currentUserId) || u.email === currentUserId) ||
      INITIAL_USERS.find((u) => isSameUser(u.id, currentUserId) || u.email === currentUserId) ||
      (isSameUser(currentUserId, 'u0') || isSameUser(currentUserId, 'eddc77ff-69dc-452b-a5e1-0359ef7a8007')
        ? {
            id: 'eddc77ff-69dc-452b-a5e1-0359ef7a8007',
            email: 'admin@scouts.org',
            full_name: 'مدير النظام (System Admin)',
            phone: '01000000000',
            is_active: true,
          }
        : null)
    );
  }, [isScout, currentMember, currentUserId, users]);

  const userRoleAssignment = useMemo(() => {
    if (isScout || !currentUserId) return null;
    return userRoles.find((ur) => isSameUser(ur.user_id, currentUserId)) || null;
  }, [isScout, currentUserId, userRoles]);

  const currentRole = useMemo(() => {
    if (isScout) {
      return {
        id: 99,
        name: 'scout',
        description: 'Scout Member (كشاف / شبل / عضو) - Youth Scout Space & Team Archive Access',
      };
    }
    if (!currentUserId || !userRoleAssignment) return null;
    return roles.find((r) => r.id === userRoleAssignment.role_id) || INITIAL_ROLES.find((r) => r.id === userRoleAssignment.role_id) || null;
  }, [isScout, currentUserId, userRoleAssignment, roles]);

  const currentUnit = useMemo(() => {
    if (isScout && currentMember) {
      return INITIAL_UNITS.find((u) => u.id === currentMember.unit_id) || null;
    }
    if (!userRoleAssignment?.unit_id) return null;
    return INITIAL_UNITS.find((u) => u.id === userRoleAssignment.unit_id) || null;
  }, [isScout, currentMember, userRoleAssignment]);

  const isSuperAdmin = useMemo(() => {
    if (isScout || !currentUserId) return false;
    return (
      isRootAdminUser(currentUserId, currentUser?.email) ||
      currentRole?.name === 'system_admin' ||
      currentRole?.name === 'admin' ||
      userRoles.some((ur) => isSameUser(ur.user_id, currentUserId) && ur.role_id === 1)
    );
  }, [isScout, currentUserId, currentUser, currentRole, userRoles]);

  // Dynamic Permission Engine Context connected to live database overrides & scopes
  const permContext = useMemo<PermissionContext>(() => {
    return {
      userId: currentUserId,
      userEmail: currentUser?.email || null,
      roles: roles.length > 0 ? roles : INITIAL_ROLES,
      userRoles,
      userScopes,
      units: INITIAL_UNITS,
      permissions: permissions.length > 0 ? permissions : INITIAL_PERMISSIONS,
      rolePermissions: rolePermissions.length > 0 ? rolePermissions : INITIAL_ROLE_PERMISSIONS,
      overrides,
    };
  }, [currentUserId, currentUser?.email, userRoles, userScopes, overrides, roles, permissions, rolePermissions]);

  const currentUserScope = useMemo<UserScope | null>(() => {
    if (isScout || !currentUserId) return null;
    return getUserScope(permContext, currentUserId);
  }, [isScout, currentUserId, permContext]);

  const can = (permissionKey: string, target?: number | null | PermissionTargetContext): boolean => {
    if (!currentUserId && !isScout) {
      return false;
    }
    if (isScout) {
      if (
        permissionKey === 'scout.portal.view' ||
        permissionKey === 'scout.attendance.view_self' ||
        permissionKey === 'scout.media.view_team_history'
      ) {
        return true;
      }
      return false;
    }
    if (isRootAdminUser(currentUserId, currentUser?.email)) {
      return true;
    }
    return checkPermission(permContext, permissionKey, target);
  };

  const loginAs = (userId: string) => {
    const targetUser =
      users.find((u) => isSameUser(u.id, userId) || u.id === userId || u.email === userId) ||
      INITIAL_USERS.find((u) => isSameUser(u.id, userId) || u.id === userId || u.email === userId);
    if (targetUser) {
      setCurrentUserId(targetUser.id);
      setCurrentMemberId('');
      try {
        localStorage.removeItem('scouts_auth_logged_out');
        localStorage.setItem('scouts_auth_user_id', targetUser.id);
        localStorage.removeItem('scouts_auth_member_id');
      } catch {}

      logAction({
        action_type: 'user_login',
        title_ar: 'تسجيل دخول قائد للمنظومة',
        title_en: 'Leader Logged In',
        description_ar: `قام ${targetUser.full_name} بتسجيل الدخول إلى النظام`,
        description_en: `${targetUser.full_name} authenticated into the system`,
        unit_id: userRoles.find((ur) => isSameUser(ur.user_id, targetUser.id))?.unit_id,
      });
    }
  };

  const loginAsMember = (memberId: string) => {
    const targetMember = members.find((m) => m.id === memberId);
    if (targetMember) {
      setCurrentMemberId(memberId);
      setCurrentUserId('');
      try {
        localStorage.removeItem('scouts_auth_logged_out');
        localStorage.setItem('scouts_auth_member_id', memberId);
        localStorage.removeItem('scouts_auth_user_id');
      } catch {}

      logAction({
        action_type: 'user_login',
        title_ar: 'تسجيل دخول كشاف / شبل',
        title_en: 'Scout Logged In',
        description_ar: `قام الكشاف ${targetMember.full_name_ar} (${targetMember.member_code}) بتسجيل الدخول`,
        description_en: `Scout ${targetMember.full_name_ar} authenticated into Scout Space`,
        unit_id: targetMember.unit_id,
      });
    }
  };

  const loginAsScout = (memberCode: string, pin: string): { success: boolean; error?: string } => {
    const cleanCode = memberCode.trim().toUpperCase();
    const cleanPin = pin.trim();

    const targetMember = members.find(
      (m) => m.member_code.toUpperCase() === cleanCode
    );

    if (!targetMember) {
      return { success: false, error: 'كود الكشاف ده مش متسجل (Invalid Scout Code)' };
    }

    if (cleanPin !== '1234') {
      return { success: false, error: 'رمز الدخول السري غير صحيح (Invalid PIN)' };
    }

    loginAsMember(targetMember.id);
    return { success: true };
  };

  const login = async (
    identifier: string,
    pass?: string
  ): Promise<{ success: boolean; mustChangePassword?: boolean; error?: string }> => {
    const cleanId = identifier.trim();
    const cleanPass = pass || '';
    if (!cleanId || !cleanPass) {
      return { success: false, error: 'اكتب اسم المستخدم وكلمة السر' };
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanId, password: cleanPass }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.user) {
        return { success: false, error: data.error || 'اسم المستخدم أو كلمة السر غلط' };
      }

      const authenticatedUser: User = data.user;
      setUsers((prev) => {
        const exists = prev.some((u) => isSameUser(u.id, authenticatedUser.id));
        return exists
          ? prev.map((u) => (isSameUser(u.id, authenticatedUser.id) ? { ...u, ...authenticatedUser } : u))
          : [...prev, authenticatedUser];
      });

      loginAs(authenticatedUser.id);
      return {
        success: true,
        mustChangePassword: Boolean(authenticatedUser.must_change_password),
      };
    } catch (e: any) {
      console.error('Login API error:', e);
      return { success: false, error: e?.message || 'حصلت مشكلة في الاتصال بالسيرفر' };
    }
  };

  const changePassword = async (
    currentPassword: string | undefined,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!currentUser?.id) {
      return { success: false, error: 'مفيش حساب مسجل دخول حالياً' };
    }
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'فشل تغيير كلمة السر' };
      }

      setUsers((prev) =>
        prev.map((u) =>
          isSameUser(u.id, currentUser.id) ? { ...u, must_change_password: false } : u
        )
      );

      return { success: true };
    } catch (e: any) {
      console.error('Change password API error:', e);
      return { success: false, error: e?.message || 'حصلت مشكلة في الاتصال بالسيرفر' };
    }
  };

  const logout = () => {
    setCurrentUserId('');
    setCurrentMemberId('');
    try {
      localStorage.setItem('scouts_auth_logged_out', 'true');
      localStorage.removeItem('scouts_auth_user_id');
      localStorage.removeItem('scouts_auth_member_id');
    } catch {}
  };

  const logAction = (action: {
    action_type: AuditActionType;
    title_ar: string;
    title_en: string;
    description_ar: string;
    description_en: string;
    unit_id?: number | null;
    metadata?: Record<string, any>;
  }) => {
    const newLog: AuditLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      user_id: currentUserId || 'system',
      user_name: currentUser?.full_name || 'System User',
      unit_id: action.unit_id || null,
      unit_name: action.unit_id ? INITIAL_UNITS.find((u) => u.id === action.unit_id)?.name_ar : undefined,
      action_type: action.action_type,
      title_ar: action.title_ar,
      title_en: action.title_en,
      description_ar: action.description_ar,
      description_en: action.description_en,
      metadata: action.metadata,
      timestamp: new Date().toISOString(),
    };

    setAuditLogs((prev) => [newLog, ...prev.slice(0, 49)]);

    // Live persistence to Microsoft SQL Server
    fetch('/api/audit-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: currentUserId,
        unitId: action.unit_id,
        actionType: action.action_type,
        titleAr: action.title_ar,
        titleEn: action.title_en,
        descriptionAr: action.description_ar,
        descriptionEn: action.description_en,
        metadata: action.metadata,
      }),
    }).catch((e) => console.warn('Audit log write error:', e));
  };

  const accessibleUnits = useMemo(() => {
    if (!currentUserId && !isScout) {
      return [];
    }
    const canViewLeadersUnit =
      isSuperAdmin ||
      currentRole?.name === 'general_leader' ||
      currentRole?.name === 'secretary_leader';

    if (isSuperAdmin) {
      return INITIAL_UNITS;
    }
    if (isScout && currentMember) {
      return INITIAL_UNITS.filter((u) => u.id === currentMember.unit_id);
    }
    if (!currentUserScope) return [];
    const allowedIds = resolveScopeUnitIds(currentUserScope, INITIAL_UNITS);
    return INITIAL_UNITS.filter(
      (u) => allowedIds.includes(u.id) && (canViewLeadersUnit || !u.is_leadership)
    );
  }, [isSuperAdmin, isScout, currentMember, currentUserId, currentUserScope, currentRole]);

  // Update Permission Override with live Database persistence (supports single unit or array of units)
  const updatePermissionOverride = async (
    userId: string,
    permissionIds: number[],
    unitId: number | null | (number | null)[],
    isGranted: boolean
  ): Promise<boolean> => {
    const normId = normalizeUserId(userId);
    const unitIdsList: (number | null)[] = Array.isArray(unitId) ? unitId : [unitId];
    try {
      const res = await fetch('/api/permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUserId || '',
        },
        body: JSON.stringify({
          action: 'override',
          actorUserId: currentUserId,
          userId: normId,
          permissionIds,
          unitIds: unitIdsList,
          unitId: unitIdsList[0] ?? null,
          isGranted,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return false;
      }
      if (data.overrides) {
        setOverrides(data.overrides);
        saveRbacCache({ overrides: data.overrides });
      }
      if (data.userScopes) {
        setUserScopes(data.userScopes);
        saveRbacCache({ userScopes: data.userScopes });
      }
      return true;
    } catch (err) {
      console.error('Failed to save override to database:', err);
      return false;
    }
  };

  // Atomic batch toggle (grants + revokes in a single request)
  const setPermissionTogglesBatch = async (
    userId: string,
    grants: number[],
    revokes: number[],
    unitIds: (number | null)[] = [null]
  ): Promise<{ success: boolean; error?: string }> => {
    const normId = normalizeUserId(userId);
    try {
      const res = await fetch('/api/permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUserId || '',
        },
        body: JSON.stringify({
          action: 'set_toggles',
          actorUserId: currentUserId,
          userId: normId,
          grants,
          revokes,
          unitIds,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to update permission toggles' };
      }
      if (data.overrides) {
        setOverrides(data.overrides);
        saveRbacCache({ overrides: data.overrides });
      }
      if (data.userScopes) {
        setUserScopes(data.userScopes);
        saveRbacCache({ userScopes: data.userScopes });
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  };

  // Apply Role Preset & Multi-Dimensional Scope
  const applyRolePresetAndScope = async (params: {
    userId: string;
    roleId: number;
    scope: Partial<UserScope>;
    resetOverrides?: boolean;
  }): Promise<{ success: boolean; error?: string }> => {
    const normId = normalizeUserId(params.userId);
    try {
      const res = await fetch('/api/permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUserId || '',
        },
        body: JSON.stringify({
          action: 'apply_preset',
          actorUserId: currentUserId,
          userId: normId,
          roleId: params.roleId,
          scope: params.scope,
          resetOverrides: params.resetOverrides ?? false,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to update role and scope' };
      }
      if (data.userRoles) setUserRoles(data.userRoles);
      if (data.userScopes) setUserScopes(data.userScopes);
      if (data.overrides) setOverrides(data.overrides);
      saveRbacCache({
        userRoles: data.userRoles,
        userScopes: data.userScopes,
        overrides: data.overrides,
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error' };
    }
  };

  // Reset Permission Overrides with live Database persistence (supports single unit or array of units)
  const resetPermissionOverrides = async (
    userId: string,
    permissionIds?: number[],
    unitId?: number | null | (number | null)[]
  ): Promise<boolean> => {
    const normId = normalizeUserId(userId);
    const unitIdsList = unitId !== undefined ? (Array.isArray(unitId) ? unitId : [unitId]) : undefined;
    try {
      const res = await fetch('/api/permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUserId || '',
        },
        body: JSON.stringify(
          permissionIds && permissionIds.length > 0
            ? { action: 'reset_module', actorUserId: currentUserId, userId: normId, permissionIds, unitIds: unitIdsList, unitId: unitIdsList?.[0] ?? null }
            : { action: 'reset_all', actorUserId: currentUserId, userId: normId }
        ),
      });
      const data = await res.json();
      if (res.ok && data.success && data.overrides) {
        setOverrides(data.overrides);
        saveRbacCache({ overrides: data.overrides });
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to reset overrides in database:', err);
      return false;
    }
  };

  // Assign Leader Units & Role with live Database persistence
  const assignLeaderUnits = (userId: string, unitIds: number[], roleId?: number): boolean => {
    const targetUser =
      users.find((u) => isSameUser(u.id, userId)) ||
      INITIAL_USERS.find((u) => isSameUser(u.id, userId));
    if (!targetUser) return false;

    const existing = userRoles.find((ur) => isSameUser(ur.user_id, userId));
    const effectiveRoleId = roleId !== undefined ? roleId : (existing?.role_id ?? 4);

    // Save to Database
    const normId = normalizeUserId(userId);
    fetch('/api/permissions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': currentUserId || '',
      },
      body: JSON.stringify({
        action: 'assign_roles',
        actorUserId: currentUserId,
        userId: normId,
        unitIds,
        roleId: effectiveRoleId,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.userRoles) {
          setUserRoles(data.userRoles);
          if (data.userScopes) setUserScopes(data.userScopes);
          saveRbacCache({ userRoles: data.userRoles, userScopes: data.userScopes });
        }
      })
      .catch((e) => console.error('Database role assignment error:', e));

    // Optimistically update local state
    setUserRoles((prev) => {
      const otherUserRoles = prev.filter((ur) => !isSameUser(ur.user_id, userId));
      let newRoles: UserRole[] = [];
      if (unitIds.length === 0) {
        newRoles = [
          {
            id: Date.now(),
            user_id: targetUser.id,
            role_id: effectiveRoleId,
            unit_id: null,
          },
        ];
      } else {
        newRoles = unitIds.map((uId, idx) => ({
          id: Date.now() + idx,
          user_id: targetUser.id,
          role_id: effectiveRoleId,
          unit_id: uId,
        }));
      }
      const updated = [...otherUserRoles, ...newRoles];
      saveRbacCache({ userRoles: updated });
      return updated;
    });

    const assignedUnitsObjs = unitIds
      .map((id) => INITIAL_UNITS.find((u) => u.id === id))
      .filter(Boolean);
    const unitNamesAr = assignedUnitsObjs.length > 0
      ? assignedUnitsObjs.map((u) => u!.name_ar).join('، ')
      : 'نطاق عام (كامل الفوج)';
    const unitNamesEn = assignedUnitsObjs.length > 0
      ? assignedUnitsObjs.map((u) => u!.name_en).join(', ')
      : 'Global Troop Scope';

    logAction({
      action_type: 'leader_team_assigned',
      title_ar: 'تعيين قائد لفرق ومراحل',
      title_en: 'Leader Teams Assigned',
      description_ar: `قام قائد الفوج بتعيين القائد ${targetUser.full_name} إلى: ${unitNamesAr}`,
      description_en: `Leader ${targetUser.full_name} assigned to teams: ${unitNamesEn}`,
      unit_id: unitIds[0] || null,
      metadata: { target_user_id: userId, unit_ids: unitIds, role_id: roleId },
    });

    return true;
  };

  const assignLeaderUnit = (userId: string, unitId: number | null | number[], roleId?: number): boolean => {
    if (Array.isArray(unitId)) {
      return assignLeaderUnits(userId, unitId, roleId);
    }
    return assignLeaderUnits(userId, unitId === null ? [] : [unitId], roleId);
  };

  const assignScoutPatrol = (memberId: string, patrolId: number | null): boolean => {
    const targetMember = members.find((m) => m.id === memberId);
    if (!targetMember) return false;

    const hasAccess = isSuperAdmin || accessibleUnits.some((u) => u.id === targetMember.unit_id);
    if (!hasAccess) {
      return false;
    }

    // Optimistically update local state & cache
    setMembers((prev) => {
      const updated = prev.map((m) =>
        m.id === memberId
          ? { ...m, patrol_id: patrolId, ...(patrolId === null ? { patrol_role: null } : {}) }
          : m
      );
      try {
        localStorage.setItem(CACHE_KEY_MEMBERS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    // Persist to Neon Postgres DB
    fetch('/api/members', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'assign_patrol',
        memberId,
        patrolId,
      }),
    }).catch((e) => console.error('Failed to assign scout patrol in DB:', e));

    const targetPatrol = patrolId ? patrols.find((p) => p.id === patrolId) : null;
    const patrolNameAr = targetPatrol ? targetPatrol.name_ar : 'بدون طليعة';
    const patrolNameEn = targetPatrol ? targetPatrol.name_en : 'Unassigned';

    logAction({
      action_type: 'patrol_assigned',
      title_ar: 'توزيع كشاف على طليعة / سداسي',
      title_en: 'Scout Assigned to Patrol',
      description_ar: `تم تعيين الكشاف ${targetMember.full_name_ar} إلى ${patrolNameAr}`,
      description_en: `Scout ${targetMember.full_name_ar} assigned to ${patrolNameEn}`,
      unit_id: targetMember.unit_id,
      metadata: { member_id: memberId, patrol_id: patrolId },
    });

    return true;
  };

  const batchAssignScoutPatrol = async (memberIds: string[], patrolId: number | null): Promise<boolean> => {
    if (!memberIds || memberIds.length === 0) return false;
    const idSet = new Set(memberIds);

    // Optimistically update local state & cache
    setMembers((prev) => {
      const updated = prev.map((m) =>
        idSet.has(m.id)
          ? { ...m, patrol_id: patrolId, ...(patrolId === null ? { patrol_role: null } : {}) }
          : m
      );
      try {
        localStorage.setItem(CACHE_KEY_MEMBERS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    try {
      const res = await fetch('/api/members', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'batch_assign_patrol',
          memberIds,
          patrolId,
        }),
      });
      const data = await res.json();
      return Boolean(data.success);
    } catch (e) {
      console.error('Failed to batch assign scout patrol in DB:', e);
      return false;
    }
  };

  const assignScoutRole = async (memberId: string, patrolRole: string | null): Promise<boolean> => {
    const targetMember = members.find((m) => m.id === memberId);
    if (!targetMember) return false;

    const hasAccess = isSuperAdmin || accessibleUnits.some((u) => u.id === targetMember.unit_id);
    if (!hasAccess) {
      return false;
    }

    const cleanRole =
      patrolRole !== null && patrolRole !== undefined && patrolRole.trim() !== '' && patrolRole !== 'none'
        ? patrolRole.trim()
        : null;

    // Optimistically update local member state & cache
    setMembers((prev) => {
      const updated = prev.map((m) => (m.id === memberId ? { ...m, patrol_role: cleanRole } : m));
      try {
        localStorage.setItem(CACHE_KEY_MEMBERS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    // Optimistically register custom role at team level if not a basic role
    if (cleanRole && !BASIC_SCOUT_ROLES.includes(cleanRole as any)) {
      setUnitCustomRoles((prev) => {
        const existing = prev[targetMember.unit_id] || [];
        if (existing.includes(cleanRole)) return prev;
        const next = { ...prev, [targetMember.unit_id]: [...existing, cleanRole] };
        try {
          localStorage.setItem(CACHE_KEY_UNIT_ROLES, JSON.stringify(next));
        } catch {}
        return next;
      });
    }

    logAction({
      action_type: 'patrol_role_assigned',
      title_ar: 'تعيين دور كشفي داخل التشكيل',
      title_en: 'Scout Patrol Role Assigned',
      description_ar: cleanRole
        ? `تم تعيين دور (${cleanRole}) للكشاف ${targetMember.full_name_ar}`
        : `تم إلغاء الدور الكشفي للكشاف ${targetMember.full_name_ar}`,
      description_en: cleanRole
        ? `Assigned role (${cleanRole}) to scout ${targetMember.full_name_ar}`
        : `Cleared patrol role for scout ${targetMember.full_name_ar}`,
      unit_id: targetMember.unit_id,
      metadata: { member_id: memberId, patrol_role: cleanRole },
    });

    try {
      const res = await fetch('/api/members', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign_patrol_role',
          memberId,
          patrolRole: cleanRole,
        }),
      });
      const data = await res.json();
      return Boolean(data.success);
    } catch (e) {
      console.error('Failed to assign scout patrol role in DB:', e);
      return false;
    }
  };

  const addUnitCustomRole = async (unitId: number, roleName: string): Promise<boolean> => {
    const cleanRole = roleName.trim();
    if (!unitId || !cleanRole) return false;
    if (BASIC_SCOUT_ROLES.includes(cleanRole as any)) return true;

    setUnitCustomRoles((prev) => {
      const existing = prev[unitId] || [];
      if (existing.includes(cleanRole)) return prev;
      const next = { ...prev, [unitId]: [...existing, cleanRole] };
      try {
        localStorage.setItem(CACHE_KEY_UNIT_ROLES, JSON.stringify(next));
      } catch {}
      return next;
    });

    try {
      const res = await fetch('/api/members', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_unit_custom_role',
          unitId,
          roleName: cleanRole,
        }),
      });
      const data = await res.json();
      return Boolean(data.success);
    } catch (e) {
      console.error('Failed to add custom unit role in DB:', e);
      return false;
    }
  };

  const removeUnitCustomRole = async (unitId: number, roleName: string): Promise<boolean> => {
    const cleanRole = roleName.trim();
    if (!unitId || !cleanRole) return false;

    setUnitCustomRoles((prev) => {
      const existing = prev[unitId] || [];
      const next = { ...prev, [unitId]: existing.filter((r) => r !== cleanRole) };
      try {
        localStorage.setItem(CACHE_KEY_UNIT_ROLES, JSON.stringify(next));
      } catch {}
      return next;
    });

    try {
      const res = await fetch('/api/members', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'remove_unit_custom_role',
          unitId,
          roleName: cleanRole,
        }),
      });
      const data = await res.json();
      return Boolean(data.success);
    } catch (e) {
      console.error('Failed to remove custom unit role in DB:', e);
      return false;
    }
  };

  const getUnitRoles = useCallback(
    (unitId: number): string[] => {
      const customFromMap = unitCustomRoles[unitId] || [];
      const customFromMembers = members
        .filter((m) => m.unit_id === unitId && m.patrol_role && m.patrol_role.trim() !== '')
        .map((m) => m.patrol_role!.trim());

      const all = [...BASIC_SCOUT_ROLES, ...customFromMap, ...customFromMembers];
      const seen = new Set<string>();
      const unique: string[] = [];
      for (const r of all) {
        if (!seen.has(r)) {
          seen.add(r);
          unique.push(r);
        }
      }
      return unique;
    },
    [unitCustomRoles, members]
  );

  const addMember = async (memberData: Omit<Member, 'id'> & { id?: string }): Promise<Member> => {
    const res = await fetch('/api/members', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(memberData),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success || !data?.member) {
      throw new Error(data?.error || 'Failed to save scout to database');
    }

    const savedMember: Member = data.member;

    setMembers((prev) => {
      const updated = [savedMember, ...prev.filter((m) => m.id !== savedMember.id)];
      try {
        localStorage.setItem(CACHE_KEY_MEMBERS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    logAction({
      action_type: 'member_created',
      title_ar: 'إضافة عضو كشفي جديد',
      title_en: 'New Scout Member Added',
      description_ar: `تم إضافة الكشاف (${savedMember.full_name_ar})`,
      description_en: `Scout member (${savedMember.full_name_ar}) registered in the directory`,
      unit_id: savedMember.unit_id,
      metadata: { member_id: savedMember.id, member_code: savedMember.member_code },
    });

    return savedMember;
  };

  const addLeader = (leaderData: {
    full_name: string;
    email: string;
    phone?: string;
    role_id: number;
    unit_id?: number | null;
    unit_ids?: number[];
  }): User => {
    const newId = `u_${Date.now()}`;
    const newUser: User = {
      id: newId,
      full_name: leaderData.full_name,
      email: leaderData.email,
      phone: leaderData.phone || '',
      is_active: true,
    };

    // Save to database
    fetch('/api/permissions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': currentUserId || '',
      },
      body: JSON.stringify({
        action: 'create_leader',
        actorUserId: currentUserId,
        full_name: leaderData.full_name,
        email: leaderData.email,
        phone: leaderData.phone,
        role_id: leaderData.role_id,
        unit_ids: leaderData.unit_ids || (leaderData.unit_id ? [leaderData.unit_id] : []),
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          if (data.users) setUsers(data.users);
          if (data.userRoles) setUserRoles(data.userRoles);
          if (data.userScopes) setUserScopes(data.userScopes);
          saveRbacCache({ users: data.users, userRoles: data.userRoles, userScopes: data.userScopes });
        }
      })
      .catch((e) => console.error('Database leader creation error:', e));

    setUsers((prev) => [...prev, newUser]);

    const targetUnitIds: number[] = leaderData.unit_ids
      ? leaderData.unit_ids
      : leaderData.unit_id !== null && leaderData.unit_id !== undefined
      ? [leaderData.unit_id]
      : [];

    let newRoleAssignments: UserRole[] = [];
    if (targetUnitIds.length === 0) {
      newRoleAssignments = [
        {
          id: Date.now(),
          user_id: newId,
          role_id: leaderData.role_id,
          unit_id: null,
        },
      ];
    } else {
      newRoleAssignments = targetUnitIds.map((uId, idx) => ({
        id: Date.now() + idx,
        user_id: newId,
        role_id: leaderData.role_id,
        unit_id: uId,
      }));
    }

    setUserRoles((prev) => [...prev, ...newRoleAssignments]);

    logAction({
      action_type: 'leader_created',
      title_ar: 'إضافة قائد جديد للمنظومة',
      title_en: 'New Leader Registered',
      description_ar: `القائد (${newUser.full_name}) اتسجل واتحددت فرقه`,
      description_en: `Leader (${newUser.full_name}) registered and assigned role/teams`,
      unit_id: targetUnitIds[0] || null,
      metadata: { user_id: newId, role_id: leaderData.role_id, unit_ids: targetUnitIds },
    });

    return newUser;
  };

  const deleteMember = async (memberId: string): Promise<boolean> => {
    const targetMember = members.find((m) => m.id === memberId);
    if (!targetMember) return false;

    // Optimistically update local state
    setMembers((prev) => prev.filter((m) => m.id !== memberId));

    try {
      const res = await fetch('/api/members', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUserId || '',
        },
        body: JSON.stringify({ memberId, actorUserId: currentUserId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        await refreshPermissions();
        return false;
      }

      logAction({
        action_type: 'member_deleted',
        title_ar: 'حذف عضو كشفي',
        title_en: 'Scout Member Deleted',
        description_ar: `تم مسح الكشاف (${targetMember.full_name_ar}) [${targetMember.member_code}]`,
        description_en: `Scout member (${targetMember.full_name_ar}) [${targetMember.member_code}] deleted from system`,
        unit_id: targetMember.unit_id,
        metadata: { member_id: memberId, member_code: targetMember.member_code },
      });

      return Boolean(data.success);
    } catch (e) {
      console.error('Failed to delete member from DB:', e);
      return false;
    }
  };

  const updateMember = async (
    memberId: string,
    updates: Partial<Member>
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/members', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_member',
          memberId,
          actorUserId: currentUser?.id,
          ...updates,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to update scout profile' };
      }

      if (data.member) {
        setMembers((prev) =>
          prev.map((m) => (m.id === memberId ? { ...m, ...data.member } : m))
        );
      }

      logAction({
        action_type: 'member_updated' as AuditActionType,
        title_ar: 'تعديل بيانات كشاف',
        title_en: 'Scout Profile Updated',
        description_ar: `تم تعديل بيانات الكشاف (${updates.full_name_ar || data.member?.full_name_ar || ''})`,
        description_en: `Updated profile for scout (${updates.full_name_ar || data.member?.full_name_ar || ''})`,
        unit_id: updates.unit_id ?? data.member?.unit_id ?? null,
        metadata: { member_id: memberId },
      });

      return { success: true };
    } catch (e: any) {
      console.error('Failed to update member in DB:', e);
      return { success: false, error: e?.message || 'Network error while updating scout' };
    }
  };

  const updateLeaderProfile = async (
    targetUserId: string,
    updates: Partial<User>
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_leader_profile',
          actorUserId: currentUser?.id,
          targetUserId,
          full_name: updates.full_name,
          full_name_en: updates.full_name_en,
          email: updates.email,
          phone: updates.phone,
          university_faculty: updates.university_faculty,
          academic_year: updates.academic_year,
          date_of_birth: updates.date_of_birth,
          address: updates.address,
          father_of_confession: updates.father_of_confession,
          church_services: updates.church_services,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to update leader profile' };
      }
      if (data.users) {
        setUsers(data.users);
        saveRbacCache({ users: data.users });
      }
      return { success: true };
    } catch (e: any) {
      console.error('Failed to update leader profile:', e);
      return { success: false, error: e?.message || 'Network error' };
    }
  };

  const deleteLeader = async (userId: string): Promise<boolean> => {
    const targetUser = users.find((u) => u.id === userId);
    if (!targetUser) return false;
    if (targetUser.email.toLowerCase() === 'admin@scouts.org') {
      console.warn('Cannot delete root System Admin');
      return false;
    }

    // Optimistically update local state
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    setUserRoles((prev) => prev.filter((ur) => ur.user_id !== userId));
    setOverrides((prev) => prev.filter((ov) => ov.user_id !== userId));

    try {
      const res = await fetch('/api/permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUserId || '',
        },
        body: JSON.stringify({ action: 'delete_leader', actorUserId: currentUserId, userId }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.users) setUsers(data.users);
        if (data.userRoles) setUserRoles(data.userRoles);
        if (data.userScopes) setUserScopes(data.userScopes);
        if (data.overrides) setOverrides(data.overrides);
        saveRbacCache({
          users: data.users || [],
          userRoles: data.userRoles || [],
          userScopes: data.userScopes || [],
          overrides: data.overrides || [],
        });
      }

      logAction({
        action_type: 'leader_deleted',
        title_ar: 'حذف حساب قائد',
        title_en: 'Leader Account Deleted',
        description_ar: `تم مسح حساب القائد (${targetUser.full_name})`,
        description_en: `Leader account (${targetUser.full_name}) deleted from system`,
        unit_id: null,
        metadata: { user_id: userId, email: targetUser.email },
      });

      return Boolean(data.success);
    } catch (e) {
      console.error('Failed to delete leader from DB:', e);
      return false;
    }
  };

  const addPatrol = async (unitId: number, nameAr: string, nameEn?: string): Promise<Patrol | null> => {
    try {
      const res = await fetch('/api/patrols', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unit_id: unitId, name_ar: nameAr, name_en: nameEn }),
      });
      const data = await res.json();
      if (data.success && data.patrol) {
        setPatrols((prev) => {
          const updated = [...prev, data.patrol];
          try {
            localStorage.setItem(CACHE_KEY_PATROLS, JSON.stringify(updated));
          } catch {}
          return updated;
        });
        return data.patrol;
      }
      return null;
    } catch (e) {
      console.error('Failed to create patrol:', e);
      return null;
    }
  };

  const updatePatrol = async (patrolId: number, nameAr: string, nameEn?: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/patrols', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: patrolId, name_ar: nameAr, name_en: nameEn }),
      });
      const data = await res.json();
      if (data.success && data.patrol) {
        setPatrols((prev) => {
          const updated = prev.map((p) => (p.id === patrolId ? { ...p, name_ar: nameAr, name_en: nameEn || '' } : p));
          try {
            localStorage.setItem(CACHE_KEY_PATROLS, JSON.stringify(updated));
          } catch {}
          return updated;
        });
        return true;
      }
      return false;
    } catch (e) {
      console.error('Failed to update patrol:', e);
      return false;
    }
  };

  const reorderPatrols = async (unitId: number, orderedIds: number[]): Promise<boolean> => {
    // Optimistically update order_index in state
    setPatrols((prev) => {
      const updated = prev.map((p) => {
        if (p.unit_id === unitId) {
          const newIdx = orderedIds.indexOf(p.id);
          if (newIdx !== -1) {
            return { ...p, order_index: newIdx };
          }
        }
        return p;
      }).sort((a, b) => {
        if (a.unit_id !== b.unit_id) return a.unit_id - b.unit_id;
        return (a.order_index ?? 0) - (b.order_index ?? 0);
      });
      try {
        localStorage.setItem(CACHE_KEY_PATROLS, JSON.stringify(updated));
      } catch {}
      return updated;
    });

    try {
      const res = await fetch('/api/patrols', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reorder', unit_id: unitId, ordered_ids: orderedIds }),
      });
      const data = await res.json();
      return Boolean(data.success);
    } catch (e) {
      console.error('Failed to reorder patrols:', e);
      return false;
    }
  };

  const deletePatrol = async (patrolId: number): Promise<boolean> => {
    try {
      const res = await fetch(`/api/patrols?id=${patrolId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setPatrols((prev) => {
          const updated = prev.filter((p) => p.id !== patrolId);
          try {
            localStorage.setItem(CACHE_KEY_PATROLS, JSON.stringify(updated));
          } catch {}
          return updated;
        });
        setMembers((prev) => {
          const updated = prev.map((m) => (m.patrol_id === patrolId ? { ...m, patrol_id: null } : m));
          try {
            localStorage.setItem(CACHE_KEY_MEMBERS, JSON.stringify(updated));
          } catch {}
          return updated;
        });
        return true;
      }
      return false;
    } catch (e) {
      console.error('Failed to delete patrol:', e);
      return false;
    }
  };


  const scoutProgressionHistory = useMemo(() => {
    if (!currentMemberId) return [];
    return INITIAL_MEMBER_UNIT_HISTORY.filter((h) => h.member_id === currentMemberId);
  }, [currentMemberId]);

  const getScoutAccessibleAlbums = useCallback(
    (memberId?: string): MediaAlbum[] => {
      const targetId = memberId || currentMemberId;
      if (!targetId) return [];

      const targetMem = members.find((m) => m.id === targetId);
      if (!targetMem) return [];

      const history = INITIAL_MEMBER_UNIT_HISTORY.filter((h) => h.member_id === targetId);
      const allowedUnitYears = history.map((h) => ({ unit_id: h.unit_id, year: h.year }));
      allowedUnitYears.push({ unit_id: targetMem.unit_id, year: 2026 });

      return INITIAL_MEDIA_ALBUMS.filter((album) =>
        allowedUnitYears.some((uy) => uy.unit_id === album.unit_id && uy.year === album.year)
      );
    },
    [currentMemberId, members]
  );

  const getAlbumPhotos = useCallback((albumId: string): MediaItem[] => {
    return INITIAL_MEDIA_ITEMS.filter((item) => item.album_id === albumId);
  }, []);

  const getScoutAttendanceStats = useCallback(
    (memberId?: string): ScoutAttendanceStats => {
      const targetId = memberId || currentMemberId;
      if (!targetId) {
        return {
          totalSessions: 24,
          presentCount: 22,
          excusedCount: 1,
          absentCount: 1,
          lateCount: 0,
          percentage: 92,
          streak: 6,
          honorRank: 'gold',
        };
      }
      return {
        totalSessions: 26,
        presentCount: 24,
        excusedCount: 1,
        absentCount: 1,
        lateCount: 0,
        percentage: 92.3,
        streak: 7,
        honorRank: 'gold',
      };
    },
    [currentMemberId]
  );

  const getScoutSessionRecords = useCallback(
    (memberId?: string): ScoutSessionRecord[] => {
      const targetId = memberId || currentMemberId;
      if (!targetId) return INITIAL_SCOUT_SESSION_RECORDS;
      return INITIAL_SCOUT_SESSION_RECORDS.filter((r) => r.member_id === targetId || r.member_id === 'm1');
    },
    [currentMemberId]
  );

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        currentMember,
        currentRole,
        currentUnit,
        isScout,
        userRoles,
        auditLogs,
        isSuperAdmin,
        isAuthReady,
        login,
        changePassword,
        loginAs,
        loginAsScout,
        loginAsMember,
        logout,
        can,
        currentUserScope,
        userScopes,
        mediaEvents,
        logAction,
        allUsers: users,
        accessibleUnits,
        assignLeaderUnit,
        assignLeaderUnits,
        addMember,
        updateMember,
        deleteMember,
        addLeader,
        updateLeaderProfile,
        deleteLeader,
        members,
        patrols,
        assignScoutPatrol,
        batchAssignScoutPatrol,
        assignScoutRole,
        unitCustomRoles,
        addUnitCustomRole,
        removeUnitCustomRole,
        getUnitRoles,
        addPatrol,
        updatePatrol,
        reorderPatrols,
        deletePatrol,
        scoutProgressionHistory,
        getScoutAccessibleAlbums,
        getAlbumPhotos,
        getScoutAttendanceStats,
        getScoutSessionRecords,
        overrides,
        permissions,
        roles,
        rolePermissions,
        isDbConnected,
        isLoadingPermissions,
        isPermissionsLoaded,
        isMembersLoaded,
        updatePermissionOverride,
        setPermissionTogglesBatch,
        applyRolePresetAndScope,
        resetPermissionOverrides,
        refreshPermissions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
