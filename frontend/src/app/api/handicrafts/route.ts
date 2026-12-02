import { NextRequest, NextResponse } from 'next/server';
import { query, sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const categories = await query(`SELECT id, name FROM handicraft_categories ORDER BY id ASC`);

    const items = await query(`
      SELECT
        i.id,
        i.category_id,
        i.name,
        i.sku,
        i.total_quantity,
        i.storage_bay,
        i.condition,
        i.created_at,
        c.name AS category_name
      FROM handicraft_items i
      LEFT JOIN handicraft_categories c ON c.id = i.category_id
      ORDER BY i.category_id ASC, i.name ASC
    `);

    let bookedQuantities: Record<number, number> = {};
    if (startDate && endDate) {
      const activeBookings = await query(`
        SELECT bi.item_id, SUM(bi.quantity) AS reserved_qty
        FROM handicraft_booking_items bi
        JOIN handicraft_bookings b ON b.id = bi.booking_id
        WHERE b.status IN ('approved', 'checked_out')
          AND b.start_date <= @endDate
          AND b.end_date >= @startDate
        GROUP BY bi.item_id
      `, [
        { name: 'startDate', type: sql.Date, value: startDate },
        { name: 'endDate', type: sql.Date, value: endDate },
      ]);

      for (const row of activeBookings) {
        bookedQuantities[row.item_id] = Number(row.reserved_qty);
      }
    }

    const itemsWithAvailability = items.map((item: any) => {
      const reserved = bookedQuantities[item.id] || 0;
      return {
        ...item,
        available_quantity: Math.max(0, item.total_quantity - reserved),
        reserved_quantity: reserved,
      };
    });

    return NextResponse.json({
      success: true,
      categories,
      equipment: itemsWithAvailability,
    });
  } catch (error: any) {
    console.error('[API /api/handicrafts GET] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch handicrafts' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { categoryId, name, sku, totalQuantity, storageBay, condition } = body;

    if (!name || totalQuantity === undefined) {
      return NextResponse.json(
        { success: false, error: 'Name and totalQuantity are required' },
        { status: 400 }
      );
    }

    const res = await query(`
      INSERT INTO handicraft_items (category_id, name, sku, total_quantity, storage_bay, condition)
      VALUES (@cat, @name, @sku, @qty, @bay, @cond)
      RETURNING id, category_id, name, sku, total_quantity, storage_bay, condition
    `, [
      { name: 'cat', type: sql.Int, value: categoryId ? Number(categoryId) : null },
      { name: 'name', type: sql.NVarChar(150), value: name.trim() },
      { name: 'sku', type: sql.NVarChar(50), value: sku ? sku.trim() : `HC-${Date.now().toString().slice(-4)}` },
      { name: 'qty', type: sql.Int, value: Number(totalQuantity) },
      { name: 'bay', type: sql.NVarChar(100), value: storageBay ? storageBay.trim() : 'مخزن الأشغال اليدوية' },
      { name: 'cond', type: sql.NVarChar(50), value: condition || 'good' },
    ]);

    const createdItem = res[0];

    try {
      await query(`
        INSERT INTO audit_logs (user_id, unit_id, action_type, title_ar, title_en, description_ar, description_en)
        VALUES (
          (SELECT id FROM users WHERE email = 'admin@scouts.org' LIMIT 1),
          NULL,
          'handicraft_created',
          'إضافة خامة أشغال يدوية جديدة',
          'New Handicraft Item Added',
          CONCAT('تم تسجيل خامة الأشغال اليدوية (', @name, ') برصيد إجمالي ', @qty, ' قطعة'),
          CONCAT('Registered new handicraft item (', @name, ') with total stock ', @qty)
        )
      `, [
        { name: 'name', type: sql.NVarChar(150), value: name.trim() },
        { name: 'qty', type: sql.Int, value: Number(totalQuantity) },
      ]);
    } catch {}

    return NextResponse.json({
      success: true,
      equipment: createdItem,
      message: 'Handicraft item added successfully',
    });
  } catch (error: any) {
    console.error('[API /api/handicrafts POST] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to add handicraft item' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, categoryId, name, sku, totalQuantity, storageBay, condition } = body;

    if (!id || !name || totalQuantity === undefined) {
      return NextResponse.json(
        { success: false, error: 'id, name, and totalQuantity are required' },
        { status: 400 }
      );
    }

    const res = await query(`
      UPDATE handicraft_items
      SET category_id = @cat,
          name = @name,
          sku = @sku,
          total_quantity = @qty,
          storage_bay = @bay,
          condition = @cond
      WHERE id = @id
      RETURNING id, category_id, name, sku, total_quantity, storage_bay, condition
    `, [
      { name: 'id', type: sql.Int, value: Number(id) },
      { name: 'cat', type: sql.Int, value: categoryId ? Number(categoryId) : null },
      { name: 'name', type: sql.NVarChar(150), value: name.trim() },
      { name: 'sku', type: sql.NVarChar(50), value: sku ? sku.trim() : `HC-${id}` },
      { name: 'qty', type: sql.Int, value: Number(totalQuantity) },
      { name: 'bay', type: sql.NVarChar(100), value: storageBay ? storageBay.trim() : 'مخزن الأشغال اليدوية' },
      { name: 'cond', type: sql.NVarChar(50), value: condition || 'good' },
    ]);

    if (res.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Handicraft item not found' },
        { status: 404 }
      );
    }

    try {
      await query(`
        INSERT INTO audit_logs (user_id, unit_id, action_type, title_ar, title_en, description_ar, description_en)
        VALUES (
          (SELECT id FROM users WHERE email = 'admin@scouts.org' LIMIT 1),
          NULL,
          'handicraft_updated',
          'تعديل بيانات خامة أشغال يدوية',
          'Handicraft Item Updated',
          CONCAT('تم تعديل خامة الأشغال اليدوية (', @name, ') وتحديث بياناتها والرصيد'),
          CONCAT('Updated handicraft item (', @name, ')')
        )
      `, [
        { name: 'name', type: sql.NVarChar(150), value: name.trim() },
      ]);
    } catch {}

    return NextResponse.json({
      success: true,
      equipment: res[0],
      message: 'Handicraft item updated successfully',
    });
  } catch (error: any) {
    console.error('[API /api/handicrafts PUT] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update handicraft item' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    let id: number | null = null;
    const { searchParams } = new URL(request.url);
    const paramId = searchParams.get('id');

    if (paramId) {
      id = Number(paramId);
    } else {
      try {
        const body = await request.json();
        id = Number(body.id);
      } catch {}
    }

    if (!id || isNaN(id)) {
      return NextResponse.json(
        { success: false, error: 'Valid handicraft item id is required' },
        { status: 400 }
      );
    }

    const existing = await query(`SELECT id, name, sku FROM handicraft_items WHERE id = @id`, [
      { name: 'id', type: sql.Int, value: id },
    ]);

    if (existing.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Handicraft item not found' },
        { status: 404 }
      );
    }

    const item = existing[0];

    await query(`DELETE FROM handicraft_booking_items WHERE item_id = @id`, [
      { name: 'id', type: sql.Int, value: id },
    ]);

    await query(`DELETE FROM handicraft_items WHERE id = @id`, [
      { name: 'id', type: sql.Int, value: id },
    ]);

    try {
      await query(`
        INSERT INTO audit_logs (user_id, unit_id, action_type, title_ar, title_en, description_ar, description_en)
        VALUES (
          (SELECT id FROM users WHERE email = 'admin@scouts.org' LIMIT 1),
          NULL,
          'handicraft_deleted',
          'حذف خامة أشغال يدوية',
          'Handicraft Item Deleted',
          CONCAT('تم حذف خامة الأشغال اليدوية (', @name, ') [', @sku, '] نهائياً من المنظومة'),
          CONCAT('Permanently deleted handicraft item (', @name, ') [', @sku, ']')
        )
      `, [
        { name: 'name', type: sql.NVarChar(150), value: item.name },
        { name: 'sku', type: sql.NVarChar(50), value: item.sku },
      ]);
    } catch {}

    return NextResponse.json({
      success: true,
      id,
      message: `Handicraft item ${item.name} successfully deleted`,
    });
  } catch (error: any) {
    console.error('[API /api/handicrafts DELETE] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete handicraft item' },
      { status: 500 }
    );
  }
}
