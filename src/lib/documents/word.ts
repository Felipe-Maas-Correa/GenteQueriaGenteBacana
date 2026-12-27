/**
 * Leitura de arquivos do Word (.docx) no navegador, para virar notícia.
 *
 * O texto, os negritos, as listas, os links e as fotos são aproveitados; a
 * aparência (fonte, cor, colunas) fica de fora, porque quem define isso é o
 * site. O arquivo não sai do computador: só as fotos são enviadas depois.
 */
export const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
export const WORD_ACCEPT = `.docx,.doc,${DOCX_TYPE},application/msword`
const MAX_BYTES = 25 * 1024 * 1024

export type WordArticle = {
  /** Título do documento ("" quando não dá para saber). */
  title: string
  /** Subtítulo, só quando o Word usa o estilo "Subtítulo". */
  excerpt: string
  /** HTML do editor; cada foto aparece como src="word-foto-N". */
  html: string
  photos: { placeholder: string; file: File }[]
  /** O que o jornalista precisa conferir. */
  notes: string[]
}

/** Mensagem de erro, ou null se o arquivo pode ser lido. */
export function checkWordFile(file: File): string | null {
  if (/\.doc$/i.test(file.name)) {
    return "Este é o formato antigo do Word (.doc). Abra no Word, use Arquivo › Salvar como › Documento do Word (.docx) e envie de novo."
  }
  if (!/\.docx$/i.test(file.name)) return "Escolha um arquivo do Word (.docx)."
  if (file.size > MAX_BYTES) return "O arquivo é grande demais (máximo de 25 MB)."
  return null
}

const text = (element: Element) => (element.textContent ?? "").replace(/\s+/g, " ").trim()

/** Troca a etiqueta mantendo o conteúdo (h1 → h2, por exemplo). */
function rename(element: Element, tag: string): Element {
  const next = element.ownerDocument.createElement(tag)
  next.append(...Array.from(element.childNodes))
  element.replaceWith(next)
  return next
}

/** Parágrafo curto todo em negrito: é assim que se faz intertítulo no Word. */
function isBoldHeading(paragraph: Element): boolean {
  const content = text(paragraph)
  if (content.length < 3 || content.length > 90 || /[.:;,!]$/.test(content)) return false
  const bold = Array.from(paragraph.querySelectorAll("strong")).map(text).join("")
  return bold.replace(/\s/g, "").length === content.replace(/\s/g, "").length
}

export async function readWordArticle(file: File): Promise<WordArticle> {
  const { default: mammoth } = await import("mammoth")
  const photos: WordArticle["photos"] = []
  const notes: string[] = []
  let unreadable = 0

  const { value } = await mammoth.convertToHtml(
    { arrayBuffer: await file.arrayBuffer() },
    {
      styleMap: [
        "u => u",
        "strike => s",
        // O Word guarda o nome em inglês mesmo em português; outros programas não.
        "p[style-name='Title'] => h1.titulo:fresh",
        "p[style-name='Título'] => h1.titulo:fresh",
        "p[style-name='Subtitle'] => p.subtitulo:fresh",
        "p[style-name='Subtítulo'] => p.subtitulo:fresh",
        "p[style-name='Quote'] => blockquote > p:fresh",
        "p[style-name='Intense Quote'] => blockquote > p:fresh",
      ],
      convertImage: mammoth.images.imgElement(async (image) => {
        // EMF/WMF (gráficos do Office) não abrem no navegador.
        if (!/^image\/(jpeg|png|gif|webp|bmp)$/.test(image.contentType)) {
          unreadable++
          return { src: "" }
        }
        const bytes = await image.readAsArrayBuffer()
        const placeholder = `word-foto-${photos.length + 1}`
        photos.push({ placeholder, file: new File([bytes], placeholder, { type: image.contentType }) })
        return { src: placeholder }
      }),
    }
  )

  const root = new DOMParser().parseFromString(value, "text/html").body

  // Fotos: no editor elas são blocos próprios, nunca dentro do parágrafo.
  root.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src")
    if (!src) return img.remove()
    const clean = root.ownerDocument.createElement("img")
    clean.setAttribute("src", src)
    let top: Element = img
    while (top.parentElement && top.parentElement !== root) top = top.parentElement
    if (top === img) return img.replaceWith(clean)
    top.before(clean)
    img.remove()
  })

  // Tabelas: o site não tem; cada linha vira um parágrafo.
  const tables = root.querySelectorAll("table")
  tables.forEach((table) => {
    const rows = Array.from(table.querySelectorAll("tr")).map((row) => {
      const paragraph = root.ownerDocument.createElement("p")
      paragraph.textContent = Array.from(row.children).map(text).filter(Boolean).join(" · ")
      return paragraph
    })
    table.replaceWith(...rows)
  })
  if (tables.length) notes.push("As tabelas viraram linhas de texto.")
  if (unreadable) notes.push(`${unreadable} imagem(ns) em formato do Office não puderam ser lidas.`)

  root.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li").forEach((element) => {
    if (!text(element) && !element.querySelector("img")) element.remove()
  })

  // Título: o estilo "Título" do Word ou, sem ele, a primeira linha curta.
  const firstBlock = Array.from(root.children).find((element) => element.tagName !== "IMG")
  let titleElement = root.querySelector("h1.titulo") ?? (firstBlock?.tagName === "H1" ? firstBlock : null)
  if (!titleElement && firstBlock?.tagName === "P") {
    const line = text(firstBlock)
    if (line.length >= 5 && line.length <= 140 && !/[.;:,]$/.test(line)) titleElement = firstBlock
  }
  const title = titleElement ? text(titleElement).slice(0, 180) : ""
  titleElement?.remove()

  const subtitle = root.querySelector("p.subtitulo")
  const excerpt = subtitle && text(subtitle).length <= 400 ? text(subtitle) : ""
  if (excerpt) subtitle?.remove()

  // O site usa só dois níveis de intertítulo.
  root.querySelectorAll("h1, h4, h5, h6").forEach((h) => rename(h, h.tagName === "H1" ? "h2" : "h3"))
  Array.from(root.children).forEach((element) => {
    if (element.tagName === "P" && isBoldHeading(element)) rename(element, "h2")
  })
  // Negrito dentro de intertítulo é redundante.
  root.querySelectorAll("h2 strong, h3 strong").forEach((bold) => bold.replaceWith(...Array.from(bold.childNodes)))
  root.querySelectorAll("[class], [id]").forEach((element) => {
    element.removeAttribute("class")
    element.removeAttribute("id")
  })

  return { title, excerpt, html: root.innerHTML, photos, notes }
}
