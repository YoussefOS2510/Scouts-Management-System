import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { Noto_Sans_Arabic, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { LanguageProvider } from '../lib/LanguageContext';
import { AuthProvider } from '../lib/AuthContext';
import { ToastProvider } from '../lib/ToastContext';
import { GoogleWorkspaceLayout } from '../components/GoogleWorkspaceLayout';

const notoSansArabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  variable: '--font-arabic',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  weight: ['400', '500', '600'],
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['400', '500', '700'],
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F8FAFD' },
    { media: '(prefers-color-scheme: dark)', color: '#0B0F17' },
  ],
};

export const metadata: Metadata = {
  title: 'SMSR | St. Mary Scouts Rehab - كشافة السيدة العذراء بالرحاب',
  description: 'SMSR (St. Mary Scouts Rehab) - المجموعة الكشفية البحرية بكنيسة السيدة العذراء بالرحاب. منظومة إدارة شؤون الكشافة والحضور والعهدة وأرشيف الوسائط.',
  icons: {
    icon: '/smsr-logo.jpg',
    apple: '/smsr-logo.jpg',
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const savedTheme = cookieStore.get('scouts_theme')?.value;
  const initialTheme: 'light' | 'dark' = savedTheme === 'dark' ? 'dark' : 'light';
  const savedLang = cookieStore.get('scouts_language')?.value;
  const initialLang: 'ar' | 'en' = savedLang === 'ar' ? 'ar' : 'en';
  const initialDir = initialLang === 'ar' ? 'rtl' : 'ltr';

  return (
    <html
      lang={initialLang}
      dir={initialDir}
      className={`${initialTheme === 'dark' ? 'dark ' : ''}${notoSansArabic.variable} ${inter.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen app-canvas text-[#0F172A] dark:text-[#F1F5F9] font-sans antialiased selection:bg-sky-500/20 selection:text-sky-700 dark:selection:text-sky-300">
        <LanguageProvider initialLanguage={initialLang}>
          <ToastProvider>
            <AuthProvider>
              <GoogleWorkspaceLayout initialTheme={initialTheme}>
                {children}
              </GoogleWorkspaceLayout>
            </AuthProvider>
          </ToastProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}

