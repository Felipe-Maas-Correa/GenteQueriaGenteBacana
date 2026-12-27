/**
 * Endereço do site publicado. Trocou de domínio? Mude aqui (ou defina
 * NEXT_PUBLIC_SITE_URL com https). O localhost do .env.local não vale no build:
 * os links de compartilhar e o sitemap precisam do endereço de verdade.
 */
const PRODUCTION_URL = "https://gentequeridagentebanca.web.app"
const envUrl = process.env.NEXT_PUBLIC_SITE_URL ?? ""

/**
 * Informações institucionais do portal.
 *
 * As editorias (menu do site) ficam no banco e são geridas no painel, em
 * Redação › Editorias. Dados de contato, endereço e redes sociais ainda não
 * foram informados — por isso não aparecem no site.
 */
export const siteConfig = {
  name: "Gente Querida, Gente Bacana",
  shortName: "Gente Querida",
  description:
    "Portal de jornalismo regional: notícias, histórias e serviços da nossa comunidade.",
  locale: "pt-BR",
  url: process.env.NODE_ENV === "production"
      ? envUrl.startsWith("https://")
        ? envUrl
        : PRODUCTION_URL
      : envUrl || "http://localhost:3000",
} as const
