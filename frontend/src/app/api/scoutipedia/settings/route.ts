import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export interface TabConfig {
  label: string;
  labelAr: string;
}

export interface TemplateFileConfig {
  file_url: string;
  file_name: string;
  file_size?: number;
  uploaded_at?: string;
}

let storedTabNames: Record<string, TabConfig> = {
  dashboard: { label: 'Dashboard', labelAr: 'لوحة التحكم' },
  pending: { label: 'Pending Review', labelAr: 'بانتظار المراجعة' },
  rotation: { label: 'Reviewer Rotation', labelAr: 'المناوبة الأسبوعية' },
  categories: { label: 'Categories', labelAr: 'التصنيفات' },
  videos: { label: 'Videos', labelAr: 'الفيديوهات' },
  pdfs: { label: 'PDFs & Presentations', labelAr: 'ملفات وعروض PDF/PPT' },
  guides: { label: 'Guides', labelAr: 'الأدلة' },
};

let storedTemplateFile: TemplateFileConfig | null = null;

export async function GET() {
  return NextResponse.json({
    success: true,
    tab_names: storedTabNames,
    template_file: storedTemplateFile,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { tab_names, template_file, action } = body;

    if (action === 'reset_template') {
      storedTemplateFile = null;
      return NextResponse.json({
        success: true,
        template_file: null,
        message: 'Template reset to default built-in template.',
      });
    }

    if (template_file !== undefined) {
      storedTemplateFile = template_file;
    }

    if (tab_names && typeof tab_names === 'object') {
      storedTabNames = {
        ...storedTabNames,
        ...tab_names,
      };
    }

    return NextResponse.json({
      success: true,
      tab_names: storedTabNames,
      template_file: storedTemplateFile,
      message: 'Settings updated successfully.',
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update settings.' },
      { status: 500 }
    );
  }
}
