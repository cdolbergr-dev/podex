import type { MetadataRoute } from "next";
import { localizePath } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/site";
import { sitemapChunk, sitemapIds } from "@/lib/sitemap-entries";

/**
 * Sitemaps of up to 10,000 addresses per language (lib/sitemap-entries.ts), listed by the index at
 * /sitemap.xml (app/sitemap.xml/route.ts). Language alternates are left out: every page
 * declares its hreflang versions in its own <head>, and listing them here tripled the size.
 */
export async function generateSitemaps() {
  return (await sitemapIds()).map((id) => ({ id }));
}

export default async function sitemap(props: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  const chunk = await sitemapChunk(await props.id);
  if (!chunk) return [];
  return chunk.entries.map(({ path, ...entry }) => ({ url: `${siteUrl}${localizePath(chunk.locale, path)}`, ...entry }));
}
