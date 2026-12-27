"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState } from "react"
import { ArrowLeftIcon, DownloadIcon, SearchXIcon, ZoomInIcon, ZoomOutIcon } from "lucide-react"

import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useCanReadExclusive } from "@/features/billing/use-exclusive-access"
import { PaywallCard } from "@/features/news/components/paywall"
import { useAsync } from "@/hooks/use-async"
import { DOCX_TYPE } from "@/lib/documents/word"
import { formatDate } from "@/lib/utils/format"

import { downloadEdition, getEdition, type Edition } from "../data"
import { DocumentView } from "./document-view"
import { EditionCover } from "./editions-list"

const ZOOMS = [60, 80, 100, 130, 170, 220]

function OpenEdition({ edition }: { edition: Edition }) {
  const [progress, setProgress] = useState(0)
  const { data, error, reload } = useAsync(() => downloadEdition(edition, setProgress), [edition.id])
  const [zoom, setZoom] = useState(2)

  if (error) {
    return (
      <div className="py-16 text-center">
        <p className="text-muted-foreground">Não foi possível abrir a edição.</p>
        <Button variant="outline" className="mt-4" onClick={reload}>
          Tentar novamente
        </Button>
      </div>
    )
  }
  if (!data) {
    return (
      <div aria-busy>
        <p role="status" className="mb-4 text-center text-sm text-muted-foreground">
          Abrindo a edição… {Math.round(progress * 100)}%
        </p>
        <Skeleton className="mx-auto aspect-[1/1.4] w-full" />
      </div>
    )
  }

  const save = () => {
    const url = URL.createObjectURL(
      new Blob([data], { type: edition.format === "pdf" ? "application/pdf" : DOCX_TYPE })
    )
    const link = Object.assign(document.createElement("a"), {
      href: url,
      download: `${edition.title}.${edition.format === "pdf" ? "pdf" : "docx"}`,
    })
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return (
    <>
      <div className="sticky top-[calc(var(--topbar-h)+0.75rem)] z-20 mx-auto mb-5 flex w-fit items-center gap-1 rounded-full border bg-background/90 p-1 shadow-md backdrop-blur-md max-md:top-[calc(var(--topbar-h)+3.25rem)]">
        <Button
          variant="ghost"
          size="icon-sm"
          className="rounded-full"
          aria-label="Diminuir"
          disabled={zoom === 0}
          onClick={() => setZoom(zoom - 1)}
        >
          <ZoomOutIcon aria-hidden />
        </Button>
        <span className="w-12 text-center text-sm tabular-nums" aria-live="polite">
          {ZOOMS[zoom]}%
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="rounded-full"
          aria-label="Aumentar"
          disabled={zoom === ZOOMS.length - 1}
          onClick={() => setZoom(zoom + 1)}
        >
          <ZoomInIcon aria-hidden />
        </Button>
        <Button variant="ghost" size="sm" className="rounded-full" onClick={save}>
          <DownloadIcon aria-hidden />
          Baixar
        </Button>
      </div>
      <DocumentView format={edition.format} data={data} zoom={ZOOMS[zoom]} />
    </>
  )
}

function EditionReader({ id }: { id: string }) {
  const { data: edition, loading, error, reload } = useAsync(() => getEdition(id), [id])
  const subscriber = useCanReadExclusive()

  if (loading) return <Skeleton className="mx-auto aspect-[1/1.4] w-full max-w-4xl" />
  if (error) {
    return (
      <div className="py-16 text-center">
        <p className="text-muted-foreground">Não foi possível carregar a edição.</p>
        <Button variant="outline" className="mt-4" onClick={reload}>
          Tentar novamente
        </Button>
      </div>
    )
  }
  if (!edition) {
    return (
      <EmptyState
        icon={SearchXIcon}
        title="Edição não encontrada"
        description="Ela pode ter sido removida ou o endereço está incorreto."
        action={
          <Button asChild variant="outline">
            <Link href="/edicoes">Ver todas as edições</Link>
          </Button>
        }
      />
    )
  }

  // null = ainda conferindo a assinatura.
  const open = edition.access === "public" ? true : subscriber
  return (
    <article className="mx-auto max-w-4xl">
      <header className="mb-8 text-center">
        <p className="type-overline text-brand">Edição · {formatDate(edition.date)}</p>
        <h1 className="type-h1 mt-3 text-balance">{edition.title}</h1>
      </header>
      {open === null ? (
        <Skeleton className="aspect-[1/1.4] w-full" />
      ) : open ? (
        <OpenEdition edition={edition} />
      ) : (
        <div className="relative">
          <EditionCover edition={edition} className="pointer-events-none max-h-[44rem] w-full blur-md select-none" />
          <div className="absolute inset-x-0 top-16 flex justify-center px-2">
            <PaywallCard partial={false} title="Esta edição é só para assinantes" />
          </div>
        </div>
      )}
    </article>
  )
}

/** Página /edicao?id=… (o arquivo vem do banco no navegador). */
export function EditionReaderFromQuery() {
  const id = useSearchParams().get("id") ?? ""
  return (
    <div className="page-container py-8 sm:py-12">
      <Link
        href="/edicoes"
        className="type-small mb-8 inline-flex items-center gap-1.5 rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <ArrowLeftIcon className="size-4" aria-hidden />
        Todas as edições
      </Link>
      <EditionReader key={id} id={id} />
    </div>
  )
}
