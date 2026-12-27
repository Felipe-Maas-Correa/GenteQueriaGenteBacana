/**
 * Leitura de PDF no navegador (pdf.js). A versão "legacy" também funciona em
 * celulares mais antigos. Só é baixada quando alguém abre um PDF.
 */
export async function openPdf(data: Uint8Array<ArrayBuffer>) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
  // Tudo vem do próprio site (scripts/copy-pdf-files.mjs).
  const files = new URL("/pdfjs/", window.location.origin).href
  pdfjs.GlobalWorkerOptions.workerSrc = `${files}worker-${pdfjs.version}.js`
  return pdfjs.getDocument({
    // Cópia: o pdf.js fica com o arquivo que recebe, e ele ainda serve ao "Baixar".
    data: data.slice(),
    useWasm: false,
    wasmUrl: files,
    standardFontDataUrl: `${files}fontes/`,
  }).promise
}

export type PdfFile = Awaited<ReturnType<typeof openPdf>>

/** Desenha uma página na largura pedida (em pixels da tela). */
export function drawPage(
  page: Awaited<ReturnType<PdfFile["getPage"]>>,
  canvas: HTMLCanvasElement,
  width: number,
  /** "print" não espera a aba estar visível: a capa sai mesmo em segundo plano. */
  intent: "display" | "print" = "display"
) {
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: width / base.width })
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  return page.render({ canvas, viewport, intent })
}

/** Primeira página como foto, para a capa. */
export async function pdfCover(data: Uint8Array<ArrayBuffer>): Promise<File> {
  const pdf = await openPdf(data)
  try {
    const canvas = document.createElement("canvas")
    await drawPage(await pdf.getPage(1), canvas, 900, "print").promise
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))
    if (!blob) throw new Error("capa")
    return new File([blob], "capa.jpg", { type: "image/jpeg" })
  } finally {
    await pdf.loadingTask.destroy()
  }
}
