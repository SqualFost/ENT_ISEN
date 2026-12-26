import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

const SEARCH_CRAWLERS = [
  "*",
  "Googlebot",
  "Bingbot",
  "OAI-SearchBot",
  "PerplexityBot",
  "Claude-SearchBot",
];

/**
 * Private app routes (/agenda, /notes, /absences, /annales, /profil) are
 * intentionally NOT disallowed here so crawlers can read their `noindex`
 * directive (blocking a `noindex` URL in robots.txt prevents crawlers from
 * seeing the directive). Only `/api/` is disallowed.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: SEARCH_CRAWLERS.map((userAgent) => ({
      userAgent,
      allow: "/",
      disallow: "/api/",
    })),
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
