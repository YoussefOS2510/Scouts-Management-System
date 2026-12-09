import {
  Unit,
  Patrol,
  Member,
  User,
  Role,
  Permission,
  UserRole,
  UserPermissionOverride,
  EquipmentCategory,
  EquipmentItem,
  Booking,
  MediaUploadJob,
  AuditLogEntry,
  MemberUnitHistory,
  MediaAlbum,
  MediaItem,
  ScoutAttendanceStats,
} from './types';

export const INITIAL_UNITS: Unit[] = [
  { id: 1, code: 'cubs_a', name_ar: 'أشبال A', name_en: 'Ashbal A', stage_group: 'cubs', gender: 'boys', is_leadership: false, target_grade: 'Grade 5' },
  { id: 2, code: 'cubs_b', name_ar: 'أشبال B', name_en: 'Ashbal B', stage_group: 'cubs', gender: 'boys', is_leadership: false, target_grade: 'Grade 6' },
  { id: 3, code: 'brownies_a', name_ar: 'زهرات A', name_en: 'Zahrat A', stage_group: 'brownies', gender: 'girls', is_leadership: false, target_grade: 'Grade 5' },
  { id: 4, code: 'brownies_b', name_ar: 'زهرات B', name_en: 'Zahrat B', stage_group: 'brownies', gender: 'girls', is_leadership: false, target_grade: 'Grade 6' },
  { id: 5, code: 'scouts_a', name_ar: 'كشافة A', name_en: 'Kashafa A', stage_group: 'scouts', gender: 'boys', is_leadership: false, target_grade: 'Prep 1–3 Parallel Troop A' },
  { id: 6, code: 'scouts_b', name_ar: 'كشافة B', name_en: 'Kashafa B', stage_group: 'scouts', gender: 'boys', is_leadership: false, target_grade: 'Prep 1–3 Parallel Troop B' },
  { id: 7, code: 'guides_a', name_ar: 'مرشدات A', name_en: 'Morshdat A', stage_group: 'guides', gender: 'girls', is_leadership: false, target_grade: 'Prep 1–3 Parallel Company A' },
  { id: 8, code: 'guides_b', name_ar: 'مرشدات B', name_en: 'Morshdat B', stage_group: 'guides', gender: 'girls', is_leadership: false, target_grade: 'Prep 1–3 Parallel Company B' },
  { id: 9, code: 'advanced_scouts', name_ar: 'متقدم', name_en: 'Motakadem', stage_group: 'advanced_scouts', gender: 'boys', is_leadership: false, target_grade: 'Secondary 1–3' },
  { id: 10, code: 'senior_guides', name_ar: 'رائدات', name_en: 'Ra2edat', stage_group: 'senior_guides', gender: 'girls', is_leadership: false, target_grade: 'Secondary 1–3' },
  { id: 11, code: 'rovers', name_ar: 'جوالة', name_en: 'Gawala', stage_group: 'rovers', gender: 'mixed', is_leadership: false, target_grade: 'University / Higher Ed' },
  { id: 12, code: 'leaders', name_ar: 'قادة', name_en: 'Leaders', stage_group: 'leadership', gender: 'mixed', is_leadership: true, target_grade: 'Leadership & Adult Staff' },
];

export const INITIAL_PATROLS: Patrol[] = [
  // Ashbal A (Unit 1)
  { id: 101, unit_id: 1, name_ar: 'سداسي الذئب', name_en: 'Wolf Six' },
  { id: 102, unit_id: 1, name_ar: 'سداسي الدب', name_en: 'Bear Six' },
  { id: 103, unit_id: 1, name_ar: 'سداسي الثعلب', name_en: 'Fox Six' },
  { id: 104, unit_id: 1, name_ar: 'سداسي النمر', name_en: 'Tiger Six' },

  // Ashbal B (Unit 2)
  { id: 201, unit_id: 2, name_ar: 'سداسي الفهد', name_en: 'Panther Six' },
  { id: 202, unit_id: 2, name_ar: 'سداسي الوشق', name_en: 'Lynx Six' },
  { id: 203, unit_id: 2, name_ar: 'سداسي القندس', name_en: 'Beaver Six' },

  // Zahrat A (Unit 3)
  { id: 301, unit_id: 3, name_ar: 'سداسي الياسمين', name_en: 'Jasmine Six' },
  { id: 302, unit_id: 3, name_ar: 'سداسي البنفسج', name_en: 'Violet Six' },
  { id: 303, unit_id: 3, name_ar: 'سداسي النرجس', name_en: 'Narcissus Six' },

  // Zahrat B (Unit 4)
  { id: 401, unit_id: 4, name_ar: 'سداسي التيوليب', name_en: 'Tulip Six' },
  { id: 402, unit_id: 4, name_ar: 'سداسي الجوري', name_en: 'Damask Rose Six' },

  // Kashafa A (Unit 5)
  { id: 1, unit_id: 5, name_ar: 'طليعة النسر', name_en: 'Eagle Patrol' },
  { id: 2, unit_id: 5, name_ar: 'طليعة الأسد', name_en: 'Lion Patrol' },
  { id: 3, unit_id: 5, name_ar: 'طليعة الفهد', name_en: 'Panther Patrol' },
  { id: 4, unit_id: 5, name_ar: 'طليعة الصقر', name_en: 'Falcon Patrol' },

  // Kashafa B (Unit 6)
  { id: 601, unit_id: 6, name_ar: 'طليعة الشاهين', name_en: 'Peregrine Patrol' },
  { id: 602, unit_id: 6, name_ar: 'طليعة الذئب', name_en: 'Wolf Patrol' },
  { id: 603, unit_id: 6, name_ar: 'طليعة العقاب', name_en: 'Eagle Hawk Patrol' },

  // Morshdat A (Unit 7)
  { id: 5, unit_id: 7, name_ar: 'طليعة الزهور', name_en: 'Flowers Patrol' },
  { id: 6, unit_id: 7, name_ar: 'طليعة الأمل', name_en: 'Hope Patrol' },
  { id: 703, unit_id: 7, name_ar: 'طليعة المحبة', name_en: 'Love Patrol' },

  // Morshdat B (Unit 8)
  { id: 801, unit_id: 8, name_ar: 'طليعة السلام', name_en: 'Peace Patrol' },
  { id: 802, unit_id: 8, name_ar: 'طليعة العطاء', name_en: 'Giving Patrol' },

  // Motakadem A (Unit 9)
  { id: 901, unit_id: 9, name_ar: 'طليعة الفرسان', name_en: 'Knights Patrol' },
  { id: 902, unit_id: 9, name_ar: 'طليعة الرواد', name_en: 'Pioneers Patrol' },
  { id: 903, unit_id: 9, name_ar: 'طليعة الشجعان', name_en: 'Braves Patrol' },

  // Motakadem B (Unit 10)
  { id: 1001, unit_id: 10, name_ar: 'طليعة العاصفة', name_en: 'Storm Patrol' },
  { id: 1002, unit_id: 10, name_ar: 'طليعة البركان', name_en: 'Volcano Patrol' },

  // Ra2edat A (Unit 11)
  { id: 1101, unit_id: 11, name_ar: 'طليعة النور', name_en: 'Light Patrol' },
  { id: 1102, unit_id: 11, name_ar: 'طليعة الفجر', name_en: 'Dawn Patrol' },

  // Gawala A (Unit 12)
  { id: 1201, unit_id: 12, name_ar: 'رهط النجاح', name_en: 'Success Crew' },
  { id: 1202, unit_id: 12, name_ar: 'رهط العزيمة', name_en: 'Determination Crew' },
];

// Live members are persisted in Microsoft SQL Server (dbo.members)
export const INITIAL_MEMBERS: Member[] = [];

// Live users/leaders are persisted in Microsoft SQL Server (dbo.users)
export const INITIAL_USERS: User[] = [];

export const INITIAL_ROLES: Role[] = [
  { id: 1, name: 'system_admin', description: 'System Administrator (مدير النظام) - Full global access including technical system logs' },
  { id: 2, name: 'general_leader', description: 'General Leader (القائد العام) - Full global operational access and leader management' },
  { id: 8, name: 'sector_leader', description: 'Sector Leader (قائد قطاع) - Full operational control across Boys or Girls sector' },
  { id: 4, name: 'general_group_leader', description: 'General Group Leader (قائد مرحلة عام) - Full operational access for a single-gender age group' },
  { id: 5, name: 'group_leader', description: 'Group Leader (قائد فرقة) - Scoped team roster view and gear/handicrafts booking requests' },
  { id: 6, name: 'media_leader', description: 'Media Leader (قائد الإعلام) - Global, team, event, or hybrid media access' },
  { id: 3, name: 'inventory_leader', description: 'Inventory Leader (قائد العهدة) - Equipment requests, warehouse stock, or global approvals (Patterns A/B/C)' },
  { id: 9, name: 'handicrafts_leader', description: 'Handicrafts Leader (قائد الأشغال اليدوية) - Handicrafts requests, stock, or global approvals (Patterns A/B/C)' },
  { id: 10, name: 'secretary_leader', description: 'Secretary Leader (قائد السكرتارية) - Global member CRUD, attendance, analytics, and leader management' },
  { id: 11, name: 'secretary', description: 'Secretary (سكرتير فرقة) - Team-scoped member create/edit and attendance (no delete)' },
  { id: 7, name: 'scout', description: 'Scout (كشاف) - Youth portal access scoped to personal attendance stats and historical team media' },
];

export interface RolePresetMeta {
  id: number;
  name: string;
  label_en: string;
  label_ar: string;
  defaultScopeType: 'global' | 'sector' | 'age_group' | 'teams' | 'events';
  rank: number;
  hasPatterns?: boolean;
  defaultPattern?: 'A' | 'B' | 'C';
}

export const ROLE_PRESETS_METADATA: RolePresetMeta[] = [
  { id: 1, name: 'system_admin', label_en: 'System Administrator', label_ar: 'مدير النظام', defaultScopeType: 'global', rank: 100 },
  { id: 2, name: 'general_leader', label_en: 'General Leader', label_ar: 'القائد العام', defaultScopeType: 'global', rank: 90 },
  { id: 10, name: 'secretary_leader', label_en: 'Secretary Leader', label_ar: 'قائد السكرتارية', defaultScopeType: 'global', rank: 80 },
  { id: 8, name: 'sector_leader', label_en: 'Sector Leader', label_ar: 'قائد قطاع', defaultScopeType: 'sector', rank: 70 },
  { id: 4, name: 'general_group_leader', label_en: 'General Group Leader', label_ar: 'قائد مرحلة عام', defaultScopeType: 'age_group', rank: 60 },
  { id: 11, name: 'secretary', label_en: 'Secretary (Team)', label_ar: 'سكرتير فرقة', defaultScopeType: 'teams', rank: 50 },
  { id: 5, name: 'group_leader', label_en: 'Group Leader', label_ar: 'قائد فرقة', defaultScopeType: 'teams', rank: 40 },
  { id: 6, name: 'media_leader', label_en: 'Media Leader', label_ar: 'قائد الإعلام', defaultScopeType: 'teams', rank: 40 },
  { id: 3, name: 'inventory_leader', label_en: 'Inventory Leader', label_ar: 'قائد العهدة', defaultScopeType: 'teams', rank: 40, hasPatterns: true, defaultPattern: 'A' },
  { id: 9, name: 'handicrafts_leader', label_en: 'Handicrafts Leader', label_ar: 'قائد الأشغال اليدوية', defaultScopeType: 'teams', rank: 40, hasPatterns: true, defaultPattern: 'A' },
  { id: 7, name: 'scout', label_en: 'Scout (Youth)', label_ar: 'كشاف', defaultScopeType: 'teams', rank: 10 },
];

export const INITIAL_PERMISSIONS: Permission[] = [
  { id: 1, key: 'members.view', category: 'members', description_en: 'View member roster and basic contact info for assigned scope', description_ar: 'عرض كشف الأعضاء وبيانات الاتصال الأساسية' },
  { id: 2, key: 'members.create_edit', category: 'members', description_en: 'Edit member profiles and church details (no add/delete)', description_ar: 'تعديل بيانات الأعضاء وبيانات الكنيسة (بدون إضافة أو حذف)' },
  { id: 28, key: 'members.create', category: 'members', description_en: 'Add new scout members to rosters', description_ar: 'إضافة أعضاء كشافة جدد إلى كشوف الفرق' },
  { id: 25, key: 'members.delete', category: 'members', description_en: 'Permanently delete scout members from rosters', description_ar: 'حذف الأعضاء نهائياً من كشوف الفرق' },
  { id: 3, key: 'members.view_confidential', category: 'members', description_en: 'View father of confession, spiritual notes, and medical alerts', description_ar: 'الاطلاع على أب الاعتراف والملاحظات الروحية والطبية السرية' },
  { id: 4, key: 'members.promote', category: 'members', description_en: 'Execute annual stage promotions', description_ar: 'تنفيذ حركة التصعيد السنوي للمراحل' },
  { id: 5, key: 'attendance.take', category: 'attendance', description_en: 'Mark and submit active attendance sessions', description_ar: 'تسجيل وحفظ جلسات الحضور والغياب النشطة' },
  { id: 6, key: 'attendance.edit_history', category: 'attendance', description_en: 'Modify past attendance sessions', description_ar: 'تعديل سجلات وجلسات الحضور السابقة' },
  { id: 7, key: 'attendance.export', category: 'attendance', description_en: 'Export attendance rosters to CSV/Excel', description_ar: 'تصدير كشوف الحضور إلى ملفات إكسيل' },
  { id: 8, key: 'attendance.analytics', category: 'attendance', description_en: 'View attendance analytics and performance metrics for assigned scope', description_ar: 'استعراض تحليلات الحضور ومؤشرات الأداء للفرق الكشفية' },
  { id: 9, key: 'inventory.view', category: 'inventory', description_en: 'View inventory catalog and availability', description_ar: 'استعراض كتالوج العهدة والأرصدة المتاحة للطلب' },
  { id: 10, key: 'inventory.book', category: 'inventory', description_en: 'Submit equipment checkout requests on behalf of assigned team(s)', description_ar: 'تقديم طلبات حجز واستعارة مهمات العهدة' },
  { id: 11, key: 'inventory.manage', category: 'inventory', description_en: 'Add, edit, and delete inventory items and stock counts', description_ar: 'إدارة المهمات وتعديل الكميات الإجمالية وحالتها' },
  { id: 12, key: 'inventory.approve', category: 'inventory', description_en: 'Approve or reject checkout requests across all teams', description_ar: 'الموافقة على أو رفض طلبات حجز واستعارة العهدة' },
  { id: 21, key: 'handicrafts.view', category: 'handicrafts', description_en: 'View handicrafts catalog and availability', description_ar: 'استعراض كتالوج الأشغال اليدوية والكميات المتاحة' },
  { id: 22, key: 'handicrafts.book', category: 'handicrafts', description_en: 'Submit handicrafts booking requests on behalf of assigned team(s)', description_ar: 'تقديم طلبات حجز واستعارة خامات الأشغال اليدوية' },
  { id: 23, key: 'handicrafts.manage', category: 'handicrafts', description_en: 'Add, edit, and delete handicrafts items and stock counts', description_ar: 'إضافة وتعديل وحذف خامات الأشغال اليدوية والكميات' },
  { id: 24, key: 'handicrafts.approve', category: 'handicrafts', description_en: 'Approve or reject handicrafts requests across all teams', description_ar: 'الموافقة على أو رفض طلبات حجز الأشغال اليدوية' },
  { id: 13, key: 'media.upload', category: 'media', description_en: 'Upload photos/videos to queues matching assigned team(s) and/or event(s)', description_ar: 'رفع صور وفيديوهات الفعاليات إلى طابور المعالجة' },
  { id: 14, key: 'media.view_all', category: 'media', description_en: 'Access media folders matching assigned scope', description_ar: 'الوصول إلى أرشيف الوسائط السحابي حسب النطاق' },
  { id: 26, key: 'media.manage_events', category: 'media', description_en: 'Grant/assign event-specific media access and manage media folders', description_ar: 'إدارة مجلدات الفعاليات ومنح صلاحيات إعلام الفعاليات' },
  { id: 15, key: 'users.manage_roles', category: 'admin', description_en: 'Assign roles, edit team assignments, and toggle permissions for subordinate leaders within own scope', description_ar: 'إدارة أدوار القادة ونطاقات الفرق وتعديل الصلاحيات المخصصة' },
  { id: 16, key: 'admin.analytics', category: 'admin', description_en: 'Access executive analytics and performance metrics within assigned scope', description_ar: 'الوصول إلى التحليلات التنفيذية الشاملة' },
  { id: 17, key: 'admin.audit_logs', category: 'admin', description_en: 'View operational audit logs', description_ar: 'سجل التدقيق الشامل ومتابعة عمليات القادة بالمنظومة' },
  { id: 27, key: 'admin.system_logs', category: 'admin', description_en: 'View technical system diagnostics, API error logs, auth logs, and background worker health', description_ar: 'عرض سجلات النظام التقنية وأخطاء الخادم وحالة المعالجة' },
  { id: 18, key: 'scout.portal.view', category: 'scout', description_en: 'Access the dedicated Scout Space portal', description_ar: 'الدخول إلى عرين الكشاف واستعراض الملف الشخصي' },
  { id: 19, key: 'scout.attendance.view_self', category: 'scout', description_en: 'View personal attendance statistics and badges', description_ar: 'الاطلاع على سجل ونسبة الحضور والأوسمة الشخصية' },
  { id: 20, key: 'scout.media.view_team_history', category: 'scout', description_en: 'Access historical team photo folders matching progression', description_ar: 'استعراض ألبومات وصور الفرق الكشفية التي انتمى إليها الكشاف' },
];

export const INITIAL_ROLE_PERMISSIONS: { roleId: number; permissionId: number }[] = [
  // 1. system_admin: All 1..28
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28].map((pId) => ({ roleId: 1, permissionId: pId })),
  // 2. general_leader: Operational 1..26, 28 (no #27 admin.system_logs, no youth-only 18..20)
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 21, 22, 23, 24, 25, 26, 28].map((pId) => ({ roleId: 2, permissionId: pId })),
  // 8. sector_leader
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16, 17, 21, 22, 25, 26].map((pId) => ({ roleId: 8, permissionId: pId })),
  // 4. general_group_leader
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 16, 21, 22, 25].map((pId) => ({ roleId: 4, permissionId: pId })),
  // 5. group_leader
  ...[1, 9, 10, 21, 22].map((pId) => ({ roleId: 5, permissionId: pId })),
  // 6. media_leader
  ...[13, 14].map((pId) => ({ roleId: 6, permissionId: pId })),
  // 3. inventory_leader (Pattern A default)
  ...[1, 9, 10].map((pId) => ({ roleId: 3, permissionId: pId })),
  // 9. handicrafts_leader (Pattern A default)
  ...[1, 21, 22].map((pId) => ({ roleId: 9, permissionId: pId })),
  // 10. secretary_leader
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14, 16, 17, 21, 22, 25, 28].map((pId) => ({ roleId: 10, permissionId: pId })),
  // 11. secretary (strictly NO delete #25)
  ...[1, 2, 4, 5, 6, 7, 8, 9, 10, 21, 22].map((pId) => ({ roleId: 11, permissionId: pId })),
  // 7. scout
  ...[18, 19, 20].map((pId) => ({ roleId: 7, permissionId: pId })),
];

// Live user roles are persisted in Microsoft SQL Server (dbo.user_roles)
export const INITIAL_USER_ROLES: UserRole[] = [];

// Live overrides are persisted in Microsoft SQL Server (dbo.user_permission_overrides)
export const INITIAL_USER_OVERRIDES: UserPermissionOverride[] = [];

export const INITIAL_EQUIPMENT_CATEGORIES: EquipmentCategory[] = [
  { id: 1, name: 'Tents & Shelter (خيام وإيواء)' },
  { id: 2, name: 'Cooking & Kitchen (مهمات طهي ومطبخ)' },
  { id: 3, name: 'Pioneering & Ropes (حبال ومشاريع ريادية)' },
  { id: 4, name: 'Lighting & Electrical (إنارة وكهرباء)' },
  { id: 5, name: 'Sound & AV (صوتيات وإذاعة)' },
];

export const INITIAL_HANDICRAFT_CATEGORIES: EquipmentCategory[] = [
  { id: 1, name: 'Paper & Foam (ورق وكرتون وفوم)' },
  { id: 2, name: 'Colors & Painting (ألوان وفرش ورسم)' },
  { id: 3, name: 'Cutting & Adhesives (مقصات وشمع ولاصق)' },
  { id: 4, name: 'Fabrics, Threads & Beads (أقمشة وخيوط وخرز)' },
  { id: 5, name: 'Wood, Clay & Crafts (خشب وصلصال وخامات متنوعة)' },
];

// Live equipment items are persisted in Microsoft SQL Server (dbo.equipment)
export const INITIAL_EQUIPMENT: EquipmentItem[] = [];

// Live bookings are persisted in Microsoft SQL Server (dbo.bookings, dbo.booking_items)
export const INITIAL_BOOKINGS: Booking[] = [];

// Live media upload jobs are persisted in Microsoft SQL Server (dbo.media_items)
export const INITIAL_MEDIA_JOBS: MediaUploadJob[] = [];

// Live audit logs are persisted in Microsoft SQL Server (dbo.audit_logs)
export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [];

// Live youth progression history is persisted in Microsoft SQL Server (dbo.member_unit_history)
export const INITIAL_MEMBER_UNIT_HISTORY: MemberUnitHistory[] = [];

// Live media albums are persisted in Microsoft SQL Server (dbo.media_albums)
export const INITIAL_MEDIA_ALBUMS: MediaAlbum[] = [];

// Live media items are persisted in Microsoft SQL Server (dbo.media_items)
export const INITIAL_MEDIA_ITEMS: MediaItem[] = [];

export interface ScoutSessionRecord {
  id: string;
  member_id: string;
  session_date: string;
  session_title_ar: string;
  session_title_en: string;
  unit_name_ar: string;
  status: 'present' | 'absent' | 'excused' | 'late';
  notes?: string;
}

// Live scout session records are persisted in Microsoft SQL Server (dbo.attendance_sessions, dbo.attendance_records)
export const INITIAL_SCOUT_SESSION_RECORDS: ScoutSessionRecord[] = [];
