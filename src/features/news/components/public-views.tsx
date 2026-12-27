"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon, NewspaperIcon, SearchXIcon } from "lucide-react"

import { EmptyState } from "@/components/shared/empty-state"
import { Reveal, RevealGroup, RevealItem } from "@/components/shared/reveal"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useAsync } from "@/hooks/use-async"
import { EDITORIA_EVENT, scrollToTop, setActiveEditoria, takePendingEditoria } from "@/components/layout/editoria-link"
import { emitSearch, SEARCH_EVENT, takePendingSearch } from "@/components/layout/header-search"
import { AdBanner, WithSideAds } from "@/features/ads/ads"
import { CommentsSection } from "@/features/comments/components/comments-section"
import { useEditorias } from "@/features/editorias/editorias-context"
import { useAuth } from "@/features/authentication/auth-context"
import { cn } from "@/lib/utils"
import type { Article } from "@/types/database"
import { formatDateTime } from "@/lib/utils/format"

import { articleProseClass, bodyToHtml, sanitizeBody } from "../article-body"
import { resolveImagesInHtml, StoredImage } from "../image-source"
import { expandMediaBlocks, wireCarousels } from "../media"

import {
  getPublishedArticle,
  getRestrictedBody,
  listHomeArticles,
  listPublishedArticles,
} from "../queries"
import { ArticleCard, ArticleImage, ArticleMeta, HomeGrid } from "./article-card"
import { leaveArticle } from "../enter-animation"
import { markArticleRead } from "../read-history"
import { ExclusiveSeal, LockedArticleBody } from "./paywall"
import { ShareBar } from "./share-bar"
import { routes } from "@/lib/routes"
import { siteConfig } from "@/lib/site"

function NoNews({ message }: { message: string }) {
  return (
    <div className="py-20 text-center">
      <NewspaperIcon className="mx-auto size-8 text-muted-foreground" aria-hidden />
      <p className="type-h3 mt-4">Nenhuma notícia por aqui ainda</p>
      <p className="mt-2 text-muted-foreground">{message}</p>
    </div>
  )
}

function GridSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-3" aria-busy aria-label="Carregando notícias">
      <Skeleton className="aspect-[16/7] md:col-span-3" />
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="space-y-3">
          <Skeleton className="aspect-[3/2]" />
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      ))}
    </div>
  )
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="py-16 text-center">
      <p className="text-muted-foreground">Não foi possível carregar as notícias.</p>
      <Button variant="outline" className="mt-4" onClick={onRetry}>
        Tentar novamente
      </Button>
    </div>
  )
}

/* ── Página inicial ─────────────────────────────────────────── */

export function HomeFeed() {
  const { data, loading, error, reload } = useAsync(listHomeArticles, [])

  return (
    <section className="page-container pt-8 pb-16 sm:pt-10 lg:pb-24">
      <div className="mt-6">
        {loading && !data ? (
          <GridSkeleton />
        ) : error ? (
          <LoadError onRetry={reload} />
        ) : data?.length ? (
          <HomeGrid articles={data} />
        ) : (
          <NoNews message="As notícias publicadas pela redação aparecem aqui." />
        )}
      </div>
    </section>
  )
}

/* ── Índice de notícias ─────────────────────────────────────── */

const normalize = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

export function NewsIndex() {
  const { data, loading, error, reload } = useAsync(listPublishedArticles, [])
  const { editorias } = useEditorias()
  // Editoria escolhida no menu do topo ou no rodapé (null = todas).
  const [selected, setSelected] = useState<string | null>(null)
  const [search, setSearch] = useState("")

  // Editoria clicada antes de abrir a página, ou com a página já aberta.
  // Links antigos com "#cidade" também funcionam, e o "#" sai do endereço.
  useEffect(() => {
    const fromHash = window.location.hash.slice(1)
    if (fromHash) window.history.replaceState(null, "", window.location.pathname)
    const target = takePendingEditoria() ?? (fromHash || null)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lê a escolha feita antes de abrir a página
    if (target) setSelected(target)
    const onPick = (event: Event) => {
      setSelected((event as CustomEvent<string>).detail || null)
      setSearch("")
      emitSearch("")
      scrollToTop()
    }
    // Pesquisa digitada no cabeçalho do site.
    const pendingSearch = takePendingSearch()
    if (pendingSearch) setSearch(pendingSearch)
    const onSearch = (event: Event) => setSearch((event as CustomEvent<string>).detail)
    window.addEventListener(EDITORIA_EVENT, onPick)
    window.addEventListener(SEARCH_EVENT, onSearch)
    return () => {
      window.removeEventListener(EDITORIA_EVENT, onPick)
      window.removeEventListener(SEARCH_EVENT, onSearch)
    }
  }, [])

  // Marca no menu do topo a editoria que está aberta.
  useEffect(() => {
    setActiveEditoria(selected)
    return () => setActiveEditoria(null)
  }, [selected])

  if (loading && !data) return <GridSkeleton />
  if (error) return <LoadError onRetry={reload} />

  const all = data ?? []
  const current = editorias.find((editoria) => editoria.slug === selected) ?? null
  const query = search.trim()
  const terms = normalize(query).split(/\s+/).filter(Boolean)
  const matches = (article: Article) => {
    if (!terms.length) return true
    const haystack = normalize(`${article.title} ${article.excerpt} ${article.kicker} ${article.author}`)
    return terms.every((term) => haystack.includes(term))
  }

  // Mesmo layout por editoria de antes: com uma editoria escolhida no menu,
  // só a seção dela aparece; a pesquisa filtra as notícias dentro das seções.
  const sections = (current ? [current] : editorias)
    .map((editoria) => ({
      ...editoria,
      articles: all.filter((article) => article.editoria === editoria.id && matches(article)),
    }))
    .filter((section) => section.articles.length > 0)
  const found = sections.reduce((total, section) => total + section.articles.length, 0)

  let emptyMessage: string | null = null
  if (!sections.length) {
    if (terms.length) {
      emptyMessage = current
        ? `Nada em ${current.name} para “${query}”. Tente outras palavras ou veja todas as editorias.`
        : `Nada encontrado para “${query}”. Tente outras palavras.`
    } else if (current) {
      emptyMessage = "Ainda não há notícias publicadas nesta editoria."
    } else {
      emptyMessage = "Assim que a redação publicar, as notícias aparecem aqui por editoria."
    }
  }

  return (
    <div className="space-y-12 lg:space-y-16">
      <div className="space-y-3">
        {current || terms.length ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {found ? (
              <span aria-live="polite">
                {found} {found === 1 ? "notícia" : "notícias"}
                {current ? ` em ${current.name}` : ""}
                {terms.length ? ` para “${query}”` : ""}
              </span>
            ) : null}
            {terms.length ? (
              <button
                type="button"
                onClick={() => {
                  setSearch("")
                  emitSearch("")
                }}
                className="rounded-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                Limpar pesquisa
              </button>
            ) : null}
            {current ? (
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                Ver todas as editorias
              </button>
            ) : null}
          </p>
        ) : null}
      </div>

      {emptyMessage ? (
        <NoNews message={emptyMessage} />
      ) : (
        <div className="space-y-16 lg:space-y-20">
          {sections.map((section) => (
            <section
              key={section.id}
              id={section.slug}
              aria-labelledby={`editoria-${section.slug}`}
              className="grid scroll-mt-24 gap-8 border-t-2 border-foreground pt-6 lg:grid-cols-12"
            >
              <h2
                id={`editoria-${section.slug}`}
                className="type-h2 lg:sticky lg:top-[calc(var(--topbar-h)+2rem)] lg:col-span-3 lg:self-start"
              >
                {section.name}
              </h2>
              <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:col-span-9">
                {section.articles.map((article, index) => (
                  <ArticleCard
                    key={article.id}
                    article={article}
                    size="small"
                    showImage
                    showExcerpt
                    variant={(index % 3) as 0 | 1 | 2}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

/* ── Página da notícia ──────────────────────────────────────── */

/**
 * Corpo da notícia: o HTML do editor passa pelo DOMPurify antes de ir para a
 * tela, então nenhum script ou atributo perigoso é executado. Carrosséis e
 * vídeos são montados depois, a partir de dados validados (media.ts).
 */
function ArticleBody({ body }: { body: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const { data: html } = useAsync(
    async () => resolveImagesInHtml(expandMediaBlocks(await sanitizeBody(bodyToHtml(body)))),
    [body]
  )

  useEffect(() => (ref.current && html ? wireCarousels(ref.current) : undefined), [html])

  if (html === null) {
    return (
      <div className="mx-auto max-w-5xl space-y-4" aria-busy>
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-11/12" />
        <Skeleton className="h-5 w-4/5" />
      </div>
    )
  }

  return (
    <div
      ref={ref}
      className={cn(
        articleProseClass,
        "mx-auto max-w-5xl text-foreground/90 sm:text-[1.1875rem] sm:leading-[1.75] [&>p:first-of-type]:text-[1.1875rem] sm:[&>p:first-of-type]:text-[1.3125rem] [&>p:first-of-type]:first-letter:float-left [&>p:first-of-type]:first-letter:mr-3 [&>p:first-of-type]:first-letter:font-display [&>p:first-of-type]:first-letter:text-[4.25rem] sm:[&>p:first-of-type]:first-letter:text-[5rem] [&>p:first-of-type]:first-letter:leading-[0.82] [&>p:first-of-type]:first-letter:font-medium"
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

/** Capa: uma foto, ou um carrossel quando há fotos extras. */
function ArticleCover({ article }: { article: Article }) {
  const images = [article.image_url, ...(article.gallery ?? [])].filter(Boolean)
  const track = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)

  if (images.length <= 1) {
    return (
      <ArticleImage article={article} className="mx-auto aspect-[16/9] max-w-5xl rounded-sm" />
    )
  }

  const go = (delta: number) => {
    const el = track.current
    if (el) el.scrollBy({ left: delta * el.clientWidth, behavior: "smooth" })
  }

  return (
    <div className="relative mx-auto max-w-5xl overflow-hidden rounded-sm bg-muted">
      <div
        ref={track}
        onScroll={(event) =>
          setCurrent(Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth))
        }
        className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((src, index) => (
          <div key={`${src}-${index}`} className="aspect-[16/9] w-full shrink-0 snap-center">
            <StoredImage
              src={src}
              alt={index === 0 ? article.image_caption : `Foto ${index + 1} de ${images.length}`}
              loading={index === 0 ? "eager" : "lazy"}
              className="size-full object-cover"
            />
          </div>
        ))}
      </div>
      <button
        type="button"
        aria-label="Foto anterior"
        onClick={() => go(-1)}
        className="absolute top-1/2 left-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75"
      >
        <ChevronLeftIcon className="size-5" />
      </button>
      <button
        type="button"
        aria-label="Próxima foto"
        onClick={() => go(1)}
        className="absolute top-1/2 right-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75"
      >
        <ChevronRightIcon className="size-5" />
      </button>
      <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white">
        {current + 1} / {images.length}
      </span>
    </div>
  )
}

type ArticleAccessState =
  | { state: "open"; body: string }
  | { state: "loading" }
  | { state: "locked" }

/**
 * O que o leitor pode ver: aberta mostra tudo; restrita tenta buscar o texto
 * completo (as regras do banco só liberam para assinantes ativos e equipe)
 * e, se não puder, fica fechada.
 */
function useArticleAccess(article: Article, fullBody?: string | null): ArticleAccessState {
  const { status, user } = useAuth()
  const restricted = article.access === "partial" || article.access === "subscribers"
  const { data, loading } = useAsync(
    () =>
      !restricted || fullBody !== undefined || !user
        ? Promise.resolve(null)
        : getRestrictedBody(article.id).catch(() => null),
    [article.id, restricted, fullBody, user?.id]
  )

  if (!restricted) return { state: "open", body: article.body }
  if (typeof fullBody === "string") return { state: "open", body: fullBody }
  if (fullBody === null) return { state: "locked" }
  if (data) return { state: "open", body: data }
  if (status === "loading" || (user && loading)) return { state: "loading" }
  return { state: "locked" }
}

function ArticleContent({ article, access }: { article: Article; access: ArticleAccessState }) {
  if (access.state === "open") return <ArticleBody body={access.body} />
  if (access.state === "loading") {
    return (
      <div className="mx-auto max-w-5xl space-y-4" aria-busy>
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-4/5" />
      </div>
    )
  }
  const preview = article.access === "partial" && article.body ? <ArticleBody body={article.body} /> : undefined
  return <LockedArticleBody preview={preview} />
}

/** Capa borrada da notícia só para assinantes, com o selo no meio. */
function CensoredCover({ article }: { article: Article }) {
  return (
    <div aria-hidden className="relative mx-auto max-w-5xl select-none overflow-hidden rounded-sm">
      <ArticleImage article={article} className="aspect-[16/9]" imgClassName="scale-110 blur-2xl" />
      <div className="absolute inset-0 grid place-items-center bg-background/20">
        <ExclusiveSeal />
      </div>
    </div>
  )
}

/**
 * Página da notícia (sem a busca no banco). Também usada na pré-visualização
 * do editor, que passa o texto completo em fullBody.
 */
export function ArticleView({
  article,
  fullBody,
  preview = false,
}: {
  article: Article
  /** Texto completo já conhecido (prévia do editor); null = ver como não assinante. */
  fullBody?: string | null
  preview?: boolean
}) {
  const { label } = useEditorias()
  const router = useRouter()
  const access = useArticleAccess(article, fullBody)
  // Só para assinantes: enquanto não liberar, linha fina e fotos ficam borradas.
  const censored = article.access === "subscribers" && access.state !== "open"
  return (
    <>
      <header className="page-container pt-8 sm:pt-12">
        {!preview && (
          <Link
            href="/"
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
              event.preventDefault()
              leaveArticle(() => router.push("/"))
            }}
            className="group/voltar type-small inline-flex items-center gap-1.5 rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <ArrowLeftIcon
              className="size-4 transition-transform duration-300 group-hover/voltar:-translate-x-1"
              aria-hidden
            />
            Voltar para a capa
          </Link>
        )}
        <Reveal className="mx-auto mt-8 max-w-5xl">
          <ArticleMeta article={article} />
          <h1 className="type-h1 mt-4 text-balance">{article.title}</h1>
          {article.excerpt ? (
            <p
              aria-hidden={censored || undefined}
              className={cn(
                "type-lead mt-5 max-w-3xl text-muted-foreground transition-[filter] duration-500",
                censored && "select-none blur-[6px]"
              )}
            >
              {article.excerpt}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t pt-4">
            <p className="type-small text-muted-foreground">
              {article.author ? (
                <span className="font-medium text-foreground">Por {article.author}</span>
              ) : null}
              {article.author && article.published_at ? " · " : null}
              {article.published_at ? formatDateTime(article.published_at) : null}
              {!article.author && !article.published_at
                ? label(article.editoria)
                : null}
            </p>
            {preview ? null : <ShareBar slug={article.slug} title={article.title} />}
          </div>
        </Reveal>
      </header>

      {article.show_image || article.image_url ? (
        <figure className="page-container mt-8">
          {censored ? <CensoredCover article={article} /> : <ArticleCover article={article} />}
          {article.image_caption && !censored ? (
            <figcaption className="type-caption mx-auto mt-2 max-w-5xl text-muted-foreground">
              {article.image_caption}
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      <div className="page-container py-12 sm:py-16">
        <ArticleContent article={article} access={access} />
        {preview ? null : (
          <div className="mx-auto mt-12 flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-3 border-t pt-6 print:hidden">
            <p className="type-small font-medium">Gostou? Compartilhe com quem precisa saber:</p>
            <ShareBar slug={article.slug} title={article.title} />
          </div>
        )}
      </div>
    </>
  )
}

/**
 * Título da aba e endereço oficial da notícia. As páginas prontas já trazem os
 * dois; aqui valem para quem chega navegando ou por uma notícia recém-publicada.
 */
function useArticleHead(article: Article | null | undefined) {
  const title = article?.title
  const slug = article?.slug
  useEffect(() => {
    if (!title || !slug) return
    const previousTitle = document.title
    document.title = `${title} · ${siteConfig.name}`
    const href = new URL(routes.shareArticle(slug), siteConfig.url).href
    const existing = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    const link = existing ?? document.head.appendChild(Object.assign(document.createElement("link"), { rel: "canonical" }))
    link.href = href
    return () => {
      // Só desfaz o que ainda é desta notícia: a página nova pode já ter posto o seu.
      if (document.title === `${title} · ${siteConfig.name}`) document.title = previousTitle
      if (!existing) link.remove()
    }
  }, [title, slug])
}

export function ArticleReader({ slug }: { slug: string }) {
  const { data, loading, error, reload } = useAsync(
    () => getPublishedArticle(slug),
    [slug]
  )
  const openedId = data?.article?.id
  useEffect(() => {
    if (openedId) markArticleRead(openedId)
  }, [openedId])
  useArticleHead(data?.article)

  if (loading && !data) {
    return (
      <div className="page-container space-y-6 py-12" aria-busy aria-label="Carregando notícia">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-14 w-full max-w-3xl" />
        <Skeleton className="h-5 w-full max-w-2xl" />
        <Skeleton className="aspect-[21/9] w-full" />
      </div>
    )
  }
  if (error) return <LoadError onRetry={reload} />

  const article = data?.article
  if (!article) {
    return (
      <div className="page-container py-16">
        <EmptyState
          icon={SearchXIcon}
          title="Notícia não encontrada"
          description="Ela pode ter sido removida ou o endereço está incorreto."
          action={
            <Button asChild variant="outline">
              <Link href="/noticias">Ver todas as notícias</Link>
            </Button>
          }
        />
      </div>
    )
  }

  // Notícia fechada não tem texto para quem não assina: o Google não aceita
  // anúncio em página sem conteúdo (e quem assina não vê anúncio).
  const showAds = article.access !== "subscribers"

  return (
    <article>
      {showAds ? <AdBanner place="top" className="pb-0" /> : null}
      {showAds ? (
        <WithSideAds>
          <ArticleView article={article} />
        </WithSideAds>
      ) : (
        <ArticleView article={article} />
      )}

      <CommentsSection articleId={article.id} articleSlug={article.slug} />

      {data.related.length ? (
        <aside aria-labelledby="relacionadas" className="border-t bg-muted/50 py-14 sm:py-20">
          <div className="page-container">
            <h2 id="relacionadas" className="type-h2">
              Continue lendo
            </h2>
            <RevealGroup className="mt-8 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {data.related.map((item, index) => (
                <RevealItem key={item.id}>
                  <ArticleCard
                    article={item}
                    size="small"
                    showImage
                    variant={(index % 3) as 0 | 1 | 2}
                  />
                </RevealItem>
              ))}
            </RevealGroup>
          </div>
        </aside>
      ) : null}
      {showAds ? <AdBanner place="bottom" /> : null}
    </article>
  )
}

/**
 * Página /noticia: lê ?slug= da URL. Também atende /noticia/{slug} quando a
 * notícia é mais nova que o último build (ver "rewrites" no firebase.json).
 */
export function ArticleReaderFromQuery() {
  const query = useSearchParams().get("slug")
  const path = usePathname().match(/^\/noticia\/([a-z0-9-]+)\/?$/)?.[1]
  const slug = query ?? path ?? ""
  // key: trocar de notícia remonta a página (as animações de entrada rodam de novo).
  return <ArticleReader key={slug} slug={slug} />
}
