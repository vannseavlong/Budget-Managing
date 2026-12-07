import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { SWRConfig } from 'swr';
import { ThemeProvider } from '@/components/providers/theme-provider';
import { AuthProvider } from '@/contexts/AuthContext';
import { InstallPwaBanner } from '@/components/common/InstallPwaBanner';
import { Toaster } from '@/components/ui/toaster';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'MMS - Money Management System',
  description:
    'Comprehensive budget management and financial tracking system with Telegram integration',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/images/MMS-Logo.png', sizes: '32x32', type: 'image/png' },
      { url: '/images/MMS-Logo.png', sizes: '16x16', type: 'image/png' },
    ],
    shortcut: '/images/MMS-Logo.png',
    apple: '/images/MMS-Logo.png',
  },
  openGraph: {
    title: 'MMS - Money Management System',
    description:
      'Comprehensive budget management and financial tracking system',
    images: ['/images/MMS-Logo.png'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Lets content use the full screen on notched phones; the app shell pads
  // with env(safe-area-inset-*) where it needs to.
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        suppressHydrationWarning={true}
      >
        <ThemeProvider defaultTheme="system">
          <SWRConfig
            value={{
              // Every read here goes through to the Google Sheets API,
              // which has real per-user quota — avoid the two biggest
              // sources of "invisible" refetches: revalidating whenever
              // the tab regains focus, and duplicate requests for the
              // same data fired within a short window of each other
              // (e.g. navigating between pages that share a resource).
              revalidateOnFocus: false,
              dedupingInterval: 30_000,
              // GETs already retry transient failures inside the HTTP
              // client; cap SWR's own background retries on top of that.
              errorRetryCount: 2,
            }}
          >
            <AuthProvider>{children}</AuthProvider>
            <InstallPwaBanner />
            <Toaster />
          </SWRConfig>
        </ThemeProvider>
      </body>
    </html>
  );
}
