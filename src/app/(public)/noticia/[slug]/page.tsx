import type { Metadata } from "next"

import { ArticleReader } from "@/features/news/components/public-views"
import { isTestSlug, publishedAtBuild } from "@/features/news/published"
import { routes } from "@/lib/routes"
import { siteConfig } from "@/lib/site"

/**
 * /noticia/{slug}: o endereço de compartilhar. O HTML já sai do build com o
 * título, o resumo e a foto da notícia, que é o que WhatsApp e Google leem.
 *
 * Notícia publicada depois do último build ainda não tem página pronta: o
 * firebase.json entrega /noticia no lugar, e ela abre normalmente.
 */
export const dynamicParams = false

export function generateStaticParams() {
  const slugs = publishedAtBuild().map(({ slug }) => ({ slug }))
  // A exportação estática exige pelo menos uma página.
  return slugs.length ? slugs : [{ slug: "nenhuma" }]
}

const find = (slug: string) => publishedAtBuild().find((article) => article.slug === slug)

export async function generateMetadata({ params }: PageProps<"/noticia/[slug]">): Promise<Metadata> {
  const { slug } = await params
  const article = find(slug)
  if (!article) return { robots: { index: false } }
  const url = routes.shareArticle(slug)
  const description = article.excerpt || siteConfig.description
  const images = article.share_image
    ? [
        article.share_image.startsWith("/")
          ? { url: article.share_image, width: 1200, height: 630, alt: article.image_caption || article.title }
          : { url: article.share_image },
      ]
    : undefined
  return {
    title: article.title,
    description,
    alternates: { canonical: url },
    robots: isTestSlug(slug) ? { index: false } : undefined,
    openGraph: {
      type: "article",
      locale: "pt_BR",
      siteName: siteConfig.name,
      url,
      title: article.title,
      description,
      images,
      publishedTime: article.published_at || undefined,
      modifiedTime: article.updated_at || undefined,
      authors: article.author ? [article.author] : undefined,
    },
    twitter: { card: images ? "summary_large_image" : "summary", title: article.title, description, images },
  }
}

/** Ficha da notícia no formato que o Google Notícias entende (schema.org). */
function newsData(slug: string) {
  const article = find(slug)
  if (!article) return null
  const absolute = (path: string) => new URL(path, siteConfig.url).href
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: article.excerpt || undefined,
    image: article.share_image ? [absolute(article.share_image)] : undefined,
    datePublished: article.published_at || undefined,
    dateModified: article.updated_at || article.published_at || undefined,
    author: article.author ? [{ "@type": "Person", name: article.author }] : undefined,
    publisher: { "@type": "NewsMediaOrganization", name: siteConfig.name, url: siteConfig.url },
    mainEntityOfPage: absolute(routes.shareArticle(slug)),
    isAccessibleForFree: article.access !== "partial" && article.access !== "subscribers",
  }
}

export default async function SharedArticlePage({ params }: PageProps<"/noticia/[slug]">) {
  const { slug } = await params
  const data = newsData(slug)
  return (
    <>
      {data ? (
        <script
          type="application/ld+json"
          // "<" escapado: um título nunca consegue fechar a tag e virar HTML.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
        />
      ) : null}
      <ArticleReader key={slug} slug={slug} />
    </>
  )
}
