import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

export interface ChecklistItem {
  id: number;
  title_ar: string;
  title_en: string;
  is_required: boolean;
  is_active: boolean;
  sort_order: number;
}

const DEFAULT_CHECKLIST: ChecklistItem[] = [
  {
    id: 1,
    title_ar: 'مطابقة المحتوى للتقاليد والقيم والوعد الكشفي',
    title_en: 'Adheres to Scout Traditions, Law & Promise',
    is_required: true,
    is_active: true,
    sort_order: 1,
  },
  {
    id: 2,
    title_ar: 'ملائمة المادة للفئة العمرية والمرحلة الكشفية المحددة',
    title_en: 'Age-appropriate for Target Scout Units & Section',
    is_required: true,
    is_active: true,
    sort_order: 2,
  },
  {
    id: 3,
    title_ar: 'التحقق من اشتراطات وتدابير السلامة والأمان الميداني',
    title_en: 'Field Safety Measures & Precautions Verified',
    is_required: true,
    is_active: true,
    sort_order: 3,
  },
  {
    id: 4,
    title_ar: 'وضوح الخطوات والشرح العملي وجودة العرض أو الملف',
    title_en: 'Clear Step-by-Step Instructions & Quality Presentation',
    is_required: true,
    is_active: true,
    sort_order: 4,
  },
  {
    id: 5,
    title_ar: 'خلو المادة من أي علامات تجارية أو إعلانات غير ملائمة',
    title_en: 'Free of Unauthorized Commercial Marks or Disclaimers',
    is_required: false,
    is_active: true,
    sort_order: 5,
  },
];

let memoryChecklist: ChecklistItem[] = [...DEFAULT_CHECKLIST];

function getStorageFilePath(): string {
  const directPath = path.join(process.cwd(), 'src', 'lib', 'scoutipedia_checklist.json');
  if (fs.existsSync(directPath)) return directPath;
  const frontendPath = path.join(process.cwd(), 'frontend', 'src', 'lib', 'scoutipedia_checklist.json');
  if (fs.existsSync(frontendPath)) return frontendPath;
  if (fs.existsSync(path.join(process.cwd(), 'src'))) {
    return directPath;
  }
  return frontendPath;
}

function loadChecklist(): ChecklistItem[] {
  try {
    const filePath = getStorageFilePath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryChecklist = parsed.map((item, idx) => ({
          id: Number(item.id || Date.now() + idx),
          title_ar: item.title_ar || item.text_ar || item.title_en || item.text_en || '',
          title_en: item.title_en || item.text_en || item.title_ar || item.text_ar || '',
          is_required: Boolean(item.is_required),
          is_active: item.is_active !== undefined ? Boolean(item.is_active) : true,
          sort_order: typeof item.sort_order === 'number' ? item.sort_order : idx + 1,
        }));
        return memoryChecklist;
      }
    }
  } catch (err) {
    console.warn('[Checklist API] Error reading storage file, falling back to memory:', err);
  }
  return memoryChecklist;
}

function saveChecklist(items: ChecklistItem[]): void {
  memoryChecklist = items;
  try {
    const filePath = getStorageFilePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(items, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[Checklist API] Error writing storage file:', err);
  }
}

export async function GET() {
  try {
    const items = loadChecklist();
    const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
    return NextResponse.json({ success: true, checklist: sorted });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch checklist.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      action,
      item_id,
      id,
      title_ar,
      title_en,
      text_ar,
      text_en,
      is_required,
      is_active,
      ordered_ids,
    } = body;
    const targetId = Number(id ?? item_id);

    let items = loadChecklist();

    // ── Add item ─────────────────────────────────────────────────────────────
    if (action === 'add' || action === 'add_item') {
      const rawAr = (title_ar || text_ar || '').trim();
      const rawEn = (title_en || text_en || '').trim();

      if (!rawAr && !rawEn) {
        return NextResponse.json(
          { success: false, error: 'Please enter at least Arabic or English checklist text.' },
          { status: 400 }
        );
      }

      const finalAr = rawAr || rawEn;
      const finalEn = rawEn || rawAr;
      const maxOrder = items.reduce((m, it) => Math.max(m, it.sort_order || 0), 0);

      const newItem: ChecklistItem = {
        id: Date.now(),
        title_ar: finalAr,
        title_en: finalEn,
        is_required: is_required !== undefined ? Boolean(is_required) : false,
        is_active: is_active !== undefined ? Boolean(is_active) : true,
        sort_order: maxOrder + 1,
      };

      items.push(newItem);
      saveChecklist(items);

      const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
      return NextResponse.json({
        success: true,
        item: newItem,
        checklist: sorted,
        message: 'Checklist item added.',
      });
    }

    // ── Toggle required on/off ────────────────────────────────────────────
    if (action === 'toggle_required' || action === 'set_required') {
      items = items.map((it) => {
        if (it.id === targetId) {
          const nextReq = is_required !== undefined ? Boolean(is_required) : !it.is_required;
          return { ...it, is_required: nextReq };
        }
        return it;
      });
      saveChecklist(items);
      const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
      return NextResponse.json({
        success: true,
        checklist: sorted,
        message: 'Required flag updated.',
      });
    }

    // ── Toggle active/inactive ─────────────────────────────────────────────
    if (action === 'toggle' || action === 'toggle_item') {
      items = items.map((it) => (it.id === targetId ? { ...it, is_active: !it.is_active } : it));
      saveChecklist(items);
      const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
      return NextResponse.json({
        success: true,
        checklist: sorted,
        message: 'Status updated.',
      });
    }

    // ── Delete item ───────────────────────────────────────────────────────
    if (action === 'delete' || action === 'delete_item') {
      items = items.filter((it) => it.id !== targetId);
      saveChecklist(items);
      const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
      return NextResponse.json({
        success: true,
        checklist: sorted,
        message: 'Item deleted.',
      });
    }

    // ── Reorder items (receives array of ids in new order) ────────────────
    if (action === 'reorder') {
      if (!Array.isArray(ordered_ids)) {
        return NextResponse.json({ success: false, error: 'ordered_ids must be an array' }, { status: 400 });
      }
      const idOrder = ordered_ids.map(Number);
      items = items.map((it) => {
        const newOrder = idOrder.indexOf(it.id);
        return newOrder !== -1 ? { ...it, sort_order: newOrder + 1 } : it;
      });
      saveChecklist(items);
      const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
      return NextResponse.json({
        success: true,
        checklist: sorted,
        message: 'Order saved.',
      });
    }

    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Operation failed.' },
      { status: 500 }
    );
  }
}
