import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

// Font auto-ospitati: la build non dipende piu' da Google Fonts, che dal
// container Docker risponde solo in legacy (ttf) e fa piantare il loader.
const cormorant = localFont({
  src: [
    { path: '../public/fonts/cormorant-garamond-400-latin.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/cormorant-garamond-500-latin.woff2', weight: '500', style: 'normal' },
    { path: '../public/fonts/cormorant-garamond-600-latin.woff2', weight: '600', style: 'normal' },
    { path: '../public/fonts/cormorant-garamond-700-latin.woff2', weight: '700', style: 'normal' },
    { path: '../public/fonts/cormorant-garamond-italic-400-latin.woff2', weight: '400', style: 'italic' },
    { path: '../public/fonts/cormorant-garamond-italic-500-latin.woff2', weight: '500', style: 'italic' },
  ],
  variable: '--font-cormorant',
  display: 'swap',
});

const plusJakarta = localFont({
  src: [
    { path: '../public/fonts/plus-jakarta-sans-400-latin.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/plus-jakarta-sans-500-latin.woff2', weight: '500', style: 'normal' },
    { path: '../public/fonts/plus-jakarta-sans-600-latin.woff2', weight: '600', style: 'normal' },
    { path: '../public/fonts/plus-jakarta-sans-700-latin.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrainsMono = localFont({
  src: [
    { path: '../public/fonts/jetbrains-mono-400-latin.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/jetbrains-mono-500-latin.woff2', weight: '500', style: 'normal' },
  ],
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
