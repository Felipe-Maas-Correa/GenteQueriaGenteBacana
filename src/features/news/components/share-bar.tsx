"use client"

import { useSyncExternalStore } from "react"
import { LinkIcon, MessageCircleIcon, Share2Icon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { routes } from "@/lib/routes"
import { siteConfig } from "@/lib/site"
import { cn } from "@/lib/utils"

const noop = () => () => {}

/** Compartilhar a notícia: WhatsApp, copiar link e o menu do próprio celular. */
export function ShareBar({ slug, title, className }: { slug: string; title: string; className?: string }) {
  const canShare = useSyncExternalStore(noop, () => typeof navigator.share === "function", () => false)
  const url = new URL(routes.shareArticle(slug), siteConfig.url).href

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Link copiado.")
    } catch {
      toast.error("Não foi possível copiar o link.")
    }
  }

  return (
    <div role="group" aria-label="Compartilhar notícia" className={cn("flex flex-wrap items-center gap-2 print:hidden", className)}>
      <Button asChild size="sm" className="bg-[#0b7a4b] text-white hover:bg-[#096640]">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`*${title}*\n${url}`)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircleIcon />
          WhatsApp
        </a>
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={copy}>
        <LinkIcon />
        Copiar link
      </Button>
      {canShare ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          // Fechar o menu sem escolher nada também cai no catch: não é erro.
          onClick={() => navigator.share({ title, url }).catch(() => {})}
        >
          <Share2Icon />
          Mais opções
        </Button>
      ) : null}
    </div>
  )
}
