"use client"

import Link from "next/link"
import { BookOpenIcon, LockIcon, NewspaperIcon } from "lucide-react"

import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { StoredImage } from "@/features/news/image-source"
import { useAsync } from "@/hooks/use-async"
import { routes } from "@/lib/routes"
import { cn } from "@/lib/utils"
import { formatDate } from "@/lib/utils/format"

import { listEditions, type Edition } from "../data"

/** Capa da edição; sem imagem (Word), uma capa simples com o título. */
export function EditionCover({ edition, className }: { edition: Edition; className?: string }) {
  const plain = (
    <div className="flex size-full flex-col items-center justify-center gap-[8%] bg-muted p-[8%] text-center text-muted-foreground">
      <NewspaperIcon className="size-1/4" aria-hidden />
    </div>
  )
  return (
    <div className={cn("aspect-[1/1.4] overflow-hidden rounded-sm bg-muted shadow-sm ring-1 ring-foreground/10", className)}>
      {edition.cover ? (
        <StoredImage src={edition.cover} alt="" className="size-full object-cover object-top" fallback={plain} />
      ) : (
        plain
      )}
    </div>
  )
}

export function EditionsList() {
  const { data, loading, error, reload } = useAsync(listEditions, [])

  if (loading && !data) {
    return (
      <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-4" aria-busy aria-label="Carregando edições">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="aspect-[1/1.4]" />
        ))}
      </div>
    )
  }
  if (error) {
    return (
      <div className="py-16 text-center">
        <p className="text-muted-foreground">Não foi possível carregar as edições.</p>
        <Button variant="outline" className="mt-4" onClick={reload}>
          Tentar novamente
        </Button>
      </div>
    )
  }
  if (!data?.length) {
    return (
      <EmptyState
        icon={BookOpenIcon}
        title="Nenhuma edição por aqui ainda"
        description="Assim que o jornal publicar a primeira, ela aparece nesta página."
      />
    )
  }

  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
      {data.map((edition) => (
        <li key={edition.id}>
          <Link
            href={routes.edition(edition.id)}
            className="group/edicao block rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <EditionCover
              edition={edition}
              className="transition-transform duration-300 group-hover/edicao:-translate-y-1"
            />
            <h2 className="mt-4 font-display text-lg leading-snug font-medium group-hover/edicao:underline">
              {edition.title}
            </h2>
            <p className="type-caption mt-1 flex items-center gap-1.5 text-muted-foreground">
              {formatDate(edition.date)}
              {edition.access === "subscribers" ? (
                <>
                  <span aria-hidden>·</span>
                  <LockIcon className="size-3" aria-hidden />
                  Assinantes
                </>
              ) : null}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Chamada da edição mais nova na capa do site (some se não houver nenhuma). */
export function LatestEdition() {
  const { data } = useAsync(listEditions, [])
  const latest = data?.[0]
  if (!latest) return null
  return (
    <section aria-labelledby="edicao-recente" className="border-t bg-muted/50">
      <div className="page-container flex items-center gap-6 py-10 sm:gap-10 sm:py-14">
        <EditionCover edition={latest} className="w-28 shrink-0 sm:w-40" />
        <div className="min-w-0">
          <p className="type-overline text-brand">Edição do jornal</p>
          <h2 id="edicao-recente" className="type-h2 mt-2 text-balance">
            {latest.title}
          </h2>
          <p className="mt-2 text-muted-foreground">O jornal completo, página por página, na tela.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild>
              <Link href={routes.edition(latest.id)}>Ler a edição</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/edicoes">Todas as edições</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
