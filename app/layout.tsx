import type { Metadata } from 'next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { ThemeProvider } from '@/components/ThemeProvider';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: {
    template: '%s | Teatrando',
    default: 'Teatrando — Vive la Escena',
  },
  description: 'Plataforma SaaS de boletería y gestión teatral. Explora carteleras, selecciona butacas y compra tickets en línea.',
  keywords: ['teatro', 'boletos', 'cartelera', 'Venezuela', 'teatro caracas'],
  icons: {
    icon: '/logo.png',
    shortcut: '/logo.png',
    apple: '/logo.png',
  },
  openGraph: {
    siteName: 'Teatrando',
    type: 'website',
    images: [{ url: '/logo.png', width: 512, height: 512, alt: 'Teatrando' }],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="es"
      data-tema="oscuro"
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500&family=Outfit:wght@700;800&family=Plus+Jakarta+Sans:wght@700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <ThemeProvider>
          {children}
        </ThemeProvider>
        <SpeedInsights />
      </body>
    </html>
  );
}
