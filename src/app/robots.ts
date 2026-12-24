import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/login", "/fonctionnalites", "/faq", "/a-propos"],
        disallow: [
          "/api/",
          "/agenda",
          "/notes",
          "/absences",
          "/annales",
          "/profil",
        ],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
