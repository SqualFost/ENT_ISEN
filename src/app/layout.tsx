import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";
import { Analytics } from "@vercel/analytics/next";
import {
  DEFAULT_KEYWORDS,
  OG_IMAGE_PATH,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_SHORT_NAME,
  buildWebApplicationJsonLd,
  buildWebSiteJsonLd,
  getSiteUrl,
  serializeJsonLd,
} from "@/lib/seo";
import "./globals.css";

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F2F7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const DEFAULT_TITLE = "ENT ISEN Méditerranée — Agenda, Notes & Annales";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: DEFAULT_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [
    { name: "SqualFost", url: "https://github.com/SqualFost" },
    { name: "Nitrozer", url: "https://github.com/Nitrozer" },
  ],
  creator: "SqualFost & Nitrozer",
  verification: {
    google:
      process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() ||
      "GL87IDF2xAWaUpw_dq2MT6mJPa7ArkWV6MKTb1qdnx4",
  },
  keywords: DEFAULT_KEYWORDS,
  robots: {
    index: false,
    follow: true,
  },
  openGraph: {
    siteName: SITE_NAME,
    locale: "fr_FR",
    type: "website",
    title: DEFAULT_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: OG_IMAGE_PATH,
        width: 1200,
        height: 630,
        alt: "ENT ISEN Méditerranée — Agenda, Notes, Simulateur ECTS et Annales",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE_PATH],
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: SITE_SHORT_NAME,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('isen_theme');
    var theme = stored === 'light' || stored === 'dark' ? stored : 'system';
    var colorScheme = theme === 'system' ? 'light dark' : theme;
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', colorScheme);
    }
    var isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.dataset.theme = theme;
  } catch (e) {}
})();
`;

function getApiPreconnectOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_ISEN_API_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const apiOrigin = getApiPreconnectOrigin();
  const webSiteJsonLd = serializeJsonLd(buildWebSiteJsonLd());
  const webApplicationJsonLd = serializeJsonLd(buildWebApplicationJsonLd());

  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <meta name="text-scale" content="scale" />
        {apiOrigin && <link rel="preconnect" href={apiOrigin} />}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: webSiteJsonLd }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: webApplicationJsonLd }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
