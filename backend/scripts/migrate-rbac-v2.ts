import fs from 'fs';
import path from 'path';
import { query, getDbPool } from '../src/db';

async function migrateRbacV2() {
  console.log('🔄 Running RBAC v2 Idempotent Migration on Neon PostgreSQL...');

  // 1. Create user_scopes and media_events tables
  await query(`
    CREATE TABLE IF NOT EXISTS user_scopes (
        id SERIAL PRIMARY KEY,
        user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        scope_type VARCHAR(20) NOT NULL DEFAULT 'teams'
            CHECK (scope_type IN ('global', 'sector', 'age_group', 'teams', 'events')),
        sector VARCHAR(10) CHECK (sector IN ('boys', 'girls') OR sector IS NULL),
        include_gawala BOOLEAN NOT NULL DEFAULT FALSE,
        stage_group VARCHAR(50),
        age_gender VARCHAR(10) CHECK (age_gender IN ('male', 'female') OR age_gender IS NULL),
        unit_ids INT[] NOT NULL DEFAULT '{}',
        event_ids TEXT[] NOT NULL DEFAULT '{}',
        role_pattern VARCHAR(10) CHECK (role_pattern IN ('A', 'B', 'C') OR role_pattern IS NULL),
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_user_scopes_user ON user_scopes(user_id);`);

  await query(`
    CREATE TABLE IF NOT EXISTS media_events (
        id TEXT PRIMARY KEY,
        name VARCHAR(150) NOT NULL UNIQUE,
        drive_folder_id VARCHAR(255),
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await query(`
    INSERT INTO media_events (id, name) VALUES
        ('camp', 'Camp'),
        ('sports_day', 'Sports Day'),
        ('nady_kashfy', 'Nady Kashfy')
    ON CONFLICT (id) DO NOTHING;
  `);

  // 2. Add reviewer attribution columns to bookings and handicraft_bookings
  await query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS reviewed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL;`);
  await query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;`);
  await query(`UPDATE bookings SET reviewed_by_user_id = approved_by WHERE reviewed_by_user_id IS NULL AND approved_by IS NOT NULL;`);

  await query(`ALTER TABLE handicraft_bookings ADD COLUMN IF NOT EXISTS reviewed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL;`);
  await query(`ALTER TABLE handicraft_bookings ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;`);
  await query(`UPDATE handicraft_bookings SET reviewed_by_user_id = approved_by WHERE reviewed_by_user_id IS NULL AND approved_by IS NOT NULL;`);

  // 3. Upsert 11 Canonical Roles (preserving IDs 1..7)
  await query(`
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
        (10, 'secretary_leader', 'Secretary Leader (قائد السكرتارية) - Global member CRUD, attendance, analytics, and leader management'),
        (11, 'secretary', 'Secretary (سكرتير فرقة) - Team-scoped member create/edit and attendance (no delete)')
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description;
  `);
  await query(`SELECT setval(pg_get_serial_sequence('roles', 'id'), (SELECT MAX(id) FROM roles));`);

  // 4. Upsert Permissions Registry (IDs 1..27)
  await query(`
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
  `);
  await query(`SELECT setval(pg_get_serial_sequence('permissions', 'id'), (SELECT MAX(id) FROM permissions));`);

  // 5. Refresh canonical role_permissions matrix
  await query(`DELETE FROM role_permissions;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 1, id FROM permissions ON CONFLICT DO NOTHING;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 2, id FROM permissions WHERE (id BETWEEN 1 AND 26 OR id = 28) AND id NOT IN (18, 19, 20) ON CONFLICT DO NOTHING;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 8, id FROM permissions WHERE id IN (1,2,3,4,5,6,7,8,9,10,13,14,15,16,17,21,22,25,26) ON CONFLICT DO NOTHING;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 4, id FROM permissions WHERE id IN (1,2,3,4,5,6,7,8,9,10,13,14,16,21,22,25) ON CONFLICT DO NOTHING;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 5, id FROM permissions WHERE id IN (1,9,10,21,22) ON CONFLICT DO NOTHING;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 6, id FROM permissions WHERE id IN (13,14) ON CONFLICT DO NOTHING;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 3, id FROM permissions WHERE id IN (1,9,10) ON CONFLICT DO NOTHING;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 9, id FROM permissions WHERE id IN (1,21,22) ON CONFLICT DO NOTHING;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 10, id FROM permissions WHERE id IN (1,2,3,4,5,6,7,8,9,10,13,14,16,17,21,22,25,28) ON CONFLICT DO NOTHING;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 11, id FROM permissions WHERE id IN (1,2,4,5,6,7,8,9,10,21,22) ON CONFLICT DO NOTHING;`);
  await query(`INSERT INTO role_permissions (role_id, permission_id) SELECT 7, id FROM permissions WHERE id IN (18,19,20) ON CONFLICT DO NOTHING;`);

  // 6. Migrate existing users into user_scopes idempotently (preserving all existing assignments)
  await query(`
    INSERT INTO user_scopes (user_id, scope_type, unit_ids, event_ids)
    SELECT
      u.id,
      CASE
        WHEN LOWER(u.email) = 'admin@scouts.org' OR EXISTS (
          SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id AND r.name IN ('system_admin', 'general_leader', 'secretary_leader')
        ) THEN 'global'
        ELSE 'teams'
      END,
      COALESCE(
        (SELECT ARRAY_AGG(DISTINCT ur.unit_id) FROM user_roles ur WHERE ur.user_id = u.id AND ur.unit_id IS NOT NULL),
        '{}'::int[]
      ),
      '{}'::text[]
    FROM users u
    ON CONFLICT (user_id) DO NOTHING;
  `);

  // 7. Apply updated functions.sql
  const functionsPath = path.join(process.cwd(), 'backend', 'db', 'functions.sql');
  const functionsSql = fs.readFileSync(functionsPath, 'utf8');
  await getDbPool().query(functionsSql);

  const summary = await query(`
    SELECT
      (SELECT COUNT(*)::int FROM roles) AS roles_count,
      (SELECT COUNT(*)::int FROM permissions) AS permissions_count,
      (SELECT COUNT(*)::int FROM role_permissions) AS role_permissions_count,
      (SELECT COUNT(*)::int FROM user_scopes) AS user_scopes_count,
      (SELECT COUNT(*)::int FROM users) AS users_count
  `);
  console.log('✅ RBAC v2 Migration Complete:', summary[0]);
}

migrateRbacV2()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ RBAC v2 Migration failed:', err);
    process.exit(1);
  });
