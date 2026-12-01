import { NextRequest, NextResponse } from 'next/server';
import { query, sql } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/password';
import { validatePasswordStrength } from '@/lib/password-rules';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (!userId || !/^[0-9a-fA-F-]{36}$/.test(userId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid userId' },
        { status: 400 }
      );
    }

    if (!newPassword) {
      return NextResponse.json(
        { success: false, error: 'اكتب كلمة السر الجديدة' },
        { status: 400 }
      );
    }

    const rows = await query(
      `SELECT id, email, password_hash, is_active, COALESCE(must_change_password, TRUE) AS must_change_password FROM users WHERE id = @userId LIMIT 1;`,
      { userId: { type: sql.UniqueIdentifier, value: userId } }
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'المستخدم مش موجود' },
        { status: 404 }
      );
    }

    const userRow = rows[0];
    if (!userRow.is_active) {
      return NextResponse.json(
        { success: false, error: 'الحساب ده موقوف حالياً' },
        { status: 403 }
      );
    }

    if (!userRow.must_change_password) {
      if (!currentPassword) {
        return NextResponse.json(
          { success: false, error: 'اكتب كلمة السر الحالية' },
          { status: 400 }
        );
      }
      if (!verifyPassword(currentPassword, userRow.password_hash)) {
        return NextResponse.json(
          { success: false, error: 'كلمة السر الحالية غلط' },
          { status: 401 }
        );
      }
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return NextResponse.json(
        { success: false, error: strength.errorAr || strength.errorEn || 'كلمة السر ضعيفة' },
        { status: 400 }
      );
    }

    const newHash = hashPassword(newPassword);
    await query(
      `
      UPDATE users
      SET
        password_hash = @newHash,
        must_change_password = FALSE,
        password_updated_at = NOW()
      WHERE id = @userId;
      `,
      {
        userId: { type: sql.UniqueIdentifier, value: userId },
        newHash: { type: sql.NVarChar(255), value: newHash },
      }
    );

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Error in POST /api/auth/change-password:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Password update error' },
      { status: 500 }
    );
  }
}
