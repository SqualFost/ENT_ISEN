import type { Metadata } from "next";

export const SITE_NAME = "ENT ISEN Méditerranée";
export const SITE_SHORT_NAME = "ENT ISEN";
export const OG_IMAGE_PATH = "/images/og-cover.png";
export const GITHUB_ENT_URL = "https://github.com/SqualFost/ENT_ISEN";
export const GITHUB_API_URL = "https://github.com/SqualFost/API_ISEN";
export const GITHUB_SQUALFOST_URL = "https://github.com/SqualFost";
export const GITHUB_NITROZER_URL = "https://github.com/Nitrozer";
export const INDEXNOW_KEY = "4f8e2c9a1b6d3e7f5a0c8d2e9b4f1a6c";

export const PUBLIC_SEO_PATHS = [
  "/login",
  "/fonctionnalites",
  "/faq",
  "/a-propos",
] as const;

const DEFAULT_SITE_URL = "https://ent-isen.vercel.app";
const OG_IMAGE_ALT =
  "ENT ISEN Méditerranée — Agenda, Notes, Simulateur ECTS et Annales";

export const SITE_DESCRIPTION =
  "Espace Numérique de Travail ISEN Méditerranée (campus de Toulon) : emploi du temps WebAurion, notes, simulateur ECTS, annales et absences.";

export const DEFAULT_KEYWORDS = [
  "ENT ISEN",
  "ENT ISEN Méditerranée",
  "WebAurion ISEN",
  "ISEN Toulon",
  "emploi du temps ISEN",
  "notes ISEN",
  "simulateur ECTS ISEN",
  "annales ISEN",
];

function normalizeSiteOrigin(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  const stripped = trimmed.replace(/\/+$/, "");
  const withProtocol = /^https?:\/\//i.test(stripped)
    ? stripped
    : `https://${stripped}`;

  try {
    return new URL(withProtocol).origin;
  } catch {
    return null;
  }
}

export function getSiteUrl(): string {
  const candidates = [
    process.env.APP_ORIGIN,
    process.env.NEXT_PUBLIC_APP_ORIGIN,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeSiteOrigin(candidate);
    if (normalized) {
      return normalized;
    }
  }

  return DEFAULT_SITE_URL;
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  const base = getSiteUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export interface PublicMetadataOptions {
  title: string;
  absoluteTitle?: string;
  description: string;
  path: string;
  keywords?: string[];
}

export function buildPublicMetadata(opts: PublicMetadataOptions): Metadata {
  const socialTitle = opts.absoluteTitle ?? opts.title;

  return {
    title: opts.absoluteTitle ? { absolute: opts.absoluteTitle } : opts.title,
    description: opts.description,
    ...(opts.keywords && opts.keywords.length > 0
      ? { keywords: opts.keywords }
      : {}),
    alternates: {
      canonical: opts.path,
    },
    robots: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      siteName: SITE_NAME,
      locale: "fr_FR",
      type: "website",
      url: opts.path,
      title: socialTitle,
      description: opts.description,
      images: [
        {
          url: OG_IMAGE_PATH,
          width: 1200,
          height: 630,
          alt: OG_IMAGE_ALT,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description: opts.description,
      images: [OG_IMAGE_PATH],
    },
  };
}

export function buildPrivateMetadata(
  title: string,
  description: string
): Metadata {
  return {
    title,
    description,
    robots: {
      index: false,
      follow: false,
    },
  };
}

export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildWebSiteJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    alternateName: [SITE_SHORT_NAME, "ENT ISEN Toulon"],
    url: getSiteUrl(),
    inLanguage: "fr-FR",
    description: SITE_DESCRIPTION,
  };
}

export function buildWebApplicationJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    alternateName: SITE_SHORT_NAME,
    url: getSiteUrl(),
    description: SITE_DESCRIPTION,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web, iOS, Android",
    inLanguage: "fr-FR",
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "EUR",
    },
    author: [
      {
        "@type": "Person",
        name: "SqualFost",
        url: GITHUB_SQUALFOST_URL,
      },
      {
        "@type": "Person",
        name: "Nitrozer",
        url: GITHUB_NITROZER_URL,
      },
    ],
    sameAs: [GITHUB_ENT_URL, GITHUB_API_URL],
    screenshot: absoluteUrl(OG_IMAGE_PATH),
    featureList: [
      "Emploi du temps WebAurion et export calendrier .ics",
      "Relevé de notes, calcul UE/ECTS et simulateur de moyenne",
      "Annales de partiels par cursus",
      "Suivi des absences et recherche globale",
      "Mode Démo et application web installable (PWA)",
    ],
  };
}

export function buildBreadcrumbJsonLd(
  items: { name: string; path: string }[]
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function buildFaqJsonLd(
  items: { question: string; answer: string }[]
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: "fr-FR",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildAboutPageJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: `À propos — ${SITE_NAME}`,
    url: absoluteUrl("/a-propos"),
    inLanguage: "fr-FR",
    mainEntity: {
      "@type": "Organization",
      name: SITE_NAME,
      url: getSiteUrl(),
      logo: absoluteUrl("/icons/icon-512x512.png"),
      sameAs: [GITHUB_ENT_URL, GITHUB_API_URL],
      member: [
        {
          "@type": "Person",
          name: "SqualFost",
          url: GITHUB_SQUALFOST_URL,
          sameAs: [GITHUB_SQUALFOST_URL],
        },
        {
          "@type": "Person",
          name: "Nitrozer",
          url: GITHUB_NITROZER_URL,
          sameAs: [GITHUB_NITROZER_URL],
        },
      ],
    },
  };
}
