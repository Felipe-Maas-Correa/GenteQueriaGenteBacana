/**
 * Roda sozinho antes do `npm run build` (prebuild).
 *
 * WhatsApp, Facebook e Google leem o HTML pronto, sem esperar o banco. Este
 * script busca as notícias publicadas e deixa tudo pronto para o build criar
 * uma página por notícia (título, resumo e foto próprios) e o sitemap:
 * - .published.json: dados públicos das notícias (sem o texto);
 * - public/compartilhar/{foto}.jpg: a capa em 1200x630, o tamanho dos cartões.
 *
 * Usa a mesma leitura anônima do site: rascunhos e textos pagos não entram.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import nextEnv from "@next/env"
import sharp from "sharp"

nextEnv.loadEnvConfig(process.cwd())

const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
const KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY
if (!PROJECT || !KEY) throw new Error("Faltam as variáveis NEXT_PUBLIC_FIREBASE_* em .env.local.")

const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`
const PHOTOS = join("public", "compartilhar")
const FIELDS = ["slug", "title", "excerpt", "author", "access", "image_url", "image_caption", "published_at", "updated_at"]

async function request(url, init) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`Banco respondeu ${response.status}: ${(await response.text()).slice(0, 200)}`)
  return response.json()
}

const value = (field) => field?.stringValue ?? field?.timestampValue ?? ""

async function listPublished() {
  const rows = await request(`${BASE}:runQuery?key=${KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "articles" }],
        select: { fields: FIELDS.map((fieldPath) => ({ fieldPath })) },
        where: {
          fieldFilter: { field: { fieldPath: "status" }, op: "EQUAL", value: { stringValue: "published" } },
        },
      },
    }),
  })
  const now = Date.now()
  return rows
    .filter((row) => row.document)
    .map(({ document }) => Object.fromEntries(FIELDS.map((key) => [key, value(document.fields?.[key])])))
    .filter((a) => /^[a-z0-9-]+$/.test(a.slug) && a.title)
    // Agendadas não podem aparecer antes da hora.
    .filter((a) => !a.published_at || Date.parse(a.published_at) <= now)
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
}

/** Capa em 1200x630 JPEG. Fotos nunca mudam depois de enviadas: baixa uma vez só. */
async function sharePhoto(imageUrl) {
  const id = imageUrl.match(/^\/api\/imagens\/([A-Za-z0-9]+)$/)?.[1]
  if (!id) return /^https:\/\//.test(imageUrl) ? imageUrl : ""
  const file = join(PHOTOS, `${id}.jpg`)
  if (!existsSync(file)) {
    const document = await request(`${BASE}/imagens/${id}?key=${KEY}`)
    await sharp(Buffer.from(document.fields.data.stringValue, "base64"))
      .rotate()
      .resize(1200, 630, { fit: "cover", position: "attention" })
      .jpeg({ quality: 80, mozjpeg: true })
      .toFile(file)
  }
  return `/compartilhar/${id}.jpg`
}

mkdirSync(PHOTOS, { recursive: true })
const articles = await listPublished()
for (const article of articles) {
  try {
    article.share_image = await sharePhoto(article.image_url)
  } catch (error) {
    // Uma foto com problema não pode impedir a publicação do site.
    console.warn(`Sem foto de compartilhamento em "${article.slug}": ${error.message}`)
    article.share_image = ""
  }
}

const inUse = new Set(articles.map((a) => a.share_image.split("/").pop()))
for (const file of readdirSync(PHOTOS)) if (!inUse.has(file)) rmSync(join(PHOTOS, file))

writeFileSync(".published.json", JSON.stringify(articles, null, 2))
console.log(`Compartilhamento: ${articles.length} notícia(s) prontas para o build.`)
