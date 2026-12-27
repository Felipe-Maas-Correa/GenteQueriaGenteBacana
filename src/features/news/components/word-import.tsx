"use client"

import { useRef, useState } from "react"
import { FileTextIcon } from "lucide-react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Button } from "@/components/ui/button"
import { checkWordFile, readWordArticle, WORD_ACCEPT, type WordArticle } from "@/lib/documents/word"

import { uploadArticleImage } from "../actions"
import { sanitizeBody } from "../article-body"

/** Envia as fotos do documento e troca as marcas pelos endereços do banco. */
async function withUploadedPhotos(article: WordArticle, onProgress: (done: number) => void) {
  const root = new DOMParser().parseFromString(await sanitizeBody(article.html), "text/html").body
  let failed = 0
  for (const [index, photo] of article.photos.entries()) {
    onProgress(index)
    const result = await uploadArticleImage(photo.file)
    root.querySelectorAll(`img[src="${photo.placeholder}"]`).forEach((img) => {
      if (result.ok && result.data) img.setAttribute("src", result.data.url)
      else img.remove()
    })
    if (!result.ok) failed++
  }
  return { html: root.innerHTML, failed }
}

/** Botão "Importar do Word": preenche título e texto a partir de um .docx. */
export function WordImport({
  hasText,
  onImport,
}: {
  /** Já existe texto na notícia? Então confirma antes de trocar. */
  hasText: boolean
  onImport: (article: { title: string; excerpt: string; body: string }) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [waiting, setWaiting] = useState<File | null>(null)

  const run = async (file: File) => {
    setBusy(true)
    const toastId = toast.loading("Lendo o arquivo do Word…")
    try {
      const article = await readWordArticle(file)
      if (!article.html && !article.title) {
        toast.error("O arquivo está vazio ou só tem conteúdo que o site não lê.", { id: toastId })
        return
      }
      const { html, failed } = await withUploadedPhotos(article, (done) =>
        toast.loading(`Enviando foto ${done + 1} de ${article.photos.length}…`, { id: toastId })
      )
      onImport({ title: article.title, excerpt: article.excerpt, body: html })
      const notes = [
        ...article.notes,
        ...(failed ? [`${failed} foto(s) não foram enviadas; insira de novo pelo editor.`] : []),
      ]
      toast.success("Notícia importada. Confira o título e o texto antes de publicar.", {
        id: toastId,
        description: notes.join(" ") || undefined,
        duration: notes.length ? 12_000 : 6_000,
      })
    } catch {
      toast.error("Não foi possível ler este arquivo. Abra no Word, salve de novo como .docx e tente outra vez.", {
        id: toastId,
      })
    } finally {
      setBusy(false)
    }
  }

  const pick = (file: File | undefined) => {
    if (input.current) input.current.value = ""
    if (!file) return
    const problem = checkWordFile(file)
    if (problem) return void toast.error(problem, { duration: 10_000 })
    if (hasText) setWaiting(file)
    else void run(file)
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-dashed bg-muted/40 p-3">
      <input
        ref={input}
        type="file"
        accept={WORD_ACCEPT}
        className="sr-only"
        aria-label="Escolher arquivo do Word"
        onChange={(event) => pick(event.target.files?.[0])}
      />
      <Button type="button" variant="outline" loading={busy} onClick={() => input.current?.click()}>
        <FileTextIcon aria-hidden />
        Importar do Word
      </Button>
      <span className="type-caption text-muted-foreground">
        A notícia já está pronta no Word? Escolha o arquivo (.docx): o título, o texto e as fotos entram sozinhos.
      </span>
      <ConfirmDialog
        open={waiting !== null}
        onOpenChange={(open) => !open && setWaiting(null)}
        title="Trocar o texto atual?"
        description={`O texto que está no editor será substituído pelo de “${waiting?.name ?? ""}”.`}
        confirmLabel="Trocar pelo Word"
        onConfirm={() => {
          if (waiting) void run(waiting)
          setWaiting(null)
        }}
      />
    </div>
  )
}
