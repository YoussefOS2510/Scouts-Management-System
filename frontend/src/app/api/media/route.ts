import { NextRequest, NextResponse } from 'next/server';
import { GET as getFolders, POST as createFolder } from './folders/route';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  return getFolders(request);
}

export async function POST(request: NextRequest) {
  return createFolder(request);
}
