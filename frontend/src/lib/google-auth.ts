import fs from 'fs';
import path from 'path';
import { google } from 'googleapis';

const TOKENS_PATH = path.resolve('backend/google-oauth-tokens.json');
const SERVICE_ACCOUNT_PATH = process.env.GOOGLE_APPLICATION_CREDENTIALS || path.resolve('backend/service-account.json');

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/auth/callback/google';

export function getOAuth2Client() {
  return new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);
}

export function getGoogleAuthUrl(): string {
  const oauth2Client = getOAuth2Client();
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'select_account consent',
    scope: [
      'https://www.googleapis.com/auth/drive',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/userinfo.profile',
    ],
  });
}

export function saveOAuthTokens(tokens: any) {
  const dir = path.dirname(TOKENS_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(TOKENS_PATH, JSON.stringify(tokens, null, 2), 'utf8');

  // Also save to root backend path if different
  const rootBackendPath = path.resolve('../backend/google-oauth-tokens.json');
  try {
    if (fs.existsSync(path.dirname(rootBackendPath))) {
      fs.writeFileSync(rootBackendPath, JSON.stringify(tokens, null, 2), 'utf8');
    }
  } catch {
    // ignore
  }
}

export function clearOAuthTokens() {
  const paths = [
    TOKENS_PATH,
    path.resolve('../backend/google-oauth-tokens.json'),
    path.resolve('backend/google-oauth-tokens.json'),
    path.resolve('frontend/backend/google-oauth-tokens.json'),
  ];
  for (const p of paths) {
    try {
      if (fs.existsSync(p)) {
        fs.unlinkSync(p);
      }
    } catch {
      // ignore
    }
  }
}

export function loadOAuthTokens(): any | null {
  const candidatePaths = [
    TOKENS_PATH,
    path.resolve('../backend/google-oauth-tokens.json'),
    path.resolve('frontend/backend/google-oauth-tokens.json'),
  ];
  for (const p of candidatePaths) {
    try {
      if (fs.existsSync(p)) {
        const data = fs.readFileSync(p, 'utf8');
        return JSON.parse(data);
      }
    } catch {
      // ignore
    }
  }
  return null;
}

const DEFAULT_SERVICE_ACCOUNT: any = null;

export function getDriveClient() {
  // 1. Direct Backend user OAuth2 refresh token (uses youssefosamame@gmail.com quota: 5 TB!)
  const envRefreshToken =
    process.env.GOOGLE_DRIVE_REFRESH_TOKEN ||
    '';

  if (envRefreshToken) {
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials({ refresh_token: envRefreshToken });
    return {
      drive: google.drive({ version: 'v3', auth: oauth2Client }),
      authMode: 'oauth2' as const,
      email: 'youssefosamame@gmail.com',
    };
  }

  // 2. Stored OAuth2 tokens on backend disk fallback
  const tokens = loadOAuthTokens();
  if (tokens && tokens.refresh_token) {
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials(tokens);

    oauth2Client.on('tokens', (newTokens) => {
      saveOAuthTokens({ ...tokens, ...newTokens });
    });

    return {
      drive: google.drive({ version: 'v3', auth: oauth2Client }),
      authMode: 'oauth2' as const,
      email: tokens.email || 'youssefosamame@gmail.com',
    };
  }

  // 3. Permanent Service Account fallback (for shared drives or read operations)
  try {
    let serviceAccountCredentials: any = DEFAULT_SERVICE_ACCOUNT;
    if (process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
      try {
        serviceAccountCredentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY);
      } catch {}
    } else if (fs.existsSync(SERVICE_ACCOUNT_PATH)) {
      try {
        const fileContent = fs.readFileSync(SERVICE_ACCOUNT_PATH, 'utf8');
        serviceAccountCredentials = JSON.parse(fileContent);
      } catch {}
    }

    if (serviceAccountCredentials?.client_email && serviceAccountCredentials?.private_key) {
      const auth = new google.auth.GoogleAuth({
        credentials: {
          client_email: serviceAccountCredentials.client_email,
          private_key: serviceAccountCredentials.private_key,
        },
        scopes: ['https://www.googleapis.com/auth/drive'],
      });

      return {
        drive: google.drive({ version: 'v3', auth }),
        authMode: 'service_account' as const,
        email: serviceAccountCredentials.client_email,
      };
    }
  } catch (saErr) {
    console.warn('[GoogleAuth] Service Account init warning:', saErr);
  }

  throw new Error('No valid Google Drive credentials found');
}
