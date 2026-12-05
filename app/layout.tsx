import type { Metadata } from 'next';
import { Fraunces, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-fraunces',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Laboratorio Editoriale — Il tuo libro, dalla voce al manoscritto',
    template: '%s — Laboratorio Editoriale',
  },
  description:
    'Assistente editoriale guidato in italiano: dalla prima idea, dettata a voce, al manoscritto impaginato e alla pubblicazione su Amazon KDP.',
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
    <html lang="it" className={`${fraunces.variable} ${plusJakarta.variable}`}>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#FAF8F4] text-[#1C1917] font-sans antialiased selection:bg-[#1E3A8A]/15 selection:text-[#1E3A8A]"
      >
        {children}
      </body>
    </html>
  );
}
