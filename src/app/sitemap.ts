import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

/**
 * Only include canonical public URLs with accurate substantive `lastModified`
 * dates (W3C Datetime with UTC timezone). `<priority>` and `<changefreq>` are
 * omitted since Google ignores them.
 */
const PUBLIC_SITEMAP_ENTRIES: ReadonlyArray<{
  path: string;
  lastModified: string;
}> = [
  { path: "/login", lastModified: "2026-12-26T00:00:00.000Z" },
  { path: "/fonctionnalites", lastModified: "2026-12-26T00:00:00.000Z" },
  { path: "/faq", lastModified: "2026-12-26T00:00:00.000Z" },
  { path: "/a-propos", lastModified: "2026-12-26T00:00:00.000Z" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_SITEMAP_ENTRIES.map(({ path, lastModified }) => ({
    url: absoluteUrl(path),
    lastModified: new Date(lastModified),
  }));
}
