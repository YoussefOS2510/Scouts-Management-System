import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { getDriveClient } from '@/lib/google-auth';

export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 MB max

const ALLOWED_EXTENSIONS = new Set([
  'pdf',
  'ppt',
  'pptx',
  'doc',
  'docx',
  'mp4',
  'webm',
  'mov',
  'jpg',
  'jpeg',
  'png',
  'webp',
]);

const SCOUTIPEDIA_FOLDER_ID = process.env.GOOGLE_DRIVE_SCOUTIPEDIA_FOLDER_ID || '16J2dvQglurhedNtC6BdwOek6bNcLiAMn';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No file provided in request.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: 'File size exceeds maximum allowed limit of 100MB.' },
        { status: 400 }
      );
    }

    const originalName = file.name || 'unnamed_file';
    const ext = originalName.split('.').pop()?.toLowerCase() || '';

    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        {
          success: false,
          error: `File type .${ext} is not supported. Allowed formats: PDF, PPT, PPTX, DOC, DOCX, MP4, WEBM, MOV, Images.`,
        },
        { status: 400 }
      );
    }

    // Determine target local directory: public/uploads/scoutipedia (as local cache)
    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'scoutipedia');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    // Create safe unique filename
    const safeBaseName = originalName
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_\-\u0600-\u06FF]/g, '_')
      .slice(0, 50);
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const savedFileName = `${safeBaseName}_${uniqueSuffix}.${ext}`;
    const targetFilePath = path.join(uploadDir, savedFileName);

    // Write file buffer locally
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(targetFilePath, buffer);

    let finalFileUrl = `/uploads/scoutipedia/${savedFileName}`;
    let driveFileId: string | null = null;

    // Attempt direct upload to Google Drive root folder ("Scouts System")
    try {
      const driveClient = getDriveClient();
      if (driveClient && driveClient.drive) {
        const stream = Readable.from(buffer);
        const driveRes = await driveClient.drive.files.create({
          requestBody: {
            name: `${originalName}`,
            parents: [SCOUTIPEDIA_FOLDER_ID],
          },
          media: {
            mimeType: file.type || `application/${ext}`,
            body: stream,
          },
          fields: 'id, name, webViewLink, webContentLink',
          supportsAllDrives: true,
        });

        if (driveRes.data && driveRes.data.id) {
          driveFileId = driveRes.data.id;
          finalFileUrl = driveRes.data.webContentLink || driveRes.data.webViewLink || finalFileUrl;
        }
      }
    } catch (driveErr: any) {
      console.warn('[API /api/scoutipedia/upload-file] Google Drive sync note:', driveErr?.message);
    }

    return NextResponse.json({
      success: true,
      file_url: finalFileUrl,
      file_name: originalName,
      file_size_bytes: file.size,
      mime_type: file.type || `application/${ext}`,
      drive_file_id: driveFileId,
    });
  } catch (error: any) {
    console.error('[API /api/scoutipedia/upload-file POST] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'File upload failed.' },
      { status: 500 }
    );
  }
}
