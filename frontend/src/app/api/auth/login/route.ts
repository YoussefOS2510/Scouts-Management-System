import { NextRequest, NextResponse } from 'next/server';
import { query, sql } from '@/lib/db';
import { verifyPassword } from '@/lib/password';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawIdentifier = typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!rawIdentifier || !password) {
      return NextResponse.json(
        { success: false, error: 'اسم المستخدم أو كلمة السر ناقصين' },
        { status: 400 }
      );
    }

    const targetEmail = rawIdentifier === 'admin' ? 'admin@scouts.org' : rawIdentifier;

    const rows = await query(
      `
      SELECT
        id,
        email,
        password_hash,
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
      WHERE LOWER(email) = @email
      LIMIT 1;
      `,
      { email: { type: sql.NVarChar(255), value: targetEmail } }
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'اسم المستخدم أو كلمة السر غلط' },
        { status: 401 }
      );
    }

    const row = rows[0];
    if (!row.is_active) {
      return NextResponse.json(
        { success: false, error: 'الحساب ده موقوف حالياً' },
        { status: 403 }
      );
    }

    const isValid = verifyPassword(password, row.password_hash);
    if (!isValid) {
      return NextResponse.json(
        { success: false, error: 'اسم المستخدم أو كلمة السر غلط' },
        { status: 401 }
      );
    }

    const { password_hash: _omit, ...safeUser } = row;
    return NextResponse.json({
      success: true,
      user: safeUser,
    });
  } catch (err: any) {
    console.error('Error in POST /api/auth/login:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Login error' },
      { status: 500 }
    );
  }
}
