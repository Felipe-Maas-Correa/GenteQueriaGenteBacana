"use client"

import { useEffect, useRef, useState } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { useAsync } from "@/hooks/use-async"
import { drawPage, openPdf, type PdfFile } from "@/lib/documents/pdf"

import type { EditionFormat } from "../data"

/** Uma página do PDF: só é desenhada quando chega perto da tela. */
function PdfPage({ pdf, number, zoom }: { pdf: PdfFile; number: number; zoom: number }) {
  const holder = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [near, setNear] = useState(number <= 2)
  // Formato A4 até conhecer a página, para a rolagem não pular.
  const [ratio, setRatio] = useState(1.414)

  useEffect(() => {
    const element = holder.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      rootMargin: "1200px 0px",
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const target = canvas.current
    const width = holder.current?.clientWidth
    if (!near || !target || !width) return
    let active = true
    let task: ReturnType<typeof drawPage> | null = null
    void pdf.getPage(number).then((page) => {
      if (!active) return
      const { width: w, height: h } = page.getViewport({ scale: 1 })
      setRatio(h / w)
      // Telas de alta definição pedem mais pontos; o teto poupa a memória do celular.
      const pixels = Math.min(width * Math.min(window.devicePixelRatio || 1, 2), 2600)
      task = drawPage(page, target, pixels)
      task.promise.catch(() => {})
    })
    return () => {
      active = false
      task?.cancel()
      // Página longe da tela devolve a memória.
      target.width = 0
      target.height = 0
    }
  }, [near, number, pdf, zoom])

  return (
    <div
      ref={holder}
      className="mx-auto overflow-hidden bg-white shadow-md ring-1 ring-foreground/10"
      style={{ aspectRatio: `1 / ${ratio}`, width: `${zoom}%` }}
    >
      <canvas ref={canvas} role="img" aria-label={`Página ${number}`} className="block size-full" />
    </div>
  )
}

function PdfView({ data, zoom }: { data: Uint8Array<ArrayBuffer>; zoom: number }) {
  const { data: pdf, error } = useAsync(() => openPdf(data), [data.length])
  useEffect(() => () => void pdf?.loadingTask.destroy(), [pdf])
  if (error) return <ViewError />
  if (!pdf) return <Skeleton className="aspect-[1/1.4] w-full" />
  return (
    <div className="space-y-4 overflow-x-auto">
      {Array.from({ length: pdf.numPages }, (_, index) => (
        <PdfPage key={index} pdf={pdf} number={index + 1} zoom={zoom} />
      ))}
    </div>
  )
}

/** Documento do Word desenhado em páginas, o mais parecido possível com o original. */
function WordView({ data, zoom }: { data: Uint8Array<ArrayBuffer>; zoom: number }) {
  const outer = useRef<HTMLDivElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const target = container.current
    if (!target) return
    let active = true
    // Desenha fora da página: em modo de desenvolvimento o efeito roda duas vezes.
    const draft = document.createElement("div")
    import("docx-preview")
      .then(({ renderAsync }) =>
        renderAsync(data, draft, draft, {
          className: "docx",
          useBase64URL: true,
          // Trechos de HTML embutidos no Word não são confiáveis.
          renderAltChunks: false,
        })
      )
      .then(() => {
        if (!active) return
        draft.querySelectorAll("a[href]").forEach((link) => {
          const href = link.getAttribute("href") ?? ""
          if (!/^(https?:|mailto:|#)/i.test(href)) link.removeAttribute("href")
          else if (!href.startsWith("#")) {
            link.setAttribute("target", "_blank")
            link.setAttribute("rel", "noopener noreferrer")
          }
        })
        draft.querySelectorAll("iframe, object, embed, script").forEach((node) => node.remove())
        target.replaceChildren(...Array.from(draft.childNodes))
        setReady(true)
      })
      .catch(() => active && setFailed(true))
    return () => {
      active = false
    }
  }, [data])

  // As páginas do Word têm largura fixa (A4): encolhe ou amplia para caber.
  useEffect(() => {
    const box = outer.current
    const target = container.current
    if (!ready || !box || !target) return
    const fit = () => {
      const page = target.querySelector<HTMLElement>("section.docx")
      if (!page) return
      target.style.setProperty("zoom", "1")
      const scale = Math.min(1.35, box.clientWidth / page.offsetWidth) * (zoom / 100)
      target.style.setProperty("zoom", String(scale))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(box)
    return () => observer.disconnect()
  }, [ready, zoom])

  if (failed) return <ViewError />
  return (
    <div ref={outer} className="overflow-x-auto">
      {ready ? null : <Skeleton className="aspect-[1/1.4] w-full" />}
      <div
        ref={container}
        className="font-[Calibri,Carlito,Arial,sans-serif] text-black [&_.docx-wrapper]:bg-transparent! [&_.docx-wrapper]:p-0! [&_section.docx]:mb-4! [&_section.docx]:shadow-md!"
      />
    </div>
  )
}

function ViewError() {
  return (
    <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
      Não foi possível mostrar o arquivo aqui. Tente recarregar a página ou use “Baixar”.
    </p>
  )
}

export function DocumentView({
  format,
  data,
  zoom = 100,
}: {
  format: EditionFormat
  data: Uint8Array<ArrayBuffer>
  zoom?: number
}) {
  return format === "pdf" ? <PdfView data={data} zoom={zoom} /> : <WordView data={data} zoom={zoom} />
}
