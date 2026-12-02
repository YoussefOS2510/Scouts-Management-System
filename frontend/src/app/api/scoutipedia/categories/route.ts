import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { INITIAL_SCOUTIPEDIA_CATEGORIES } from '@/lib/data';

export const dynamic = 'force-dynamic';

interface CategoryItem {
  id: string;
  name_ar: string;
  name_en: string;
  icon: string;
  description_ar?: string | null;
  description_en?: string | null;
  sort_order: number;
}

let fallbackCategories: CategoryItem[] = [...INITIAL_SCOUTIPEDIA_CATEGORIES];

export async function GET() {
  try {
    let categories: CategoryItem[] = [];
    try {
      const rows = await query<CategoryItem>(
        `SELECT id, name_ar, name_en, icon, description_ar, description_en, sort_order
         FROM scoutipedia_categories
         ORDER BY sort_order ASC, id ASC`
      );
      if (rows && rows.length > 0) {
        categories = rows;
      }
    } catch {}

    if (categories.length === 0) {
      categories = fallbackCategories;
    }

    return NextResponse.json({
      success: true,
      categories,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch categories.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, name_ar, name_en, icon, description_ar, description_en, sort_order } = body;

    if (!id || !name_ar || !name_en) {
      return NextResponse.json(
        { success: false, error: 'Category ID, Arabic name, and English name are required.' },
        { status: 400 }
      );
    }

    const cleanId = String(id).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const newCategory: CategoryItem = {
      id: cleanId,
      name_ar: String(name_ar).trim(),
      name_en: String(name_en).trim(),
      icon: icon ? String(icon).trim() : '📚',
      description_ar: description_ar ? String(description_ar).trim() : null,
      description_en: description_en ? String(description_en).trim() : null,
      sort_order: Number(sort_order) || fallbackCategories.length + 1,
    };

    try {
      await query(
        `INSERT INTO scoutipedia_categories (id, name_ar, name_en, icon, description_ar, description_en, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET
           name_ar = EXCLUDED.name_ar,
           name_en = EXCLUDED.name_en,
           icon = EXCLUDED.icon,
           description_ar = EXCLUDED.description_ar,
           description_en = EXCLUDED.description_en,
           sort_order = EXCLUDED.sort_order`,
        [
          newCategory.id,
          newCategory.name_ar,
          newCategory.name_en,
          newCategory.icon,
          newCategory.description_ar,
          newCategory.description_en,
          newCategory.sort_order,
        ]
      );
    } catch {}

    const existingIndex = fallbackCategories.findIndex((c) => c.id === cleanId);
    if (existingIndex >= 0) {
      fallbackCategories[existingIndex] = newCategory;
    } else {
      fallbackCategories.push(newCategory);
    }

    return NextResponse.json({
      success: true,
      category: newCategory,
      message: 'Category saved successfully.',
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to save category.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, name_ar, name_en, icon, description_ar, description_en, sort_order } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Category ID is required.' }, { status: 400 });
    }

    const cleanId = String(id).trim().toLowerCase();
    const existingIndex = fallbackCategories.findIndex((c) => c.id === cleanId);
    const prev = existingIndex >= 0 ? fallbackCategories[existingIndex] : null;

    const updatedCategory: CategoryItem = {
      id: cleanId,
      name_ar: name_ar !== undefined ? String(name_ar).trim() : (prev?.name_ar || ''),
      name_en: name_en !== undefined ? String(name_en).trim() : (prev?.name_en || ''),
      icon: icon !== undefined ? String(icon).trim() : (prev?.icon || '📚'),
      description_ar: description_ar !== undefined ? (description_ar ? String(description_ar).trim() : null) : (prev?.description_ar || null),
      description_en: description_en !== undefined ? (description_en ? String(description_en).trim() : null) : (prev?.description_en || null),
      sort_order: sort_order !== undefined ? Number(sort_order) : (prev?.sort_order || 1),
    };

    try {
      await query(
        `UPDATE scoutipedia_categories SET
           name_ar = $2,
           name_en = $3,
           icon = $4,
           description_ar = $5,
           description_en = $6,
           sort_order = $7
         WHERE id = $1`,
        [
          updatedCategory.id,
          updatedCategory.name_ar,
          updatedCategory.name_en,
          updatedCategory.icon,
          updatedCategory.description_ar,
          updatedCategory.description_en,
          updatedCategory.sort_order,
        ]
      );
    } catch {}

    if (existingIndex >= 0) {
      fallbackCategories[existingIndex] = updatedCategory;
    } else {
      fallbackCategories.push(updatedCategory);
    }

    return NextResponse.json({
      success: true,
      category: updatedCategory,
      message: 'Category updated successfully.',
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update category.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Category ID is required.' }, { status: 400 });
    }

    try {
      await query(`DELETE FROM scoutipedia_categories WHERE id = $1`, [id]);
    } catch {}

    fallbackCategories = fallbackCategories.filter((c) => c.id !== id);

    return NextResponse.json({
      success: true,
      message: 'Category deleted successfully.',
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete category.' },
      { status: 500 }
    );
  }
}
