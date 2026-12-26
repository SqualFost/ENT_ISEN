import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  GITHUB_API_URL,
  GITHUB_ENT_URL,
  INDEXNOW_KEY,
  OG_IMAGE_PATH,
  PUBLIC_SEO_PATHS,
  SITE_NAME,
  SITE_SHORT_NAME,
  absoluteUrl,
  buildAboutPageJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildPrivateMetadata,
  buildPublicMetadata,
  buildWebApplicationJsonLd,
  buildWebSiteJsonLd,
  getSiteUrl,
  serializeJsonLd,
} from "../seo";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

const ENV_KEYS = [
  "APP_ORIGIN",
  "NEXT_PUBLIC_APP_ORIGIN",
  "VERCEL_PROJECT_PRODUCTION_URL",
  "VERCEL_URL",
] as const;

describe("SEO utilities (src/lib/seo.ts)", () => {
  const savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> =
    {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = savedEnv[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  describe("getSiteUrl & absoluteUrl", () => {
    it("falls back to https://ent-isen.vercel.app when no env vars are set", () => {
      expect(getSiteUrl()).toBe("https://ent-isen.vercel.app");
      expect(absoluteUrl("/login")).toBe("https://ent-isen.vercel.app/login");
    });

    it("respects env precedence APP_ORIGIN > NEXT_PUBLIC_APP_ORIGIN > VERCEL_PROJECT_PRODUCTION_URL > VERCEL_URL", () => {
      process.env.VERCEL_URL = "preview-ent.vercel.app";
      expect(getSiteUrl()).toBe("https://preview-ent.vercel.app");

      process.env.VERCEL_PROJECT_PRODUCTION_URL = "prod-ent.vercel.app/";
      expect(getSiteUrl()).toBe("https://prod-ent.vercel.app");

      process.env.NEXT_PUBLIC_APP_ORIGIN = "ent-public.isen.fr///";
      expect(getSiteUrl()).toBe("https://ent-public.isen.fr");

      process.env.APP_ORIGIN = "https://ent.isen-med.fr/";
      expect(getSiteUrl()).toBe("https://ent.isen-med.fr");
    });

    it("preserves explicit http:// origin for local development and skips invalid values", () => {
      process.env.APP_ORIGIN = "http://localhost:3000/";
      expect(getSiteUrl()).toBe("http://localhost:3000");

      process.env.APP_ORIGIN = "   ";
      process.env.NEXT_PUBLIC_APP_ORIGIN = "http://[invalid";
      process.env.VERCEL_URL = "valid.vercel.app";
      expect(getSiteUrl()).toBe("https://valid.vercel.app");
    });

    it("normalizes relative paths and preserves already-absolute URLs in absoluteUrl", () => {
      process.env.APP_ORIGIN = "https://ent.isen.fr/";
      expect(absoluteUrl("/sitemap.xml")).toBe("https://ent.isen.fr/sitemap.xml");
      expect(absoluteUrl("faq")).toBe("https://ent.isen.fr/faq");
      expect(absoluteUrl("https://github.com/SqualFost/ENT_ISEN")).toBe(
        "https://github.com/SqualFost/ENT_ISEN"
      );
    });
  });

  describe("buildPublicMetadata", () => {
    it("builds complete indexable metadata with absoluteTitle, canonical, OG and Twitter cards", () => {
      const meta = buildPublicMetadata({
        title: "Fonctionnalités",
        absoluteTitle:
          "Fonctionnalités — ENT ISEN Méditerranée (Agenda & Notes)",
        description:
          "Découvrez l'agenda WebAurion, l'export .ics, le simulateur ECTS et les annales de l'ENT ISEN Méditerranée.",
        path: "/fonctionnalites",
        keywords: ["ENT ISEN", "simulateur ECTS"],
      });

      expect(meta.title).toEqual({
        absolute: "Fonctionnalités — ENT ISEN Méditerranée (Agenda & Notes)",
      });
      expect(meta.alternates).toEqual({ canonical: "/fonctionnalites" });
      expect(meta.keywords).toEqual(["ENT ISEN", "simulateur ECTS"]);
      expect(meta.robots).toEqual({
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
      });
      expect(meta.openGraph).toMatchObject({
        siteName: SITE_NAME,
        locale: "fr_FR",
        type: "website",
        url: "/fonctionnalites",
        title: "Fonctionnalités — ENT ISEN Méditerranée (Agenda & Notes)",
        images: [
          {
            url: OG_IMAGE_PATH,
            width: 1200,
            height: 630,
          },
        ],
      });
      expect(meta.twitter).toMatchObject({
        card: "summary_large_image",
        title: "Fonctionnalités — ENT ISEN Méditerranée (Agenda & Notes)",
        images: [OG_IMAGE_PATH],
      });
    });

    it("falls back to plain title when absoluteTitle is omitted", () => {
      const meta = buildPublicMetadata({
        title: "FAQ",
        description: "Réponses aux questions fréquentes sur l'ENT ISEN.",
        path: "/faq",
      });

      expect(meta.title).toBe("FAQ");
      expect(meta.keywords).toBeUndefined();
      expect(meta.openGraph?.title).toBe("FAQ");
      expect(meta.twitter?.title).toBe("FAQ");
    });
  });

  describe("buildPrivateMetadata", () => {
    it("marks private authenticated routes as noindex and nofollow", () => {
      const meta = buildPrivateMetadata(
        "Agenda",
        "Emploi du temps WebAurion personnel."
      );

      expect(meta).toEqual({
        title: "Agenda",
        description: "Emploi du temps WebAurion personnel.",
        robots: {
          index: false,
          follow: false,
        },
      });
    });
  });

  describe("JSON-LD builders & XSS escaping", () => {
    it("escapes < as \\u003c in serializeJsonLd to prevent </script> injection while preserving valid JSON", () => {
      const payload = {
        "@context": "https://schema.org",
        "@type": "Thing",
        name: "Test </script><script>alert('xss')</script>",
      };

      const serialized = serializeJsonLd(payload);
      expect(serialized).not.toContain("</script>");
      expect(serialized).not.toContain("<");
      expect(serialized).toContain("\\u003c/script>");
      expect(JSON.parse(serialized)).toEqual(payload);
    });

    it("builds valid WebSite JSON-LD", () => {
      process.env.APP_ORIGIN = "https://ent.isen.fr";
      const data = buildWebSiteJsonLd();

      expect(data["@context"]).toBe("https://schema.org");
      expect(data["@type"]).toBe("WebSite");
      expect(data.name).toBe(SITE_NAME);
      expect(data.url).toBe("https://ent.isen.fr");
      expect(data.inLanguage).toBe("fr-FR");
    });

    it("builds valid WebApplication JSON-LD", () => {
      process.env.APP_ORIGIN = "https://ent.isen.fr";
      const data = buildWebApplicationJsonLd();

      expect(data["@context"]).toBe("https://schema.org");
      expect(data["@type"]).toBe("WebApplication");
      expect(data.name).toBe(SITE_NAME);
      expect(data.alternateName).toBe(SITE_SHORT_NAME);
      expect(data.applicationCategory).toBe("EducationalApplication");
      expect(data.operatingSystem).toBe("Web, iOS, Android");
      expect(data.isAccessibleForFree).toBe(true);
      expect(data.inLanguage).toBe("fr-FR");
      expect(data.url).toBe("https://ent.isen.fr");
      expect(data.author).toEqual([
        {
          "@type": "Person",
          name: "SqualFost",
          url: "https://github.com/SqualFost",
        },
        {
          "@type": "Person",
          name: "Nitrozer",
          url: "https://github.com/Nitrozer",
        },
      ]);
      expect(data.sameAs).toEqual([GITHUB_ENT_URL, GITHUB_API_URL]);
    });

    it("builds 1-indexed BreadcrumbList JSON-LD with absolute item URLs", () => {
      process.env.APP_ORIGIN = "https://ent.isen.fr";
      const data = buildBreadcrumbJsonLd([
        { name: "Accueil", path: "/login" },
        { name: "FAQ", path: "/faq" },
      ]);

      expect(data).toEqual({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Accueil",
            item: "https://ent.isen.fr/login",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "FAQ",
            item: "https://ent.isen.fr/faq",
          },
        ],
      });
    });

    it("builds valid FAQPage JSON-LD", () => {
      const data = buildFaqJsonLd([
        {
          question: "Mon mot de passe est-il stocké ?",
          answer: "Non, jamais.",
        },
      ]);

      expect(data).toEqual({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        inLanguage: "fr-FR",
        mainEntity: [
          {
            "@type": "Question",
            name: "Mon mot de passe est-il stocké ?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Non, jamais.",
            },
          },
        ],
      });
    });
  });

  describe("robots() and sitemap()", () => {
    it("allows search & AI search bots, keeps private noindex routes crawlable, disallows /api/, and references sitemap.xml", () => {
      process.env.APP_ORIGIN = "https://ent.isen.fr";
      const result = robots();
      const rules = Array.isArray(result.rules) ? result.rules : [result.rules];

      const agents = rules.map((r) => r.userAgent);
      expect(agents).toEqual([
        "*",
        "Googlebot",
        "Bingbot",
        "OAI-SearchBot",
        "PerplexityBot",
        "Claude-SearchBot",
      ]);

      for (const rule of rules) {
        expect(rule.allow).toBe("/");
        expect(rule.disallow).toBe("/api/");
      }

      expect(result.sitemap).toBe("https://ent.isen.fr/sitemap.xml");
    });

    it("includes only public routes in sitemap with substantive UTC lastModified and no ignored fields", () => {
      process.env.APP_ORIGIN = "https://ent.isen.fr";
      const entries = sitemap();

      expect(entries.map((entry) => entry.url)).toEqual(
        PUBLIC_SEO_PATHS.map((p) => `https://ent.isen.fr${p}`)
      );

      for (const entry of entries) {
        expect(entry.lastModified).toBeInstanceOf(Date);
        expect(entry.priority).toBeUndefined();
        expect(entry.changeFrequency).toBeUndefined();
      }
    });

    it("builds valid AboutPage + Organization entity JSON-LD and exposes a valid IndexNow key", () => {
      process.env.APP_ORIGIN = "https://ent.isen.fr";
      const about = buildAboutPageJsonLd();
      expect(about["@type"]).toBe("AboutPage");
      expect(about.url).toBe("https://ent.isen.fr/a-propos");
      expect(about.mainEntity).toMatchObject({
        "@type": "Organization",
        name: SITE_NAME,
        sameAs: [GITHUB_ENT_URL, GITHUB_API_URL],
      });
      expect(INDEXNOW_KEY).toMatch(/^[a-f0-9]{32}$/);
    });
  });
});
