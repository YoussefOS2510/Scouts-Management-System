import { NextRequest, NextResponse } from 'next/server';
import { query, checkLeaderPermission, sql } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { DEFAULT_BASE_PASSWORD } from '@/lib/password-rules';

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

export async function GET() {
  try {
    const [
      permissions,
      roles,
      rolePermissions,
      overrides,
      userRoles,
      users,
      units,
    ] = await Promise.all([
      query(`SELECT id, "key", category, description_en, description_ar FROM permissions ORDER BY id`),
      query(`SELECT id, name, description FROM roles ORDER BY id`),
      query(`SELECT role_id, permission_id FROM role_permissions`),
      query(`SELECT id, user_id, permission_id, unit_id, is_granted FROM user_permission_overrides`),
      query(`SELECT id, user_id, role_id, unit_id FROM user_roles`),
      query(USERS_SELECT_SQL),
      query(`SELECT id, code, name_ar, name_en, stage_group, gender, is_leadership, target_grade FROM units ORDER BY id`),
    ]);

    // Format all collections with proper numeric IDs
    const formattedPermissions = permissions.map((p: any) => ({
      id: Number(p.id),
      key: p.key,
      category: p.category,
      description_en: p.description_en,
      description_ar: p.description_ar,
    }));

    const formattedRoles = roles.map((r: any) => ({
      id: Number(r.id),
      name: r.name,
      description: r.description,
    }));

    const formattedRolePermissions = rolePermissions.map((rp: any) => ({
      roleId: Number(rp.role_id ?? rp.roleid ?? rp.roleId),
      permissionId: Number(rp.permission_id ?? rp.permissionid ?? rp.permissionId),
    }));

    const formattedOverrides = overrides.map((ov: any) => ({
      id: ov.id,
      user_id: ov.user_id,
      permission_id: Number(ov.permission_id),
      unit_id: ov.unit_id !== null && ov.unit_id !== undefined ? Number(ov.unit_id) : null,
      is_granted: Boolean(ov.is_granted),
    }));

    const formattedUserRoles = userRoles.map((ur: any) => ({
      id: ur.id,
      user_id: ur.user_id,
      role_id: Number(ur.role_id),
      unit_id: ur.unit_id !== null && ur.unit_id !== undefined ? Number(ur.unit_id) : null,
    }));

    return NextResponse.json({
      success: true,
      permissions: formattedPermissions,
      roles: formattedRoles,
      rolePermissions: formattedRolePermissions,
      overrides: formattedOverrides,
      userRoles: formattedUserRoles,
      users,
      units,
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

    if (action === 'override') {
      const { userId, permissionIds, unitId, unitIds, isGranted } = body;
      if (!userId || !Array.isArray(permissionIds)) {
        return NextResponse.json({ success: false, error: 'Missing userId or permissionIds' }, { status: 400 });
      }

      const targetUnits: (number | null)[] = Array.isArray(unitIds)
        ? unitIds.map((u) => (u !== null && u !== undefined ? Number(u) : null))
        : [unitId !== null && unitId !== undefined ? Number(unitId) : null];
      const cleanIsGranted = isGranted ? 1 : 0;

      for (const pId of permissionIds) {
        for (const cleanUnitId of targetUnits) {
          if (cleanUnitId !== null) {
            await query(
              `
              INSERT INTO user_permission_overrides (user_id, permission_id, unit_id, is_granted, updated_at)
              VALUES (@userId, @permId, @unitId, @isGranted, CURRENT_TIMESTAMP)
              ON CONFLICT (user_id, permission_id, unit_id) WHERE unit_id IS NOT NULL
              DO UPDATE SET is_granted = EXCLUDED.is_granted, updated_at = CURRENT_TIMESTAMP
              `,
              {
                userId: { type: sql.UniqueIdentifier, value: userId },
                permId: { type: sql.Int, value: Number(pId) },
                unitId: { type: sql.Int, value: cleanUnitId },
                isGranted: { type: sql.Bit, value: Boolean(isGranted) },
              }
            );
          } else {
            await query(
              `
              INSERT INTO user_permission_overrides (user_id, permission_id, unit_id, is_granted, updated_at)
              VALUES (@userId, @permId, NULL, @isGranted, CURRENT_TIMESTAMP)
              ON CONFLICT (user_id, permission_id) WHERE unit_id IS NULL
              DO UPDATE SET is_granted = EXCLUDED.is_granted, updated_at = CURRENT_TIMESTAMP
              `,
              {
                userId: { type: sql.UniqueIdentifier, value: userId },
                permId: { type: sql.Int, value: Number(pId) },
                isGranted: { type: sql.Bit, value: Boolean(isGranted) },
              }
            );
          }
        }
      }
    } else if (action === 'reset_module') {
      const { userId, permissionIds, unitId, unitIds } = body;
      if (!userId || !Array.isArray(permissionIds)) {
        return NextResponse.json({ success: false, error: 'Missing parameters' }, { status: 400 });
      }

      const targetUnits: (number | null)[] = Array.isArray(unitIds)
        ? unitIds.map((u) => (u !== null && u !== undefined ? Number(u) : null))
        : [unitId !== null && unitId !== undefined ? Number(unitId) : null];

      for (const pId of permissionIds) {
        for (const cleanUnitId of targetUnits) {
          if (cleanUnitId !== null) {
            await query(
              `DELETE FROM user_permission_overrides WHERE user_id = @userId AND permission_id = @permId AND unit_id = @unitId`,
              {
                userId: { type: sql.UniqueIdentifier, value: userId },
                permId: { type: sql.Int, value: Number(pId) },
                unitId: { type: sql.Int, value: cleanUnitId },
              }
            );
          } else {
            await query(
              `DELETE FROM user_permission_overrides WHERE user_id = @userId AND permission_id = @permId AND unit_id IS NULL`,
              {
                userId: { type: sql.UniqueIdentifier, value: userId },
                permId: { type: sql.Int, value: Number(pId) },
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

      await query(
        `DELETE FROM user_permission_overrides WHERE user_id = @userId`,
        {
          userId: { type: sql.UniqueIdentifier, value: userId },
        }
      );
    } else if (action === 'assign_roles') {
      const { userId, unitIds, roleId } = body;
      if (!userId || !roleId) {
        return NextResponse.json({ success: false, error: 'Missing userId or roleId' }, { status: 400 });
      }

      // Delete existing roles for user
      await query(`DELETE FROM user_roles WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      const parsedUnitIds: number[] = Array.isArray(unitIds) ? unitIds.map(Number) : [];

      if (parsedUnitIds.length === 0) {
        await query(
          `INSERT INTO user_roles (user_id, role_id, unit_id) VALUES (@userId, @roleId, NULL)`,
          {
            userId: { type: sql.UniqueIdentifier, value: userId },
            roleId: { type: sql.Int, value: Number(roleId) },
          }
        );
      } else {
        for (const uId of parsedUnitIds) {
          await query(
            `INSERT INTO user_roles (user_id, role_id, unit_id) VALUES (@userId, @roleId, @unitId)`,
            {
              userId: { type: sql.UniqueIdentifier, value: userId },
              roleId: { type: sql.Int, value: Number(roleId) },
              unitId: { type: sql.Int, value: uId },
            }
          );
        }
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
      } = body;
      if (!full_name || !email || !role_id) {
        return NextResponse.json({ success: false, error: 'Missing required leader fields' }, { status: 400 });
      }

      // Check if email already exists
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

      // Assign roles
      const parsedUnitIds: number[] = Array.isArray(unit_ids) ? unit_ids.map(Number) : [];
      await query(`DELETE FROM user_roles WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      if (parsedUnitIds.length === 0) {
        await query(
          `INSERT INTO user_roles (user_id, role_id, unit_id) VALUES (@userId, @roleId, NULL)`,
          {
            userId: { type: sql.UniqueIdentifier, value: userId },
            roleId: { type: sql.Int, value: Number(role_id) },
          }
        );
      } else {
        for (const uId of parsedUnitIds) {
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
    } else if (action === 'delete_leader') {
      const { userId } = body;
      if (!userId) {
        return NextResponse.json({ success: false, error: 'Missing userId to delete' }, { status: 400 });
      }

      // 1. Fetch user to verify they exist and are NOT the root system admin
      const existing = await query(`SELECT id, email, full_name FROM users WHERE id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      if (existing.length === 0) {
        return NextResponse.json({ success: false, error: 'Leader not found' }, { status: 404 });
      }

      const targetLeader = existing[0];
      if (targetLeader.email.toLowerCase() === 'admin@scouts.org') {
        return NextResponse.json({ success: false, error: 'Cannot delete the root System Administrator' }, { status: 403 });
      }

      // 2. Fetch root admin ID for safe re-assignment of foreign keys
      const adminRes = await query(`SELECT id FROM users WHERE email = 'admin@scouts.org' LIMIT 1`);
      const rootAdminId = adminRes[0]?.id;

      // 3. Clean up related records safely:
      // a. Delete permission overrides
      await query(`DELETE FROM user_permission_overrides WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      // b. Delete user roles
      await query(`DELETE FROM user_roles WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      // c. Reassign attendance sessions recorded by this leader to root admin
      if (rootAdminId) {
        await query(`UPDATE attendance_sessions SET recorded_by = @adminId WHERE recorded_by = @userId`, {
          adminId: { type: sql.UniqueIdentifier, value: rootAdminId },
          userId: { type: sql.UniqueIdentifier, value: userId },
        });
      }

      // d. Unset bookings approved by this leader
      await query(`UPDATE bookings SET approved_by = NULL WHERE approved_by = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      // e. Delete booking items and bookings created by this leader
      await query(`DELETE FROM booking_items WHERE booking_id IN (SELECT id FROM bookings WHERE user_id = @userId)`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });
      await query(`DELETE FROM bookings WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      // f. Clean up media upload queue
      await query(`DELETE FROM media_upload_queue WHERE uploaded_by = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      // g. Delete audit logs referencing this user
      await query(`DELETE FROM audit_logs WHERE user_id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      // h. Finally delete the user
      await query(`DELETE FROM users WHERE id = @userId`, {
        userId: { type: sql.UniqueIdentifier, value: userId },
      });

      // i. Write audit log
      if (rootAdminId) {
        try {
          await query(
            `
            INSERT INTO audit_logs (user_id, unit_id, action_type, title_ar, title_en, description_ar, description_en)
            VALUES (
              @adminId,
              NULL,
              'leader_deleted',
              'حذف حساب قائد',
              'Leader Account Deleted',
              CONCAT('تم حذف حساب القائد ', @fullName, ' (', @email, ') نهائياً'),
              CONCAT('Permanently deleted leader account ', @fullName, ' (', @email, ')')
            )
            `,
            {
              adminId: { type: sql.UniqueIdentifier, value: rootAdminId },
              fullName: { type: sql.NVarChar(150), value: targetLeader.full_name },
              email: { type: sql.NVarChar(255), value: targetLeader.email },
            }
          );
        } catch {}
      }
    } else if (action === 'update_leader_profile') {
      const {
        actorUserId,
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

      if (!actorUserId || !targetUserId || !full_name?.trim() || !email?.trim()) {
        return NextResponse.json({ success: false, error: 'Missing required profile fields' }, { status: 400 });
      }

      const actorRows = await query<{ id: string; email: string }>(
        `SELECT id, email FROM users WHERE id = @actorId LIMIT 1`,
        { actorId: { type: sql.UniqueIdentifier, value: actorUserId } }
      );
      if (actorRows.length === 0) {
        return NextResponse.json({ success: false, error: 'Unauthorized actor' }, { status: 403 });
      }
      const actor = actorRows[0];
      const isSelf = actor.id === targetUserId;
      const isRootAdmin = actor.email.toLowerCase() === 'admin@scouts.org';

      let canManageOthers = isRootAdmin;
      if (!canManageOthers && !isSelf) {
        const roleRows = await query<{ name: string }>(
          `SELECT r.name FROM user_roles ur JOIN roles r ON ur.role_id = r.id WHERE ur.user_id = @actorId`,
          { actorId: { type: sql.UniqueIdentifier, value: actorUserId } }
        );
        if (roleRows.some((r) => r.name === 'admin')) {
          canManageOthers = true;
        } else {
          canManageOthers = await checkLeaderPermission(actor.id, 'users.manage_roles', null);
        }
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

    // Return the updated overrides and user_roles
    const [overrides, userRoles, users] = await Promise.all([
      query(`SELECT id, user_id, permission_id, unit_id, is_granted FROM user_permission_overrides`),
      query(`SELECT id, user_id, role_id, unit_id FROM user_roles`),
      query(USERS_SELECT_SQL),
    ]);

    const formattedOverrides = overrides.map((ov: any) => ({
      id: ov.id,
      user_id: ov.user_id,
      permission_id: Number(ov.permission_id),
      unit_id: ov.unit_id !== null && ov.unit_id !== undefined ? Number(ov.unit_id) : null,
      is_granted: Boolean(ov.is_granted),
    }));

    const formattedUserRoles = userRoles.map((ur: any) => ({
      id: ur.id,
      user_id: ur.user_id,
      role_id: Number(ur.role_id),
      unit_id: ur.unit_id !== null && ur.unit_id !== undefined ? Number(ur.unit_id) : null,
    }));

    return NextResponse.json({
      success: true,
      overrides: formattedOverrides,
      userRoles: formattedUserRoles,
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

    // Reuse POST action logic
    const postReq = new NextRequest(req.url, {
      method: 'POST',
      body: JSON.stringify({ action: 'delete_leader', userId }),
      headers: { 'Content-Type': 'application/json' },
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
