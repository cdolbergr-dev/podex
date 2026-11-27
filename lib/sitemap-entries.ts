import type { MetadataRoute } from "next";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { setPath } from "@/lib/set-path";
import { getSitemapCollections } from "@/lib/tcg/collections";
import { getAllCardIds, getSitemapSets } from "@/lib/tcg/service";

type Entry = Pick<MetadataRoute.Sitemap[number], "changeFrequency" | "priority"> & { path: string };

/**
 * Addresses per sitemap file. Google accepts 50,000, but every file must also stay well under
 * Vercel's 4.5 MB function response limit: a 10 MB file was served from the CDN cache when warm,
 * and failed with a 4xx whenever Googlebot reached a region where it had to be rendered.
 * 10,000 plain entries come to about 1.3 MB.
 */
const URLS_PER_SITEMAP = 10_000;

/** Every page in the catalog, as an unprefixed (English) path. */
export async function sitemapEntries(): Promise<Entry[]> {
  // Catalog unavailable (e.g. no database at build time): still list the static pages.
  const [sets, cardIds, collections] = await Promise.all([
    getSitemapSets().catch(() => []),
    getAllCardIds().catch(() => []),
    getSitemapCollections().catch(() => ({ pokemon: [], artists: [] })),
  ]);

  return [
    { path: "/", changeFrequency: "daily", priority: 1 },
    { path: "/sets", changeFrequency: "weekly", priority: 0.8 },
    { path: "/pokemon", changeFrequency: "weekly", priority: 0.8 },
    { path: "/artists", changeFrequency: "weekly", priority: 0.6 },
    { path: "/scan", changeFrequency: "monthly", priority: 0.5 },
    { path: "/privacy", changeFrequency: "yearly", priority: 0.2 },
    ...collections.pokemon.map((slug): Entry => ({ path: `/pokemon/${slug}`, changeFrequency: "weekly", priority: 0.7 })),
    ...collections.artists.map((slug): Entry => ({ path: `/artists/${slug}`, changeFrequency: "monthly", priority: 0.5 })),
    ...sets.map((set): Entry => ({ path: setPath(set), changeFrequency: "weekly", priority: 0.7 })),
    ...cardIds.map((id): Entry => ({ path: `/cards/${encodeURIComponent(id)}`, changeFrequency: "monthly", priority: 0.5 })),
  ];
}

/** Sitemap ids such as "en-0", "da-2": one series of files per language. */
export async function sitemapIds(): Promise<string[]> {
  const chunks = Math.max(1, Math.ceil((await sitemapEntries()).length / URLS_PER_SITEMAP));
  return LOCALES.flatMap((locale) => Array.from({ length: chunks }, (_, chunk) => `${locale}-${chunk}`));
}

/** The locale and the slice of entries a sitemap id covers (null for an unknown id). */
export async function sitemapChunk(id: string): Promise<{ locale: Locale; entries: Entry[] } | null> {
  const match = /^([a-z]{2})-(\d+)$/.exec(id);
  const locale = LOCALES.find((each) => each === match?.[1]);
  if (!match || !locale) return null;
  const start = Number(match[2]) * URLS_PER_SITEMAP;
  return { locale, entries: (await sitemapEntries()).slice(start, start + URLS_PER_SITEMAP) };
}
