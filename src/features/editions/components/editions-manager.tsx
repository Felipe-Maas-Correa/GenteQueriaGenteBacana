"use client"

import Link from "next/link"
import { useRef, useState } from "react"
import { BookOpenIcon, EyeIcon, FileUpIcon, NewspaperIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { Field } from "@/components/forms/field"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { QueryError } from "@/components/shared/query-error"
import { TableSkeleton } from "@/components/shared/skeletons"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { uploadArticleImage } from "@/features/news/actions"
import { useAsync } from "@/hooks/use-async"
import { pdfCover } from "@/lib/documents/pdf"
import { checkWordFile, WORD_ACCEPT } from "@/lib/documents/word"
import { routes } from "@/lib/routes"
import { formatDate, todayISO } from "@/lib/utils/format"

import {
  createEdition,
  deleteEdition,
  listAllEditions,
  MAX_EDITION_BYTES,
  setEditionAccess,
  type Edition,
  type EditionAccess,
  type EditionFormat,
} from "../data"
import { DocumentView } from "./document-view"
import { EditionCover } from "./editions-list"

type Chosen = {
  file: File
  format: EditionFormat
  bytes: Uint8Array<ArrayBuffer>
  cover: File | null
}

const megabytes = (size: number) => `${(size / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`

function AccessSelect({
  value,
  onChange,
  disabled,
  ...control
}: {
  value: EditionAccess
  onChange: (value: EditionAccess) => void
  disabled?: boolean
  id?: string
  "aria-label"?: string
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as EditionAccess)} disabled={disabled}>
      <SelectTrigger className="w-full sm:w-44" {...control}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="subscribers">Só assinantes</SelectItem>
        <SelectItem value="public">Todos os leitores</SelectItem>
      </SelectContent>
    </Select>
  )
}

/** Confere o arquivo e prepara a capa antes de qualquer envio. */
async function readChosen(file: File): Promise<Chosen> {
  const isPdf = /\.pdf$/i.test(file.name)
  if (!isPdf) {
    const problem = /\.docx?$/i.test(file.name)
      ? checkWordFile(file)
      : "Escolha um arquivo PDF ou do Word (.docx)."
    if (problem) throw new Error(problem)
  }
  if (file.size > MAX_EDITION_BYTES) {
    throw new Error(
      `O arquivo tem ${megabytes(file.size)}; o máximo é ${megabytes(MAX_EDITION_BYTES)}. Ao salvar o PDF, escolha “Tamanho mínimo (publicação online)”.`
    )
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!isPdf) return { file, format: "word", bytes, cover: null }
  try {
    return { file, format: "pdf", bytes, cover: await pdfCover(bytes) }
  } catch {
    throw new Error("Este PDF não abre: pode estar com senha ou danificado. Salve de novo e tente outra vez.")
  }
}

function NewEditionForm({ onCreated }: { onCreated: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [reading, setReading] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [title, setTitle] = useState("")
  const [date, setDate] = useState(todayISO)
  const [access, setAccess] = useState<EditionAccess>("subscribers")
  const sending = progress !== null

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = ""
    if (!file) return
    setReading(true)
    try {
      setChosen(await readChosen(file))
    } catch (error) {
      toast.error((error as Error).message, { duration: 10_000 })
    } finally {
      setReading(false)
    }
  }

  const send = async () => {
    if (!chosen || !date) return
    setProgress(0)
    let cover = ""
    if (chosen.cover) {
      const result = await uploadArticleImage(chosen.cover)
      if (result.ok && result.data) cover = result.data.url
    }
    const result = await createEdition(
      {
        title: title.trim() || `Edição de ${formatDate(date)}`,
        date,
        access,
        format: chosen.format,
        cover,
        file: chosen.file,
      },
      setProgress
    )
    setProgress(null)
    if (!result.ok) return void toast.error(result.message)
    toast.success(result.message)
    setChosen(null)
    setTitle("")
    onCreated()
  }

  return (
    <section className="space-y-5 rounded-xl border bg-card p-5">
      <h2 className="type-overline text-muted-foreground">Nova edição</h2>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={input}
          type="file"
          accept={`.pdf,application/pdf,${WORD_ACCEPT}`}
          className="sr-only"
          aria-label="Escolher arquivo da edição"
          onChange={(event) => void pick(event.target.files?.[0])}
        />
        <Button
          type="button"
          variant={chosen ? "outline" : "default"}
          loading={reading}
          disabled={sending}
          onClick={() => input.current?.click()}
        >
          <FileUpIcon aria-hidden />
          {chosen ? "Trocar arquivo" : "Escolher PDF ou Word"}
        </Button>
        <span className="type-caption text-muted-foreground">
          {chosen
            ? `${chosen.file.name} · ${megabytes(chosen.file.size)}`
            : `PDF ou Word (.docx) de até ${megabytes(MAX_EDITION_BYTES)}. O PDF mantém a página exatamente como foi montada.`}
        </span>
      </div>

      {chosen ? (
        <>
          <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_11rem_auto]">
            <Field label="Título" hint="Em branco, usa a data.">
              {(field) => (
                <Input
                  {...field}
                  value={title}
                  maxLength={120}
                  placeholder={date ? `Edição de ${formatDate(date)}` : "Edição"}
                  onChange={(event) => setTitle(event.target.value)}
                />
              )}
            </Field>
            <Field label="Data" required error={date ? undefined : "Informe a data."}>
              {(field) => (
                <Input {...field} type="date" value={date} onChange={(event) => setDate(event.target.value)} />
              )}
            </Field>
            <Field label="Quem pode ler" required>
              {(field) => <AccessSelect id={field.id} value={access} onChange={setAccess} />}
            </Field>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">Confira como o leitor vai ver</p>
            {chosen.format === "word" ? (
              <p className="type-caption text-muted-foreground">
                O Word pode mudar um pouco na internet. Se colunas ou fotos saíram do lugar, abra no Word, use Arquivo ›
                Salvar como › PDF e envie o PDF.
              </p>
            ) : null}
            <div className="max-h-[32rem] overflow-y-auto rounded-lg border bg-muted/60 p-3 sm:p-5">
              <DocumentView key={chosen.file.name + chosen.file.lastModified} format={chosen.format} data={chosen.bytes} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" loading={sending} disabled={!date} onClick={() => void send()}>
              Publicar edição
            </Button>
            {sending ? (
              <span className="text-sm text-muted-foreground" role="status">
                Enviando… {Math.round(progress * 100)}%. Não feche esta página.
              </span>
            ) : (
              <Button type="button" variant="ghost" onClick={() => setChosen(null)}>
                Cancelar
              </Button>
            )}
          </div>
        </>
      ) : null}
    </section>
  )
}

export function EditionsManager() {
  const { data, loading, error, reload } = useAsync(listAllEditions, [])
  const [removing, setRemoving] = useState<Edition | null>(null)
  const [busy, setBusy] = useState(false)

  const changeAccess = async (edition: Edition, access: EditionAccess) => {
    setBusy(true)
    const result = await setEditionAccess(edition, access)
    setBusy(false)
    if (result.ok) toast.success(result.message)
    else toast.error(result.message)
    reload()
  }

  const remove = async () => {
    if (!removing) return
    setBusy(true)
    const result = await deleteEdition(removing)
    setBusy(false)
    setRemoving(null)
    if (result.ok) toast.success(result.message)
    else toast.error(result.message)
    reload()
  }

  return (
    <div className="space-y-6">
      <NewEditionForm onCreated={reload} />

      {loading && !data ? (
        <TableSkeleton />
      ) : error ? (
        <QueryError message={error} onRetry={reload} />
      ) : data?.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {data.map((edition) => (
            <li key={edition.id} className="flex flex-wrap items-center gap-4 p-4">
              <EditionCover edition={edition} className="w-14 shrink-0" />
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate font-medium">{edition.title}</p>
                <p className="type-caption text-muted-foreground">
                  {formatDate(edition.date)} · {edition.format === "pdf" ? "PDF" : "Word"} · {megabytes(edition.size)}
                  {edition.ready ? null : (
                    <span className="text-destructive"> · Envio incompleto: exclua e envie de novo</span>
                  )}
                </p>
              </div>
              <AccessSelect
                aria-label={`Quem pode ler ${edition.title}`}
                value={edition.access}
                disabled={busy || !edition.ready}
                onChange={(access) => void changeAccess(edition, access)}
              />
              <div className="flex gap-1">
                {edition.ready ? (
                  <Button asChild variant="ghost" size="icon-sm">
                    <Link href={routes.edition(edition.id)} aria-label={`Abrir ${edition.title}`} title="Abrir no site">
                      <EyeIcon aria-hidden />
                    </Link>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Excluir ${edition.title}`}
                  title="Excluir"
                  disabled={busy}
                  onClick={() => setRemoving(edition)}
                >
                  <Trash2Icon aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={BookOpenIcon}
          title="Nenhuma edição ainda"
          description="Envie o PDF ou o Word do jornal e ele aparece na página Edições do site."
        />
      )}

      <p className="type-caption flex items-start gap-2 text-muted-foreground">
        <NewspaperIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        O plano gratuito guarda cerca de 1 GB no total (fotos e edições). PDFs menores abrem mais rápido e duram mais.
      </p>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Excluir esta edição?"
        description={`“${removing?.title ?? ""}” sai do site e o arquivo é apagado. Não dá para desfazer.`}
        confirmLabel="Excluir edição"
        tone="destructive"
        loading={busy}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
