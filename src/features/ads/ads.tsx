"use client"

import { useEffect, useRef } from "react"

import { useCanReadExclusive } from "@/features/billing/use-exclusive-access"
import { useMediaQuery } from "@/hooks/use-media-query"
import { adsConfig, type AdPlace } from "@/lib/ads"
import { cn } from "@/lib/utils"

type AdsQueue = unknown[] & { requestNonPersonalizedAds?: number }
declare global {
  interface Window {
    adsbygoogle?: AdsQueue
  }
}

/** No computador de quem desenvolve aparece só uma caixa de exemplo. */
const isDev = process.env.NODE_ENV === "development"

/** Anúncios só para quem não assina (a equipe também não vê). */
function useShowAd(place: AdPlace): boolean {
  // null = ainda conferindo: espera, para o assinante nunca ver um anúncio piscar.
  const subscriber = useCanReadExclusive()
  const ready = isDev || Boolean(adsConfig.client && adsConfig.slots[place])
  return ready && subscriber === false
}

let script: Promise<void> | null = null

/** Carrega o script do Google uma vez, e só quando há anúncio para mostrar. */
function loadAdsense(): Promise<void> {
  script ??= new Promise((resolve, reject) => {
    window.adsbygoogle ??= []
    if (!adsConfig.personalized) window.adsbygoogle.requestNonPersonalizedAds = 1
    const element = document.createElement("script")
    element.async = true
    element.crossOrigin = "anonymous"
    element.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsConfig.client}`
    element.onload = () => resolve()
    element.onerror = () => reject(new Error("AdSense bloqueado"))
    document.head.append(element)
  })
  return script
}

/** Tamanhos fixos: o espaço já nasce reservado e a página não pula. */
const sizeClass: Record<AdPlace, string> = {
  top: "h-[100px] w-[320px] md:h-[60px] md:w-[468px] lg:h-[90px] lg:w-[728px] xl:w-[970px]",
  bottom: "h-[250px] w-[300px] lg:h-[90px] lg:w-[728px] xl:w-[970px]",
  side: "h-[250px] w-[300px] [@media(min-height:50rem)]:h-[600px]",
}

function AdUnit({ place }: { place: AdPlace }) {
  const ref = useRef<HTMLModElement>(null)

  useEffect(() => {
    if (isDev) return
    let active = true
    loadAdsense()
      .then(() => {
        const unit = ref.current
        if (!active || !unit || unit.dataset.requested) return
        unit.dataset.requested = "true"
        window.adsbygoogle?.push({})
      })
      // Bloqueador de anúncios ou falha do Google: a notícia segue normal.
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return (
    // Sem anúncio disponível, o Google marca "unfilled" e o espaço some.
    <div className="mx-auto w-fit max-w-full has-[[data-ad-status=unfilled]]:hidden">
      <p className="mb-1.5 text-center font-sans text-[0.6875rem] text-muted-foreground">Publicidade</p>
      {isDev ? (
        <div
          className={cn(
            sizeClass[place],
            "grid max-w-full place-items-center border border-dashed bg-muted/60 text-xs text-muted-foreground"
          )}
        >
          Espaço para anúncio do Google
        </div>
      ) : (
        <ins
          ref={ref}
          className={cn("adsbygoogle inline-block", sizeClass[place])}
          data-ad-client={adsConfig.client}
          data-ad-slot={adsConfig.slots[place]}
        />
      )}
    </div>
  )
}

/** Faixa horizontal: no alto da página ou perto do rodapé. */
export function AdBanner({ place, className }: { place: "top" | "bottom"; className?: string }) {
  if (!useShowAd(place)) return null
  return (
    <aside aria-label="Publicidade" className={cn("page-container py-6 print:hidden", className)}>
      <AdUnit place={place} />
    </aside>
  )
}

/**
 * Conteúdo com um anúncio na coluna da direita, que acompanha a rolagem. Só em
 * telas largas; nas outras (e para assinantes) o conteúdo fica como sempre foi.
 */
export function WithSideAd({ children, className }: { children: React.ReactNode; className?: string }) {
  const show = useShowAd("side")
  const wide = useMediaQuery("(min-width: 80rem)")
  const side = show && wide
  return (
    <div
      className={cn(
        side && "page-container grid grid-cols-[minmax(0,1fr)_300px] gap-10 [&_.page-container]:px-0",
        className
      )}
    >
      <div className="min-w-0">{children}</div>
      {side ? (
        <aside aria-label="Publicidade" className="pt-10 pb-16 print:hidden">
          <div className="sticky top-[calc(var(--topbar-h)+1.5rem)]">
            <AdUnit place="side" />
          </div>
        </aside>
      ) : null}
    </div>
  )
}
