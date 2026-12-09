-- ==========================================================
-- Scout Organization Management Platform - Clean Baseline Seed Data
-- Database: PostgreSQL 15+ / 16+ (scouts_db)
-- Contains ONLY structural organizational units, roles, permissions,
-- and the initial System Administrator.
-- ZERO dummy members, ZERO dummy bookings, ZERO dummy equipment.
-- ==========================================================

-- 1. Seed Organizational Units (All 12 Official Units)
INSERT INTO units (code, name_ar, name_en, stage_group, gender, is_leadership, target_grade)
VALUES 
    ('cubs_a', 'أشبال A', 'Ashbal A', 'cubs', 'boys', FALSE, 'الصف الخامس الابتدائي (Grade 5)'),
    ('cubs_b', 'أشبال B', 'Ashbal B', 'cubs', 'boys', FALSE, 'الصف السادس الابتدائي (Grade 6)'),
    ('brownies_a', 'زهرات A', 'Zahrat A', 'brownies', 'girls', FALSE, 'الصف الخامس الابتدائي (Grade 5)'),
    ('brownies_b', 'زهرات B', 'Zahrat B', 'brownies', 'girls', FALSE, 'الصف السادس الابتدائي (Grade 6)'),
    ('scouts_a', 'كشافة A', 'Kashafa A', 'scouts', 'boys', FALSE, 'المرحلة الإعدادية - فرقة متوازية A (Prep 1-3)'),
    ('scouts_b', 'كشافة B', 'Kashafa B', 'scouts', 'boys', FALSE, 'المرحلة الإعدادية - فرقة متوازية B (Prep 1-3)'),
    ('guides_a', 'مرشدات A', 'Morshdat A', 'guides', 'girls', FALSE, 'المرحلة الإعدادية - فرقة متوازية A (Prep 1-3)'),
    ('guides_b', 'مرشدات B', 'Morshdat B', 'guides', 'girls', FALSE, 'المرحلة الإعدادية - فرقة متوازية B (Prep 1-3)'),
    ('advanced_scouts', 'متقدم', 'Motakadem', 'advanced_scouts', 'boys', FALSE, 'المرحلة الثانوية (Secondary 1-3)'),
    ('senior_guides', 'رائدات', 'Ra2edat', 'senior_guides', 'girls', FALSE, 'المرحلة الثانوية (Secondary 1-3)'),
    ('rovers', 'جوالة', 'Gawala', 'rovers', 'mixed', FALSE, 'مرحلة التعليم الجامعي وما يعادله'),
    ('leaders', 'قادة', 'Leaders', 'leadership', 'mixed', TRUE, 'مجلس القيادة وهيئة التدريب الكشفي')
ON CONFLICT (code) DO NOTHING;

-- 2. Seed Default Structural Patrols Template
INSERT INTO patrols (unit_id, name_ar, name_en)
SELECT u.id, p.name_ar, p.name_en
FROM units u
CROSS JOIN (VALUES 
    ('سداسي الذئب', 'Wolf Six'),
    ('سداسي الدب', 'Bear Six'),
    ('سداسي الثعلب', 'Fox Six'),
    ('سداسي النمر', 'Tiger Six')
) AS p(name_ar, name_en)
WHERE u.code = 'cubs_a'
ON CONFLICT DO NOTHING;

INSERT INTO patrols (unit_id, name_ar, name_en)
SELECT u.id, p.name_ar, p.name_en
FROM units u
CROSS JOIN (VALUES 
    ('طليعة النسر', 'Eagle Patrol'),
    ('طليعة الأسد', 'Lion Patrol'),
    ('طليعة الفهد', 'Panther Patrol'),
    ('طليعة الصقر', 'Falcon Patrol')
) AS p(name_ar, name_en)
WHERE u.code = 'scouts_a'
ON CONFLICT DO NOTHING;

INSERT INTO patrols (unit_id, name_ar, name_en)
SELECT u.id, p.name_ar, p.name_en
FROM units u
CROSS JOIN (VALUES 
    ('طليعة الزهور', 'Flowers Patrol'),
    ('طليعة الأمل', 'Hope Patrol'),
    ('طليعة المحبة', 'Love Patrol')
) AS p(name_ar, name_en)
WHERE u.code = 'guides_a'
ON CONFLICT DO NOTHING;

-- 3. Seed Base Roles (11 Canonical Role Presets)
INSERT INTO roles (id, name, description) VALUES
    (1, 'system_admin', 'System Administrator (مدير النظام) - Full global access including technical system logs'),
    (2, 'general_leader', 'General Leader (القائد العام) - Full global operational access and leader management'),
    (3, 'inventory_leader', 'Inventory Leader (قائد العهدة) - Equipment requests, warehouse stock, or global approvals (Patterns A/B/C)'),
    (4, 'general_group_leader', 'General Group Leader (قائد مرحلة عام) - Full operational access for a single-gender age group'),
    (5, 'group_leader', 'Group Leader (قائد فرقة) - Scoped team roster view and gear/handicrafts booking requests'),
    (6, 'media_leader', 'Media Leader (قائد الإعلام) - Global, team, event, or hybrid media access'),
    (7, 'scout', 'Scout (كشاف) - Youth portal access scoped to personal attendance stats and historical team media'),
    (8, 'sector_leader', 'Sector Leader (قائد قطاع) - Full operational control across Boys or Girls sector'),
    (9, 'handicrafts_leader', 'Handicrafts Leader (قائد الأشغال اليدوية) - Handicrafts requests, stock, or global approvals (Patterns A/B/C)'),
    (10, 'secretary_leader', 'Secretary Leader (قائد السكرتارية) - Global member CRUD, attendance, and analytics'),
    (11, 'secretary', 'Secretary (سكرتير فرقة) - Team-scoped member create/edit and attendance (no delete)')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;

SELECT setval(pg_get_serial_sequence('roles', 'id'), (SELECT MAX(id) FROM roles));

-- 4. Seed Granular Permissions Catalog (IDs 1-27)
INSERT INTO permissions (id, key, category, description_en, description_ar) VALUES
    (1, 'members.view', 'members', 'View member roster and basic contact info for assigned scope', 'عرض كشف الأعضاء وبيانات الاتصال الأساسية'),
    (2, 'members.create_edit', 'members', 'Add and edit member profiles and church details (no delete)', 'إضافة وتعديل بيانات الأعضاء وبيانات الكنيسة (بدون حذف)'),
    (3, 'members.view_confidential', 'members', 'View father of confession, spiritual notes, and medical alerts', 'الاطلاع على أب الاعتراف والملاحظات الروحية والطبية السرية'),
    (4, 'members.promote', 'members', 'Execute annual stage promotions', 'تنفيذ حركة التصعيد السنوي للمراحل'),
    (5, 'attendance.take', 'attendance', 'Mark and submit active attendance sessions', 'تسجيل وحفظ جلسات الحضور والغياب النشطة'),
    (6, 'attendance.edit_history', 'attendance', 'Modify past attendance sessions', 'تعديل سجلات وجلسات الحضور السابقة'),
    (7, 'attendance.export', 'attendance', 'Export attendance rosters to CSV/Excel', 'تصدير كشوف الحضور إلى ملفات إكسيل'),
    (8, 'attendance.analytics', 'attendance', 'View attendance analytics and performance metrics for assigned scope', 'استعراض تحليلات الحضور ومؤشرات الأداء للفرق الكشفية'),
    (9, 'inventory.view', 'inventory', 'View inventory catalog and availability', 'استعراض كتالوج العهدة والأرصدة المتاحة للطلب'),
    (10, 'inventory.book', 'inventory', 'Submit equipment checkout requests on behalf of assigned team(s)', 'تقديم طلبات حجز واستعارة مهمات العهدة'),
    (11, 'inventory.manage', 'inventory', 'Add, edit, and delete inventory items and stock counts', 'إدارة المهمات وتعديل الكميات الإجمالية وحالتها'),
    (12, 'inventory.approve', 'inventory', 'Approve or reject checkout requests across all teams', 'الموافقة على أو رفض طلبات حجز واستعارة العهدة'),
    (13, 'media.upload', 'media', 'Upload photos/videos to queues matching assigned team(s) and/or event(s)', 'رفع صور وفيديوهات الفعاليات إلى طابور المعالجة'),
    (14, 'media.view_all', 'media', 'Access media folders matching assigned scope', 'الوصول إلى أرشيف الوسائط السحابي حسب النطاق'),
    (15, 'users.manage_roles', 'admin', 'Assign roles, edit team assignments, and toggle permissions for subordinate leaders within own scope', 'إدارة أدوار القادة ونطاقات الفرق وتعديل الصلاحيات المخصصة'),
    (16, 'admin.analytics', 'admin', 'Access executive analytics and performance metrics within assigned scope', 'الوصول إلى التحليلات التنفيذية الشاملة'),
    (17, 'admin.audit_logs', 'admin', 'View operational audit logs', 'سجل التدقيق الشامل ومتابعة عمليات القادة بالمنظومة'),
    (18, 'scout.portal.view', 'scout', 'Access the dedicated Scout Space portal', 'الدخول إلى عرين الكشاف واستعراض الملف الشخصي'),
    (19, 'scout.attendance.view_self', 'scout', 'View personal attendance statistics and badges', 'الاطلاع على سجل ونسبة الحضور والأوسمة الشخصية'),
    (20, 'scout.media.view_team_history', 'scout', 'Access historical team photo folders matching progression', 'استعراض ألبومات وصور الفرق الكشفية التي انتمى إليها الكشاف'),
    (21, 'handicrafts.view', 'handicrafts', 'View handicrafts catalog and availability', 'استعراض كتالوج الأشغال اليدوية والكميات المتاحة'),
    (22, 'handicrafts.book', 'handicrafts', 'Submit handicrafts booking requests on behalf of assigned team(s)', 'تقديم طلبات حجز واستعارة خامات الأشغال اليدوية'),
    (23, 'handicrafts.manage', 'handicrafts', 'Add, edit, and delete handicrafts items and stock counts', 'إضافة وتعديل وحذف خامات الأشغال اليدوية والكميات'),
    (24, 'handicrafts.approve', 'handicrafts', 'Approve or reject handicrafts requests across all teams', 'الموافقة على أو رفض طلبات حجز الأشغال اليدوية'),
    (25, 'members.delete', 'members', 'Permanently delete scout members from rosters', 'حذف الأعضاء نهائياً من كشوف الفرق'),
    (26, 'media.manage_events', 'media', 'Grant/assign event-specific media access and manage media folders', 'إدارة مجلدات الفعاليات ومنح صلاحيات إعلام الفعاليات'),
    (27, 'admin.system_logs', 'admin', 'View technical system diagnostics, API error logs, auth logs, and background worker health', 'عرض سجلات النظام التقنية وأخطاء الخادم وحالة المعالجة'),
    (28, 'members.create', 'members', 'Add new scout members to rosters', 'إضافة أعضاء كشافة جدد إلى كشوف الفرق')
ON CONFLICT (id) DO UPDATE SET key = EXCLUDED.key, category = EXCLUDED.category, description_en = EXCLUDED.description_en, description_ar = EXCLUDED.description_ar;

SELECT setval(pg_get_serial_sequence('permissions', 'id'), (SELECT MAX(id) FROM permissions));

-- 5. Seed Canonical Role-Permission Mappings
DELETE FROM role_permissions;

-- 1. system_admin: All permissions 1..27
INSERT INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions ON CONFLICT DO NOTHING;

-- 2. general_leader: Operational 1..26 + 28 (excluding admin.system_logs #27 and youth-only 18..20)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions WHERE (id BETWEEN 1 AND 26 OR id = 28) AND id NOT IN (18, 19, 20) ON CONFLICT DO NOTHING;

-- 8. sector_leader
INSERT INTO role_permissions (role_id, permission_id)
SELECT 8, id FROM permissions WHERE id IN (1,2,3,4,5,6,7,8,9,10,13,14,15,16,17,21,22,25,26) ON CONFLICT DO NOTHING;

-- 4. general_group_leader
INSERT INTO role_permissions (role_id, permission_id)
SELECT 4, id FROM permissions WHERE id IN (1,2,3,4,5,6,7,8,9,10,13,14,16,21,22,25) ON CONFLICT DO NOTHING;

-- 5. group_leader
INSERT INTO role_permissions (role_id, permission_id)
SELECT 5, id FROM permissions WHERE id IN (1,9,10,21,22) ON CONFLICT DO NOTHING;

-- 6. media_leader
INSERT INTO role_permissions (role_id, permission_id)
SELECT 6, id FROM permissions WHERE id IN (13,14) ON CONFLICT DO NOTHING;

-- 3. inventory_leader (Base Pattern A; Pattern B/C handled via user_scopes.role_pattern)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE id IN (1,9,10) ON CONFLICT DO NOTHING;

-- 9. handicrafts_leader (Base Pattern A; Pattern B/C handled via user_scopes.role_pattern)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 9, id FROM permissions WHERE id IN (1,21,22) ON CONFLICT DO NOTHING;

-- 10. secretary_leader
INSERT INTO role_permissions (role_id, permission_id)
SELECT 10, id FROM permissions WHERE id IN (1,2,3,4,5,6,7,8,9,10,13,14,16,17,21,22,25,28) ON CONFLICT DO NOTHING;

-- 11. secretary (strictly NO delete #25)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 11, id FROM permissions WHERE id IN (1,2,4,5,6,7,8,9,10,21,22) ON CONFLICT DO NOTHING;

-- 7. scout
INSERT INTO role_permissions (role_id, permission_id)
SELECT 7, id FROM permissions WHERE id IN (18,19,20) ON CONFLICT DO NOTHING;

-- Seed default media_events
INSERT INTO media_events (id, name) VALUES
    ('camp', 'Camp'),
    ('sports_day', 'Sports Day'),
    ('nady_kashfy', 'Nady Kashfy')
ON CONFLICT (id) DO NOTHING;

-- 6. Seed Standard Equipment Categories
INSERT INTO equipment_categories (name) VALUES
    ('خيام ومظلات'),
    ('أدوات ومهمات طهي'),
    ('حبال وأخشاب ريادة'),
    ('إنارة ومولدات كهرباء'),
    ('صوتيات وإلكترونيات')
ON CONFLICT (name) DO NOTHING;

-- 7. Seed Initial System Administrator (Single Baseline Admin)
-- Password default: admin123
INSERT INTO users (email, password_hash, full_name, phone, is_active)
VALUES (
    'admin@scouts.org',
    'pbkdf2_sha256$260000$admin123hash',
    'مدير النظام (System Admin)',
    '+201000000000',
    TRUE
)
ON CONFLICT (email) DO NOTHING;

-- Assign System Admin global Super Admin role
INSERT INTO user_roles (user_id, role_id, unit_id)
SELECT u.id, r.id, NULL
FROM users u, roles r
WHERE u.email = 'admin@scouts.org' AND r.name = 'system_admin'
ON CONFLICT DO NOTHING;

INSERT INTO user_scopes (user_id, scope_type)
SELECT id, 'global' FROM users WHERE email = 'admin@scouts.org'
ON CONFLICT (user_id) DO NOTHING;
