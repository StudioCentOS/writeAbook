import type { Metadata, Viewport } from 'next';
import {
  Cormorant_Garamond,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import './globals.css';

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-cormorant',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#FAF9F5',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: {
    default: 'Laboratorio Editoriale — Il tuo libro, dalla voce al manoscritto',
    template: '%s — Laboratorio Editoriale',
  },
  description:
    'Assistente editoriale guidato in italiano: dalla prima idea, dettata a voce, al manoscritto impaginato e alla pubblicazione su Amazon KDP.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Il Mio Libro',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'Laboratorio Editoriale — Il tuo libro, dalla voce al manoscritto',
    description:
      'Assistente editoriale guidato in italiano: dalla prima idea al manoscritto e alla pubblicazione su Amazon KDP.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Laboratorio Editoriale — Il tuo libro, dalla voce al manoscritto',
    description:
      'Assistente editoriale guidato in italiano: dalla prima idea al manoscritto e alla pubblicazione su Amazon KDP.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="it"
      className={`${cormorant.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#FAF9F5] text-[#141413] font-sans antialiased selection:bg-[#CC785C]/20 selection:text-[#141413]"
      >
        {children}
      </body>
    </html>
  );
}
