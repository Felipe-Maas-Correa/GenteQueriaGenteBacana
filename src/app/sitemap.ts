import type { MetadataRoute } from "next"

import { isTestSlug, publishedAtBuild } from "@/features/news/published"
import { routes } from "@/lib/routes"
import { siteConfig } from "@/lib/site"

export const dynamic = "force-static"

/** /sitemap.xml: a lista de páginas que o Google usa para achar as notícias. */
export default function sitemap(): MetadataRoute.Sitemap {
  const absolute = (path: string) => new URL(path, siteConfig.url).href
  return [
    { url: absolute("/"), changeFrequency: "hourly", priority: 1 },
    { url: absolute("/noticias"), changeFrequency: "hourly", priority: 0.8 },
    { url: absolute("/edicoes"), changeFrequency: "weekly", priority: 0.6 },
    ...publishedAtBuild()
      .filter((article) => !isTestSlug(article.slug))
      .map((article) => ({
        url: absolute(routes.shareArticle(article.slug)),
        lastModified: article.updated_at || article.published_at || undefined,
      })),
  ]
}
