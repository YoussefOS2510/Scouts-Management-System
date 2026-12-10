import { NextResponse } from 'next/server';

export async function GET() {
  const serviceAccount = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || null;
  const hasOAuthToken = Boolean(process.env.GOOGLE_DRIVE_REFRESH_TOKEN);
  const hasServiceAccount = Boolean(
    process.env.GOOGLE_SERVICE_ACCOUNT_KEY ||
      process.env.GOOGLE_SERVICE_ACCOUNT_JSON ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS
  );
  return NextResponse.json({
    isConnected: hasOAuthToken || hasServiceAccount,
    provider: 'Google Drive Enterprise Cloud Storage',
    serviceAccount,
  });
}
