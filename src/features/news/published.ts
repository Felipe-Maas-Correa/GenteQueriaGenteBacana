import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Notícias publicadas na hora do build (só no build, nunca no navegador).
 * O arquivo é criado por scripts/fetch-published.mjs, antes do `next build`.
 */
export type PublishedArticle = {
  slug: string
  title: string
  excerpt: string
  author: string
  access: string
  image_caption: string
  published_at: string
  updated_at: string
  /** Capa em 1200x630 (/compartilhar/…jpg), endereço externo ou "". */
  share_image: string
}

let cached: PublishedArticle[] | null = null

export function publishedAtBuild(): PublishedArticle[] {
  if (cached) return cached
  const file = join(process.cwd(), ".published.json")
  cached = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as PublishedArticle[]) : []
  return cached
}

/** Notícias fictícias do painel ("teste-…") não vão para o Google. */
export const isTestSlug = (slug: string) => slug.startsWith("teste-")
