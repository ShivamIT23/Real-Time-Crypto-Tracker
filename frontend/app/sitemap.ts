import type { MetadataRoute } from "next";
import { MARKET_CATEGORIES, SITE_URL } from "@/lib/markets";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return MARKET_CATEGORIES.map((cat) => ({
    url: `${SITE_URL}${cat.href === "/" ? "" : cat.href}`,
    lastModified: now,
    changeFrequency: "always",
    priority: cat.href === "/" ? 1.0 : 0.9,
  }));
}
