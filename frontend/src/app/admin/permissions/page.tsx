'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '../../../lib/LanguageContext';
import { useAuth } from '../../../lib/AuthContext';
import {
  INITIAL_ROLES,
  INITIAL_PERMISSIONS,
  INITIAL_ROLE_PERMISSIONS,
  INITIAL_UNITS,
  ROLE_PRESETS_METADATA,
} from '../../../lib/data';
import {
  checkPermission,
  getOverrideState,
  PermissionOverrideState,
  isSameUser,
  isRootAdminUser,
  getUserScope,
  resolveScopeUnitIds,
  getRoleRank,
  validateDelegationAction,
} from '../../../lib/permissions';
import { ScopeType, RolePattern, UserScope } from '../../../lib/types';
import {
  ShieldCheck,
  ShieldAlert,
  Users,
  CheckCircle2,
  XCircle,
  CalendarCheck,
  Package,
  Camera,
  HeartPulse,
  RotateCcw,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Lock,
  Check,
  AlertCircle,
  Sliders,
  UserPlus,
  X,
  Plus,
  RefreshCw,
  Trash2,
  Scissors,
  Eye,
  UserCog,
  Globe,
  Layers,
  Calendar,
} from 'lucide-react';

const AGE_STAGES = [
  { key: 'cubs', boysLabelAr: 'أشبال (Cubs)', girlsLabelAr: 'زهرات (Brownies)', en: 'Cubs / Brownies (Grade 5–6)', boysStage: 'cubs', girlsStage: 'brownies' },
  { key: 'scouts', boysLabelAr: 'كشافة (Scouts)', girlsLabelAr: 'مرشدات (Guides)', en: 'Scouts / Guides (Prep 1–3)', boysStage: 'scouts', girlsStage: 'guides' },
  { key: 'advanced', boysLabelAr: 'متقدم (Motakadem)', girlsLabelAr: 'رائدات (Ra2edat)', en: 'Motakadem / Ra2edat (Sec 1–3)', boysStage: 'advanced_scouts', girlsStage: 'senior_guides' },
];

export default function PermissionsMatrixPage() {
  const { language } = useLanguage();
  const {
    currentUser,
    currentRole,
    currentUserScope,
    isSuperAdmin,
    can,
    logAction,
    userRoles,
    userScopes,
    mediaEvents,
    allUsers,
    addLeader,
    deleteLeader,
    overrides,
    permissions,
    roles,
    rolePermissions,
    updatePermissionOverride,
    setPermissionTogglesBatch,
    applyRolePresetAndScope,
    resetPermissionOverrides,
    refreshPermissions,
    isLoadingPermissions,
  } = useAuth();

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Scope & Preset Form State
  const [roleInput, setRoleInput] = useState<number>(5);
  const [scopeTypeInput, setScopeTypeInput] = useState<ScopeType>('teams');
  const [sectorInput, setSectorInput] = useState<'boys' | 'girls'>('boys');
  const [includeGawalaInput, setIncludeGawalaInput] = useState<boolean>(false);
  const [ageGenderInput, setAgeGenderInput] = useState<'male' | 'female'>('male');
  const [ageStageKeyInput, setAgeStageKeyInput] = useState<string>('scouts');
  const [unitIdsInput, setUnitIdsInput] = useState<number[]>([]);
  const [eventIdsInput, setEventIdsInput] = useState<string[]>([]);
  const [rolePatternInput, setRolePatternInput] = useState<RolePattern>(null);
  const [isSavingScope, setIsSavingScope] = useState<boolean>(false);

  // Add Leader Modal
  const [isAddLeaderModalOpen, setIsAddLeaderModalOpen] = useState(false);
  const [newLeaderName, setNewLeaderName] = useState('');
  const [newLeaderEmail, setNewLeaderEmail] = useState('');
  const [newLeaderPhone, setNewLeaderPhone] = useState('');
  const [newLeaderRoleId, setNewLeaderRoleId] = useState<number>(5);
  const [newLeaderUnitIds, setNewLeaderUnitIds] = useState<number[]>([]);

  // Delete Leader Modal
  const [isDeleteLeaderModalOpen, setIsDeleteLeaderModalOpen] = useState(false);
  const [isDeletingLeader, setIsDeletingLeader] = useState(false);

  // Advanced Technical Drawer
  const [showAdvancedMatrix, setShowAdvancedMatrix] = useState(false);
  const [testingPermKey, setTestingPermKey] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ permKey: string; isGranted: boolean } | null>(null);

  const effectiveRoles = roles.length > 0 ? roles : INITIAL_ROLES;
  const effectivePermissions = permissions.length > 0 ? permissions : INITIAL_PERMISSIONS;
  const effectiveRolePermissions = rolePermissions.length > 0 ? rolePermissions : INITIAL_ROLE_PERMISSIONS;

  const actorCtx = useMemo(
    () => ({
      userId: currentUser?.id || '',
      userEmail: currentUser?.email || null,
      roles: effectiveRoles,
      userRoles,
      userScopes,
      units: INITIAL_UNITS,
      permissions: effectivePermissions,
      rolePermissions: effectiveRolePermissions,
      overrides,
    }),
    [currentUser?.id, currentUser?.email, effectiveRoles, userRoles, userScopes, effectivePermissions, effectiveRolePermissions, overrides]
  );

  const actorRank = useMemo(() => {
    if (isRootAdminUser(currentUser?.id, currentUser?.email)) return 100;
    return getRoleRank(currentRole?.name);
  }, [currentUser?.id, currentUser?.email, currentRole?.name]);

  const actorEffectiveUnits = useMemo(() => {
    if (!currentUserScope) return [];
    return resolveScopeUnitIds(currentUserScope, INITIAL_UNITS);
  }, [currentUserScope]);

  // Filter manageable leaders for delegating leaders
  const manageableUsers = useMemo(() => {
    if (isSuperAdmin || currentRole?.name === 'general_leader') {
      return allUsers;
    }
    return allUsers.filter((u) => {
      if (isSameUser(u.id, currentUser?.id)) return false;
      const check = validateDelegationAction({
        actorCtx,
        targetUserId: u.id,
        targetEmail: u.email,
        action: 'override',
      });
      return check.allowed;
    });
  }, [allUsers, isSuperAdmin, currentRole?.name, currentUser?.id, actorCtx]);

  const selectedUser = useMemo(() => {
    const pool = manageableUsers.length > 0 ? manageableUsers : allUsers;
    return (
      pool.find((u) => isSameUser(u.id, selectedUserId) || u.email === selectedUserId) ||
      pool[0] ||
      ({ id: '', full_name: '', email: '', is_active: true } as any)
    );
  }, [selectedUserId, manageableUsers, allUsers]);

  const selectedUserRoleAssignment = useMemo(() => {
    return userRoles.find((ur) => isSameUser(ur.user_id, selectedUser.id)) || null;
  }, [selectedUser.id, userRoles]);

  const selectedRole = useMemo(() => {
    if (!selectedUserRoleAssignment) return null;
    return effectiveRoles.find((r) => Number(r.id) === Number(selectedUserRoleAssignment.role_id)) || null;
  }, [selectedUserRoleAssignment, effectiveRoles]);

  const selectedUserScope = useMemo<UserScope>(() => {
    return getUserScope(actorCtx, selectedUser.id);
  }, [actorCtx, selectedUser.id]);

  // Sync form state whenever selectedUser or their scope/role changes
  useEffect(() => {
    if (!selectedUser.id) return;
    setRoleInput(selectedUserRoleAssignment?.role_id ?? 5);
    setScopeTypeInput(selectedUserScope.scope_type || 'teams');
    setSectorInput(selectedUserScope.sector === 'girls' ? 'girls' : 'boys');
    setIncludeGawalaInput(Boolean(selectedUserScope.include_gawala));
    setAgeGenderInput(selectedUserScope.age_gender === 'female' ? 'female' : 'male');
    const sg = selectedUserScope.stage_group || 'scouts';
    if (sg === 'cubs' || sg === 'brownies') setAgeStageKeyInput('cubs');
    else if (sg === 'advanced_scouts' || sg === 'senior_guides') setAgeStageKeyInput('advanced');
    else setAgeStageKeyInput('scouts');
    setUnitIdsInput(selectedUserScope.unit_ids || []);
    setEventIdsInput(selectedUserScope.event_ids || []);
    setRolePatternInput(selectedUserScope.role_pattern ?? null);
  }, [selectedUser.id, selectedUserRoleAssignment?.role_id, selectedUserScope]);

  const selectedPermContext = useMemo(
    () => ({
      userId: selectedUser.id,
      userEmail: selectedUser.email,
      roles: effectiveRoles,
      userRoles,
      userScopes,
      units: INITIAL_UNITS,
      permissions: effectivePermissions,
      rolePermissions: effectiveRolePermissions,
      overrides,
    }),
    [selectedUser.id, selectedUser.email, effectiveRoles, userRoles, userScopes, effectivePermissions, effectiveRolePermissions, overrides]
  );

  const selectedEffectiveUnitIds = useMemo(
    () => resolveScopeUnitIds(selectedUserScope, INITIAL_UNITS),
    [selectedUserScope]
  );

  const isSelectedUserRootAdmin = isRootAdminUser(selectedUser.id, selectedUser.email);
  const isSelectedUserSystemAdmin =
    isSelectedUserRootAdmin || selectedRole?.name === 'system_admin' || selectedRole?.name === 'admin';
  const isTargetSecretary = selectedRole?.name === 'secretary';

  // Allowed role options for dropdown
  const assignableRoles = useMemo(() => {
    const isRoot = isRootAdminUser(currentUser?.id, currentUser?.email);
    return ROLE_PRESETS_METADATA.filter((meta) => {
      if (isRoot || currentRole?.name === 'system_admin') return true;
      return meta.rank < actorRank && meta.name !== 'system_admin';
    });
  }, [currentUser?.id, currentUser?.email, currentRole?.name, actorRank]);

  const showSuccess = (msg: string) => {
    setErrorBanner(null);
    setSuccessBanner(msg);
    setTimeout(() => setSuccessBanner(null), 4000);
  };

  const showError = (msg: string) => {
    setSuccessBanner(null);
    setErrorBanner(msg);
    setTimeout(() => setErrorBanner(null), 5000);
  };

  // Build scope payload from current form state
  const buildCurrentScopePayload = (
    overrideScopeType?: ScopeType,
    overridePattern?: RolePattern,
    overrideUnitIds?: number[]
  ): Partial<UserScope> => {
    const st = overrideScopeType ?? scopeTypeInput;
    const stageObj = AGE_STAGES.find((s) => s.key === ageStageKeyInput) || AGE_STAGES[1];
    const resolvedStageGroup =
      ageGenderInput === 'male' ? stageObj.boysStage : stageObj.girlsStage;

    return {
      scope_type: st,
      sector: st === 'sector' ? sectorInput : null,
      include_gawala: st === 'sector' ? includeGawalaInput : false,
      stage_group: st === 'age_group' ? resolvedStageGroup : null,
      age_gender: st === 'age_group' ? ageGenderInput : null,
      unit_ids: overrideUnitIds ?? (st === 'teams' || st === 'events' ? unitIdsInput : []),
      event_ids: eventIdsInput,
      role_pattern: overridePattern !== undefined ? overridePattern : rolePatternInput,
    };
  };

  // Selecting a role preset auto-populates scope defaults & applies preset
  const handleRolePresetChange = async (newRoleId: number) => {
    setRoleInput(newRoleId);
    const meta = ROLE_PRESETS_METADATA.find((m) => m.id === newRoleId);
    if (!meta) return;

    let nextScopeType: ScopeType = meta.defaultScopeType;
    if (!isSuperAdmin && currentUserScope?.scope_type !== 'global' && nextScopeType === 'global') {
      nextScopeType = 'teams';
    }
    setScopeTypeInput(nextScopeType);

    const nextPattern: RolePattern = meta.hasPatterns ? (meta.defaultPattern || 'A') : null;
    setRolePatternInput(nextPattern);

    let nextUnitIds = unitIdsInput;
    if (nextPattern === 'C') {
      nextUnitIds = [];
      setUnitIdsInput([]);
    }

    setIsSavingScope(true);
    try {
      const res = await applyRolePresetAndScope({
        userId: selectedUser.id,
        roleId: newRoleId,
        scope: buildCurrentScopePayload(nextScopeType, nextPattern, nextUnitIds),
        resetOverrides: true,
      });
      if (!res.success) {
        showError(res.error || 'Failed to apply role preset');
      } else {
        showSuccess(
          language === 'ar'
            ? `تم تطبيق دور (${meta.label_ar}) بنجاح`
            : `Applied ${meta.label_en} preset`
        );
      }
    } finally {
      setIsSavingScope(false);
    }
  };

  const handlePatternChange = async (pattern: 'A' | 'B' | 'C') => {
    setRolePatternInput(pattern);
    let nextUnits = unitIdsInput;
    let nextScopeType = scopeTypeInput;
    if (pattern === 'C') {
      nextUnits = [];
      setUnitIdsInput([]);
      nextScopeType = 'teams';
      setScopeTypeInput('teams');
    } else if (nextUnits.length === 0 && actorEffectiveUnits.length > 0 && scopeTypeInput === 'teams') {
      nextUnits = [actorEffectiveUnits[0]];
      setUnitIdsInput(nextUnits);
    }
    setIsSavingScope(true);
    try {
      const res = await applyRolePresetAndScope({
        userId: selectedUser.id,
        roleId: roleInput,
        scope: buildCurrentScopePayload(nextScopeType, pattern, nextUnits),
        resetOverrides: true,
      });
      if (!res.success) showError(res.error || 'Failed to apply pattern');
      else showSuccess(language === 'ar' ? `تم تطبيق النمط (${pattern})` : `Applied Pattern ${pattern}`);
    } finally {
      setIsSavingScope(false);
    }
  };

  const handleSaveScopeAndRole = async () => {
    setIsSavingScope(true);
    try {
      const res = await applyRolePresetAndScope({
        userId: selectedUser.id,
        roleId: roleInput,
        scope: buildCurrentScopePayload(),
        resetOverrides: false,
      });
      if (!res.success) {
        showError(res.error || 'Forbidden: Could not save scope');
      } else {
        showSuccess(
          language === 'ar'
            ? `تم حفظ النطاق والفرق لـ (${selectedUser.full_name})`
            : `Saved scope & assignments for ${selectedUser.full_name}`
        );
      }
    } finally {
      setIsSavingScope(false);
    }
  };

  // Helper to apply atomic grants + revokes for any of the 8 toggles
  const applyToggleBatch = async (
    grants: number[],
    revokes: number[],
    labelEn: string,
    labelAr: string
  ) => {
    const res = await setPermissionTogglesBatch(selectedUser.id, grants, revokes, [null]);
    if (!res.success) {
      showError(res.error || 'Forbidden: Permission change blocked');
      return;
    }
    logAction({
      action_type: 'permission_overridden',
      title_ar: `تعديل صلاحية: ${labelAr}`,
      title_en: `Updated: ${labelEn}`,
      description_ar: `تم تحديث (${labelAr}) للقائد ${selectedUser.full_name}`,
      description_en: `Updated ${labelEn} for ${selectedUser.full_name}`,
      unit_id: selectedEffectiveUnitIds[0] || null,
    });
    showSuccess(language === 'ar' ? `تم تحديث: ${labelAr}` : `Updated: ${labelEn}`);
  };

  const canActorTogglePerm = (permKey: string): boolean => {
    if (isSuperAdmin) return true;
    return checkPermission(actorCtx, permKey);
  };

  // Compute current states of the 8 simplified toggles
  const t1RosterView = checkPermission(selectedPermContext, 'members.view');
  const t2MemberEdit = checkPermission(selectedPermContext, 'members.create_edit');
  const tMemberCreate = checkPermission(selectedPermContext, 'members.create');
  const t3DeleteRecords = checkPermission(selectedPermContext, 'members.delete');
  const t4Confidential = checkPermission(selectedPermContext, 'members.view_confidential');
  const t5Attendance = checkPermission(selectedPermContext, 'attendance.take');

  const invApprove = checkPermission(selectedPermContext, 'inventory.approve');
  const invManage = checkPermission(selectedPermContext, 'inventory.manage');
  const invBook = checkPermission(selectedPermContext, 'inventory.book');
  const t6InventoryMode: 'none' | 'request' | 'approve_manage' =
    invApprove || invManage ? 'approve_manage' : invBook ? 'request' : 'none';

  const handiApprove = checkPermission(selectedPermContext, 'handicrafts.approve');
  const handiManage = checkPermission(selectedPermContext, 'handicrafts.manage');
  const handiBook = checkPermission(selectedPermContext, 'handicrafts.book');
  const t7HandicraftsMode: 'none' | 'request' | 'approve_manage' =
    handiApprove || handiManage ? 'approve_manage' : handiBook ? 'request' : 'none';

  const hasMedia = checkPermission(selectedPermContext, 'media.upload') || checkPermission(selectedPermContext, 'media.view_all');
  const hasManagePermissions = checkPermission(selectedPermContext, 'users.manage_roles');

  // 10 capability toggle cards (used for rendering & count validation)
  const QUICK_TOGGLE_IDS = [
    'team_roster_view',
    'member_edit_promote',
    'member_create',
    'delete_records',
    'confidential_medical',
    'attendance_reports',
    'inventory_access',
    'handicrafts_access',
    'media_access',
    'manage_permissions',
  ] as const;

  const handleCreateLeader = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLeaderName.trim() || !newLeaderEmail.trim()) return;
    const defaultUnits =
      newLeaderUnitIds.length > 0
        ? newLeaderUnitIds
        : actorEffectiveUnits.length > 0 && !isSuperAdmin
        ? [actorEffectiveUnits[0]]
        : [];
    const created = addLeader({
      full_name: newLeaderName.trim(),
      email: newLeaderEmail.trim(),
      phone: newLeaderPhone.trim(),
      role_id: newLeaderRoleId,
      unit_ids: defaultUnits,
    });
    setSelectedUserId(created.id);
    setIsAddLeaderModalOpen(false);
    setNewLeaderName('');
    setNewLeaderEmail('');
    setNewLeaderPhone('');
    setNewLeaderUnitIds([]);
    showSuccess(
      language === 'ar'
        ? `تم إضافة القائد (${created.full_name})`
        : `Leader (${created.full_name}) added`
    );
  };

  const handleConfirmDeleteCurrentLeader = async () => {
    if (!selectedUser || isSelectedUserRootAdmin) return;
    setIsDeletingLeader(true);
    try {
      const ok = await deleteLeader(selectedUser.id);
      if (ok) {
        setIsDeleteLeaderModalOpen(false);
        const nextUser = manageableUsers.find((u) => u.id !== selectedUser.id) || allUsers[0];
        if (nextUser) setSelectedUserId(nextUser.id);
        showSuccess(
          language === 'ar'
            ? `تم حذف حساب (${selectedUser.full_name})`
            : `Deleted leader (${selectedUser.full_name})`
        );
      } else {
        showError(language === 'ar' ? 'غير مسموح بحذف هذا القائد' : 'Forbidden: Cannot delete this leader');
      }
    } finally {
      setIsDeletingLeader(false);
    }
  };

  const handleResetAllToRoleDefault = async () => {
    const ok = await resetPermissionOverrides(selectedUser.id);
    if (ok) {
      showSuccess(
        language === 'ar'
          ? 'تمت استعادة الإعدادات الافتراضية للدور'
          : 'Reset all toggles to role preset defaults'
      );
    } else {
      showError('Forbidden: Could not reset overrides');
    }
  };

  const handleSetGranularOverride = async (permissionId: number, state: PermissionOverrideState) => {
    if (state === 'inherited') {
      const ok = await resetPermissionOverrides(selectedUser.id, [permissionId], [null]);
      if (!ok) showError('Forbidden: Cannot reset this permission');
    } else {
      const ok = await updatePermissionOverride(selectedUser.id, [permissionId], [null], state === 'granted');
      if (!ok) showError('Forbidden: Cannot modify this permission (anti-escalation)');
    }
  };

  const handleTestDatabasePermission = async (permKey: string) => {
    setTestingPermKey(permKey);
    try {
      const res = await fetch('/api/permissions/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: selectedUser.id,
          permissionKey: permKey,
          unitId: selectedEffectiveUnitIds[0] ?? null,
          eventId: selectedUserScope.event_ids?.[0] ?? null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTestResult({ permKey, isGranted: Boolean(data.is_granted) });
        setTimeout(() => setTestResult(null), 5000);
      }
    } finally {
      setTestingPermKey(null);
    }
  };

  if (isLoadingPermissions) {
    return (
      <div className="max-w-md mx-auto py-24 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 mx-auto flex items-center justify-center border border-neutral-200 dark:border-neutral-700">
          <RefreshCw className="w-5 h-5 animate-spin text-emerald-600 dark:text-emerald-400" />
        </div>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 font-medium">
          {language === 'ar' ? 'جاري التحقق من الصلاحيات...' : 'Verifying leader permissions...'}
        </p>
      </div>
    );
  }

  if (!isSuperAdmin && !can('users.manage_roles')) {
    return (
      <div className="max-w-xl mx-auto py-12 px-4 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 mx-auto flex items-center justify-center border border-rose-200 dark:border-rose-800/60">
          <ShieldAlert className="w-7 h-7" strokeWidth={1.5} />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
          {language === 'ar' ? 'صلاحية غير متاحة' : 'Restricted Access: Leader Permissions'}
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {language === 'ar'
            ? 'تعديل الصلاحيات متاح فقط للقادة الذين لديهم صلاحية إدارة القادة ضمن نطاقهم.'
            : 'Permission management requires users.manage_roles within your assigned scope.'}
        </p>
        <Link
          href="/"
          className="inline-flex px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-semibold text-xs"
        >
          {language === 'ar' ? 'العودة للرئيسية' : 'Dashboard'}
        </Link>
      </div>
    );
  }

  if (!mounted) {
    return (
      <div className="space-y-6 animate-pulse p-4 sm:p-6 max-w-7xl mx-auto">
        <div className="h-20 bg-zinc-100 dark:bg-zinc-800/60 rounded-xl" />
        <div className="h-44 bg-zinc-100 dark:bg-zinc-800/60 rounded-xl" />
      </div>
    );
  }

  const userOverridesCount = overrides.filter((ov) => isSameUser(ov.user_id, selectedUser.id)).length;
  const selectableUnits = isSuperAdmin || currentUserScope?.scope_type === 'global'
    ? INITIAL_UNITS
    : INITIAL_UNITS.filter((u) => actorEffectiveUnits.includes(u.id));

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header & Leader Selector */}
      <div className="bg-white dark:bg-[#121214] p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/70 border border-purple-200 dark:border-purple-800 flex items-center justify-center text-purple-600 dark:text-purple-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-zinc-900 dark:text-zinc-50">
              {language === 'ar' ? 'إدارة الصلاحيات والنطاقات' : 'Permissions & Scope Control'}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {language === 'ar'
                ? 'أدوار مرنة غير خطية • نطاقات متعددة الأبعاد • ٨ مفاتيح تحكم مبسطة'
                : 'Non-linear role presets • Multi-dimensional scoping • 8 simplified capability toggles'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto bg-zinc-50 dark:bg-zinc-900 p-2 rounded-xl border border-zinc-200 dark:border-zinc-800">
          <select
            value={selectedUser.id}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="w-full sm:w-auto max-w-full min-w-0 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-bold text-zinc-900 dark:text-zinc-100 cursor-pointer"
          >
            {(manageableUsers.length > 0 ? manageableUsers : allUsers).map((u) => {
              const uRole = userRoles.find((ur) => isSameUser(ur.user_id, u.id));
              const meta = ROLE_PRESETS_METADATA.find((m) => m.id === uRole?.role_id);
              return (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({meta ? (language === 'ar' ? meta.label_ar : meta.label_en) : 'Leader'})
                </option>
              );
            })}
          </select>

          {actorRank >= 60 && (
            <button
              type="button"
              onClick={() => setIsAddLeaderModalOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{language === 'ar' ? 'إضافة قائد' : 'Add Leader'}</span>
            </button>
          )}

          {!isSelectedUserRootAdmin && actorRank > getRoleRank(selectedRole?.name) && (
            <button
              type="button"
              onClick={() => setIsDeleteLeaderModalOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400 border border-red-200 dark:border-red-800/60 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{language === 'ar' ? 'حذف' : 'Delete'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => refreshPermissions()}
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
            title={language === 'ar' ? 'تحديث' : 'Refresh'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Alerts */}
      {errorBanner && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 font-semibold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}
      {successBanner && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      {/* Selected Leader Summary + Scope & Assignment Header */}
      <div className="bg-white dark:bg-[#121214] p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-purple-600 text-white font-black text-sm flex items-center justify-center shrink-0">
              {selectedUser.full_name?.split(' ').map((n: string) => n[0]).slice(0, 2).join('') || 'L'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base font-bold text-zinc-900 dark:text-zinc-50">{selectedUser.full_name}</span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                  {selectedRole?.name || 'group_leader'}
                </span>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {selectedUserScope.scope_type}
                  {selectedUserScope.role_pattern ? ` • Pattern ${selectedUserScope.role_pattern}` : ''}
                </span>
              </div>
              <p className="text-xs text-zinc-500 mt-0.5">{selectedUser.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {userOverridesCount > 0 && !isSelectedUserRootAdmin && (
              <button
                type="button"
                onClick={handleResetAllToRoleDefault}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{language === 'ar' ? `استعادة الافتراضي (${userOverridesCount})` : `Reset Overrides (${userOverridesCount})`}</span>
              </button>
            )}
          </div>
        </div>

        {/* Role Preset Dropdown + Pattern Selector */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
              {language === 'ar' ? '١. الدور القيادي (Preset — قابل للتعديل الحر)' : '1. Role Preset (Starting Defaults — Freely Editable)'}
            </label>
            <select
              disabled={isSelectedUserRootAdmin || isSavingScope}
              value={roleInput}
              onChange={(e) => handleRolePresetChange(Number(e.target.value))}
              className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100 disabled:opacity-60"
            >
              {assignableRoles.map((m) => (
                <option key={m.id} value={m.id}>
                  {language === 'ar' ? `${m.label_ar} (${m.name})` : `${m.label_en} (${m.name})`}
                </option>
              ))}
            </select>
          </div>

          {/* Pattern Selector for Inventory / Handicrafts Leaders */}
          {(roleInput === 3 || roleInput === 9) && (
            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                {language === 'ar' ? 'نمط الصلاحيات (Pattern A / B / C)' : 'Operational Pattern (A / B / C)'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['A', 'B', 'C'] as const).map((pat) => {
                  const active = (rolePatternInput || 'A') === pat;
                  const desc =
                    pat === 'A'
                      ? language === 'ar' ? 'A: طلب فقط' : 'A: Team Requester'
                      : pat === 'B'
                      ? language === 'ar' ? 'B: طلب + اعتماد' : 'B: Team + Approver'
                      : language === 'ar' ? 'C: مخزن + اعتماد' : 'C: Warehouse Only';
                  return (
                    <button
                      key={pat}
                      type="button"
                      disabled={isSavingScope}
                      onClick={() => handlePatternChange(pat)}
                      className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {desc}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Scope Mode Selector */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              {language === 'ar' ? '٢. نوع النطاق الجغرافي والتنظيمي (Scope Mode)' : '2. Scope Mode & Assignments'}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'global', ar: 'عام (Global)', en: 'Global', icon: Globe },
                  { id: 'sector', ar: 'قطاع (Sector)', en: 'Sector', icon: Layers },
                  { id: 'age_group', ar: 'مرحلة (Age Group)', en: 'Age Group', icon: Users },
                  { id: 'teams', ar: 'فرق وفعاليات مخصصة', en: 'Custom Teams & Events', icon: Calendar },
                ] as const
              ).map((mode) => {
                const Icon = mode.icon;
                const disabled =
                  isSelectedUserRootAdmin ||
                  (!isSuperAdmin && currentUserScope?.scope_type !== 'global' && mode.id === 'global') ||
                  (currentRole?.name === 'secretary' && mode.id !== 'teams');
                const active = scopeTypeInput === mode.id || (mode.id === 'teams' && scopeTypeInput === 'events');
                return (
                  <button
                    key={mode.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setScopeTypeInput(mode.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-purple-600 text-white border-purple-600'
                        : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{language === 'ar' ? mode.ar : mode.en}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scope Mode Details */}
          {scopeTypeInput === 'global' && (
            <div className="p-3 rounded-xl bg-purple-50/70 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/60 text-xs text-purple-800 dark:text-purple-200">
              {language === 'ar'
                ? 'النطاق العام يمنح الوصول على مستوى الـ ١٢ فرقة وكافة الفعاليات.'
                : 'Global scope applies across all 12 scout units and all events.'}
            </div>
          )}

          {scopeTypeInput === 'sector' && (
            <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSectorInput('boys')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    sectorInput === 'boys'
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  {language === 'ar' ? 'قطاع البنين (Boys)' : 'Boys Sector'}
                </button>
                <button
                  type="button"
                  onClick={() => setSectorInput('girls')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    sectorInput === 'girls'
                      ? 'bg-pink-600 text-white border-pink-600'
                      : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  {language === 'ar' ? 'قطاع البنات (Girls)' : 'Girls Sector'}
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeGawalaInput}
                  onChange={(e) => setIncludeGawalaInput(e.target.checked)}
                  className="rounded border-zinc-300 text-purple-600 focus:ring-purple-500"
                />
                <span>{language === 'ar' ? 'شامل فرقة الجوالة (Include Gawala)' : 'Include Gawala (Rovers)'}</span>
              </label>
            </div>
          )}

          {scopeTypeInput === 'age_group' && (
            <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                  {language === 'ar' ? 'النوع (بنين أو بنات فقط):' : 'Gender (Male OR Female strictly):'}
                </span>
                <button
                  type="button"
                  onClick={() => setAgeGenderInput('male')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    ageGenderInput === 'male'
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  {language === 'ar' ? 'بنين (Male)' : 'Male'}
                </button>
                <button
                  type="button"
                  onClick={() => setAgeGenderInput('female')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    ageGenderInput === 'female'
                      ? 'bg-pink-600 text-white border-pink-600'
                      : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  {language === 'ar' ? 'بنات (Female)' : 'Female'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {AGE_STAGES.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setAgeStageKeyInput(st.key)}
                    className={`p-2.5 rounded-lg text-xs font-bold border text-start cursor-pointer ${
                      ageStageKeyInput === st.key
                        ? 'bg-purple-600 text-white border-purple-600'
                        : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {language === 'ar'
                      ? ageGenderInput === 'male'
                        ? st.boysLabelAr
                        : st.girlsLabelAr
                      : st.en}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(scopeTypeInput === 'teams' || scopeTypeInput === 'events') && (
            <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    {language === 'ar' ? 'الفرق المخصصة (اضغط لإضافة أو إزالة أي فرقة):' : 'Assigned Teams (Add/remove any combination):'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setUnitIdsInput([])}
                    className="text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 underline cursor-pointer"
                  >
                    {language === 'ar' ? 'مسح الكل (بدون فرق)' : 'Clear (0 Teams)'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectableUnits.map((u) => {
                    const active = unitIdsInput.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          setUnitIdsInput((prev) =>
                            prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? 'bg-purple-600 text-white border-purple-600'
                            : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        {active && <Check className="w-3 h-3 stroke-[3]" />}
                        <span>{language === 'ar' ? u.name_ar : u.name_en}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    {language === 'ar' ? 'الفعاليات المخصصة للإعلام (Event Scopes):' : 'Assigned Events (for Event / Hybrid Media):'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEventIdsInput([])}
                    className="text-[11px] text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 underline cursor-pointer"
                  >
                    {language === 'ar' ? 'مسح الفعاليات' : 'Clear Events'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {mediaEvents.map((ev) => {
                    const active = eventIdsInput.some(
                      (id) => id.toLowerCase() === ev.id.toLowerCase() || id.toLowerCase() === ev.name.toLowerCase()
                    );
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() =>
                          setEventIdsInput((prev) =>
                            active
                              ? prev.filter((id) => id.toLowerCase() !== ev.id.toLowerCase() && id.toLowerCase() !== ev.name.toLowerCase())
                              : [...prev, ev.id]
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? 'bg-cyan-600 text-white border-cyan-600'
                            : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        {active && <Check className="w-3 h-3 stroke-[3]" />}
                        <span>{ev.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {!isSelectedUserRootAdmin && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={isSavingScope}
                onClick={handleSaveScopeAndRole}
                className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{language === 'ar' ? 'حفظ النطاق والفرق' : 'Save Scope & Assignments'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Section 2: 10 Simplified Quick-Toggle Capability Modules */}
      <div className="bg-white dark:bg-[#121214] p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>{language === 'ar' ? 'الصلاحيات المبسطة (١٠ مفاتيح تحكم)' : 'Quick-Toggle Capabilities (10 Controls)'}</span>
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              {language === 'ar'
                ? 'أي تعديل يتحفظ فوراً ويدعم التعديل المستقل عن الدور الأساسي.'
                : 'Every toggle is freely editable and persists immediately to the database.'}
            </p>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
            {QUICK_TOGGLE_IDS.length} / 10
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5" data-testid="quick-toggles-grid">
          {/* 1. Team Roster View (members.view) */}
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between gap-3" data-toggle-id="1">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                <Eye className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {language === 'ar' ? '١. عرض كشف الفريق (Team Roster View)' : '1. Team Roster View'}
                  </h3>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                    {t1RosterView
                      ? language === 'ar' ? 'مع رؤية الفريق' : 'With Team View'
                      : language === 'ar' ? 'بدون كشف (Only Mode)' : 'Only Mode'}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  {language === 'ar'
                    ? 'الاطلاع على كشوف أعضاء الفرق المخصصة وأرقام التواصل.'
                    : 'View member roster and basic contact info for assigned team(s).'}
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                disabled={isSelectedUserSystemAdmin || !canActorTogglePerm('members.view')}
                onClick={() =>
                  applyToggleBatch(
                    t1RosterView ? [] : [1],
                    t1RosterView ? [1] : [],
                    'Team Roster View',
                    'عرض كشف الفريق'
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  t1RosterView
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {t1RosterView ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                <span>{t1RosterView ? (language === 'ar' ? 'مفتوحة' : 'Enabled') : (language === 'ar' ? 'مقفولة' : 'Disabled')}</span>
              </button>
            </div>
          </div>

          {/* 2. Member Edit & Promotions */}
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between gap-3" data-toggle-id="2">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {language === 'ar' ? '٢. إضافة وتعديل الأعضاء والتصعيد' : '2. Member Edit & Promotions'}
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  {language === 'ar'
                    ? 'إضافة وتعديل بيانات الكشافة وتنفيذ التصعيد السنوي (بدون حذف).'
                    : 'Add/edit member profiles and run stage promotions (no delete).'}
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                disabled={isSelectedUserSystemAdmin || !canActorTogglePerm('members.create_edit')}
                onClick={() =>
                  applyToggleBatch(
                    t2MemberEdit ? [] : [2, 4],
                    t2MemberEdit ? [2, 4] : [],
                    'Member Edit & Promotions',
                    'تعديل الأعضاء والتصعيد'
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  t2MemberEdit
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {t2MemberEdit ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                <span>{t2MemberEdit ? (language === 'ar' ? 'مفتوحة' : 'Enabled') : (language === 'ar' ? 'مقفولة' : 'Disabled')}</span>
              </button>
            </div>
          </div>

          {/* 2b. Add New Members (members.create) */}
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between gap-3" data-toggle-id="member_create">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
                <UserPlus className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {language === 'ar' ? 'إضافة أعضاء جدد (Add New Members)' : 'Add New Members'}
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  {language === 'ar'
                    ? 'تسجيل كشافة جدد في الكشوف (مخصصة لقائد السكرتارية والإدارة العليا افتراضياً).'
                    : 'Add new scout members to rosters (Secretary Leader & Admins by default).'}
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                disabled={isSelectedUserSystemAdmin || !canActorTogglePerm('members.create')}
                onClick={() =>
                  applyToggleBatch(
                    tMemberCreate ? [] : [28],
                    tMemberCreate ? [28] : [],
                    'Add New Members',
                    'إضافة أعضاء جدد'
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  tMemberCreate
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {tMemberCreate ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                <span>{tMemberCreate ? (language === 'ar' ? 'مفتوحة' : 'Enabled') : (language === 'ar' ? 'مقفولة' : 'Disabled')}</span>
              </button>
            </div>
          </div>

          {/* 3. Delete Records (members.delete) */}
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between gap-3" data-toggle-id="3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {language === 'ar' ? '٣. حذف السجلات والأعضاء' : '3. Delete Records'}
                  </h3>
                  {isTargetSecretary && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" />
                      <span>{language === 'ar' ? 'مقفل للسكرتير' : 'Locked for Secretary'}</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  {language === 'ar'
                    ? 'حذف الأعضاء نهائياً من كشوف الفرق.'
                    : 'Permanently delete members or records.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                disabled={isSelectedUserSystemAdmin || isTargetSecretary || !canActorTogglePerm('members.delete')}
                onClick={() =>
                  applyToggleBatch(
                    t3DeleteRecords ? [] : [25],
                    t3DeleteRecords ? [25] : [],
                    'Delete Records',
                    'حذف السجلات'
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  t3DeleteRecords
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {t3DeleteRecords ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                <span>{t3DeleteRecords ? (language === 'ar' ? 'مفتوحة' : 'Enabled') : (language === 'ar' ? 'مقفولة' : 'Disabled')}</span>
              </button>
            </div>
          </div>

          {/* 4. Confidential & Medical Data */}
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between gap-3" data-toggle-id="4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                <HeartPulse className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {language === 'ar' ? '٤. البيانات السرية والطبية' : '4. Confidential & Medical Data'}
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  {language === 'ar'
                    ? 'الاطلاع على أب الاعتراف والملاحظات الروحية والحالات الطبية.'
                    : 'View father of confession, spiritual notes, and medical alerts.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                disabled={isSelectedUserSystemAdmin || !canActorTogglePerm('members.view_confidential')}
                onClick={() =>
                  applyToggleBatch(
                    t4Confidential ? [] : [3],
                    t4Confidential ? [3] : [],
                    'Confidential & Medical Data',
                    'البيانات السرية والطبية'
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  t4Confidential
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {t4Confidential ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                <span>{t4Confidential ? (language === 'ar' ? 'مفتوحة' : 'Enabled') : (language === 'ar' ? 'مقفولة' : 'Disabled')}</span>
              </button>
            </div>
          </div>

          {/* 5. Attendance & Reports */}
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between gap-3" data-toggle-id="5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <CalendarCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {language === 'ar' ? '٥. الحضور والتقارير' : '5. Attendance & Reports'}
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  {language === 'ar'
                    ? 'تسجيل الحضور، تعديل الجلسات السابقة، التصدير، وتحليلات الحضور.'
                    : 'Take attendance, edit past sessions, export sheets, and view analytics.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                disabled={isSelectedUserSystemAdmin || !canActorTogglePerm('attendance.take')}
                onClick={() =>
                  applyToggleBatch(
                    t5Attendance ? [] : [5, 6, 7, 8],
                    t5Attendance ? [5, 6, 7, 8] : [],
                    'Attendance & Reports',
                    'الحضور والتقارير'
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  t5Attendance
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {t5Attendance ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                <span>{t5Attendance ? (language === 'ar' ? 'مفتوحة' : 'Enabled') : (language === 'ar' ? 'مقفولة' : 'Disabled')}</span>
              </button>
            </div>
          </div>

          {/* 6. Inventory Access (None / Request / Approve & Manage) */}
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between gap-3" data-toggle-id="6">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
                <Package className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {language === 'ar' ? '٦. صلاحيات العهدة (Inventory Access)' : '6. Inventory Access'}
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  {language === 'ar'
                    ? 'بدون وصول / تقديم طلبات عهدة / إدارة المخزن والموافقة على الطلبات.'
                    : 'None / Request gear for assigned teams / Approve & Manage warehouse.'}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              {[
                { key: 'none', ar: 'مقفولة', en: 'None', grants: [] as number[], revokes: [9, 10, 11, 12], reqPerm: 'inventory.view' },
                { key: 'request', ar: 'طلب عهدة', en: 'Request', grants: [9, 10], revokes: [11, 12], reqPerm: 'inventory.book' },
                { key: 'approve_manage', ar: 'إدارة واعتماد', en: 'Approve & Manage', grants: [9, 10, 11, 12], revokes: [], reqPerm: 'inventory.approve' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  disabled={isSelectedUserSystemAdmin || !canActorTogglePerm(opt.reqPerm)}
                  onClick={() => applyToggleBatch(opt.grants, opt.revokes, `Inventory: ${opt.en}`, `العهدة: ${opt.ar}`)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    t6InventoryMode === opt.key
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  {language === 'ar' ? opt.ar : opt.en}
                </button>
              ))}
            </div>
          </div>

          {/* 7. Handicrafts Access (None / Request / Approve & Manage) */}
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between gap-3" data-toggle-id="7">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 flex items-center justify-center text-pink-600 dark:text-pink-400 shrink-0">
                <Scissors className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {language === 'ar' ? '٧. صلاحيات الأشغال اليدوية (Handicrafts)' : '7. Handicrafts Access'}
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  {language === 'ar'
                    ? 'بدون وصول / طلب خامات / إدارة المخزن والموافقة على الطلبات.'
                    : 'None / Request craft supplies / Approve & Manage stock.'}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              {[
                { key: 'none', ar: 'مقفولة', en: 'None', grants: [] as number[], revokes: [21, 22, 23, 24], reqPerm: 'handicrafts.view' },
                { key: 'request', ar: 'طلب خامات', en: 'Request', grants: [21, 22], revokes: [23, 24], reqPerm: 'handicrafts.book' },
                { key: 'approve_manage', ar: 'إدارة واعتماد', en: 'Approve & Manage', grants: [21, 22, 23, 24], revokes: [], reqPerm: 'handicrafts.approve' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  disabled={isSelectedUserSystemAdmin || !canActorTogglePerm(opt.reqPerm)}
                  onClick={() => applyToggleBatch(opt.grants, opt.revokes, `Handicrafts: ${opt.en}`, `الأشغال اليدوية: ${opt.ar}`)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    t7HandicraftsMode === opt.key
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  {language === 'ar' ? opt.ar : opt.en}
                </button>
              ))}
            </div>
          </div>

          {/* 8. Media Access */}
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between gap-3" data-toggle-id="8">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 flex items-center justify-center text-cyan-600 dark:text-cyan-400 shrink-0">
                <Camera className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {language === 'ar' ? '٨. صلاحيات الإعلام (Media Access)' : '8. Media Access'}
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  {language === 'ar'
                    ? 'رفع ومشاهدة الوسائط والملفات ضمن الفرق أو الفعاليات المخصصة.'
                    : 'Upload and view media within assigned teams or events.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                disabled={isSelectedUserSystemAdmin || !canActorTogglePerm('media.upload')}
                onClick={() =>
                  applyToggleBatch(
                    hasMedia ? [] : [13, 14],
                    hasMedia ? [13, 14] : [],
                    'Media Access',
                    'صلاحيات الإعلام'
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  hasMedia
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {hasMedia ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                <span>{hasMedia ? (language === 'ar' ? 'مفتوحة' : 'Enabled') : (language === 'ar' ? 'مقفولة' : 'Disabled')}</span>
              </button>
            </div>
          </div>

          {/* 9. Manage Permissions (users.manage_roles) */}
          <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col justify-between gap-3" data-toggle-id="9">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 flex items-center justify-center text-violet-600 dark:text-violet-400 shrink-0">
                <UserCog className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {language === 'ar' ? '٩. إدارة الصلاحيات (Manage Permissions)' : '9. Manage Permissions'}
                </h3>
                <p className="text-xs text-zinc-500 mt-1">
                  {language === 'ar'
                    ? 'تعديل الأدوار والفرق وصلاحيات القادة التابعين ضمن نطاقه.'
                    : 'Assign roles, team scopes, and permissions for subordinate leaders within scope.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                disabled={isSelectedUserSystemAdmin || !canActorTogglePerm('users.manage_roles')}
                onClick={() =>
                  applyToggleBatch(
                    hasManagePermissions ? [] : [15],
                    hasManagePermissions ? [15] : [],
                    'Manage Permissions',
                    'إدارة الصلاحيات'
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  hasManagePermissions
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {hasManagePermissions ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                <span>{hasManagePermissions ? (language === 'ar' ? 'مفتوحة' : 'Enabled') : (language === 'ar' ? 'مقفولة' : 'Disabled')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Advanced Keys Drawer */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-white dark:bg-[#121214]">
        <button
          type="button"
          onClick={() => setShowAdvancedMatrix(!showAdvancedMatrix)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-bold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4" />
            <span>
              {language === 'ar'
                ? 'عرض المفاتيح المتقدمة (1–28)'
                : 'Advanced Keys Drawer (Individual Keys 1–28)'}
            </span>
          </div>
          {showAdvancedMatrix ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAdvancedMatrix && (
          <div className="p-5 border-t border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
            {effectivePermissions.map((perm) => {
              const overrideState = getOverrideState(selectedPermContext, Number(perm.id), null);
              const isEffectiveAllowed = checkPermission(selectedPermContext, perm.key);
              const canEditKey =
                !isSelectedUserSystemAdmin &&
                canActorTogglePerm(perm.key) &&
                !(isTargetSecretary && perm.key === 'members.delete') &&
                !(perm.key === 'admin.system_logs' && !isSuperAdmin);

              return (
                <div key={perm.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                        #{perm.id} {perm.key}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          isEffectiveAllowed
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {isEffectiveAllowed ? 'TRUE' : 'FALSE'}
                      </span>
                      {testResult?.permKey === perm.key && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
                          SQL: {testResult.isGranted ? '1' : '0'}
                        </span>
                      )}
                    </div>
                    <p className="text-zinc-500 mt-0.5">
                      {language === 'ar' ? perm.description_ar : perm.description_en}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTestDatabasePermission(perm.key)}
                      disabled={testingPermKey === perm.key}
                      className="px-2 py-1 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-[11px] font-semibold cursor-pointer"
                    >
                      {testingPermKey === perm.key ? '...' : 'SQL'}
                    </button>
                    {(['inherited', 'granted', 'revoked'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={!canEditKey}
                        onClick={() => handleSetGranularOverride(Number(perm.id), st)}
                        className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          overrideState === st
                            ? st === 'granted'
                              ? 'bg-emerald-600 text-white'
                              : st === 'revoked'
                              ? 'bg-rose-600 text-white'
                              : 'bg-zinc-700 text-white'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Leader Modal */}
      {isAddLeaderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white dark:bg-[#18181b] border border-zinc-200 dark:border-zinc-700 rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-md w-full max-h-[88dvh] overflow-y-auto p-5 pb-modal-safe sm:pb-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                <UserCog className="w-4 h-4 text-purple-600" />
                <span>{language === 'ar' ? 'إضافة قائد جديد' : 'Add Subordinate Leader'}</span>
              </h3>
              <button type="button" onClick={() => setIsAddLeaderModalOpen(false)} className="text-zinc-400 hover:text-zinc-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLeader} className="space-y-3 text-xs">
              <input
                type="text"
                required
                value={newLeaderName}
                onChange={(e) => setNewLeaderName(e.target.value)}
                placeholder={language === 'ar' ? 'الاسم بالكامل *' : 'Full Name *'}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2"
              />
              <input
                type="email"
                required
                value={newLeaderEmail}
                onChange={(e) => setNewLeaderEmail(e.target.value)}
                placeholder={language === 'ar' ? 'الإيميل *' : 'Email *'}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2"
              />
              <input
                type="tel"
                value={newLeaderPhone}
                onChange={(e) => setNewLeaderPhone(e.target.value)}
                placeholder={language === 'ar' ? 'رقم الهاتف' : 'Phone'}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2"
              />
              <select
                value={newLeaderRoleId}
                onChange={(e) => setNewLeaderRoleId(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2"
              >
                {assignableRoles.map((m) => (
                  <option key={m.id} value={m.id}>
                    {language === 'ar' ? m.label_ar : m.label_en}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700">
                {selectableUnits.map((u) => {
                  const active = newLeaderUnitIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() =>
                        setNewLeaderUnitIds((prev) =>
                          prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                        )
                      }
                      className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        active ? 'bg-purple-600 text-white' : 'bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {language === 'ar' ? u.name_ar : u.name_en}
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsAddLeaderModalOpen(false)} className="px-3 py-2 rounded-lg text-zinc-500">
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-purple-600 text-white font-bold flex items-center gap-1 cursor-pointer">
                  <Plus className="w-3.5 h-3.5" />
                  <span>{language === 'ar' ? 'حفظ' : 'Save'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Leader Confirmation Modal */}
      {isDeleteLeaderModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-[#121214] rounded-t-3xl sm:rounded-2xl border border-red-200 dark:border-red-900/60 p-6 pb-modal-safe sm:pb-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              {language === 'ar' ? 'تأكيد حذف حساب القائد' : 'Confirm Leader Deletion'}
            </h3>
            <p className="text-xs text-zinc-500">
              {language === 'ar'
                ? `متأكد من حذف حساب (${selectedUser.full_name})؟`
                : `Permanently delete (${selectedUser.full_name})?`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsDeleteLeaderModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600"
              >
                {language === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isDeletingLeader}
                onClick={handleConfirmDeleteCurrentLeader}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                {language === 'ar' ? 'حذف نهائي' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
