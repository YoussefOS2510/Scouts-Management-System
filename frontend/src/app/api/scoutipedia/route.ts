import { NextRequest, NextResponse } from 'next/server';
import { query, sql } from '@/lib/db';
import { INITIAL_SCOUTIPEDIA_CATEGORIES } from '@/lib/data';

export const dynamic = 'force-dynamic';

// Keep sql reference available per project convention
void sql;

interface CategoryRow {
  id: string;
  name_ar: string;
  name_en: string;
  icon: string;
  description_ar: string | null;
  description_en: string | null;
  sort_order: number;
  created_at?: string;
}

interface ContentCountsRow {
  videos: string;
  pdfs: string;
}

interface GuideCountsRow {
  guides: string;
}

export async function GET(_request: NextRequest) {
  try {
    let categories: CategoryRow[] = [];
    let contentCounts: ContentCountsRow[] = [];
    let guideCounts: GuideCountsRow[] = [];

    try {
      const results = await Promise.all([
        query<CategoryRow>(
          `SELECT id, name_ar, name_en, icon, description_ar, description_en, sort_order, created_at
           FROM scoutipedia_categories
           ORDER BY sort_order ASC, id ASC`
        ),
        query<ContentCountsRow>(
          `SELECT
             COUNT(*) FILTER (WHERE content_type = 'video') AS videos,
             COUNT(*) FILTER (WHERE content_type = 'pdf') AS pdfs
           FROM scoutipedia_content
           WHERE status = 'published'`
        ),
        query<GuideCountsRow>(
          `SELECT COUNT(*) AS guides
           FROM scoutipedia_guides
           WHERE status = 'published'`
        ),
      ]);
      categories = results[0];
      contentCounts = results[1];
      guideCounts = results[2];
    } catch (dbErr) {
      console.warn('[API /api/scoutipedia GET] Database query failed, falling back to initial categories:', dbErr);
      categories = INITIAL_SCOUTIPEDIA_CATEGORIES.map((c) => ({
        ...c,
        sort_order: c.sort_order,
      }));
    }

    // If categories table exists but is empty, fallback to initial categories
    if (!categories || categories.length === 0) {
      categories = INITIAL_SCOUTIPEDIA_CATEGORIES.map((c) => ({
        ...c,
        sort_order: c.sort_order,
      }));
    }

    const formattedCategories = categories.map((cat) => ({
      ...cat,
      sort_order: Number(cat.sort_order ?? 0),
    }));

    return NextResponse.json(
      {
        success: true,
        categories: formattedCategories,
        stats: {
          videos: Number(contentCounts[0]?.videos || 0),
          pdfs: Number(contentCounts[0]?.pdfs || 0),
          guides: Number(guideCounts[0]?.guides || 0),
          categories: formattedCategories.length,
        },
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('[API /api/scoutipedia GET] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch Scoutipedia overview' },
      { status: 500 }
    );
  }
}
