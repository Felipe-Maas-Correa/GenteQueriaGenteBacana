import type { Metadata } from "next"

import { Reveal } from "@/components/shared/reveal"
import { AdBanner, WithSideAds } from "@/features/ads/ads"
import { NewsIndex } from "@/features/news/components/public-views"

export const metadata: Metadata = {
  title: "Notícias",
  description: "Todas as notícias do portal, organizadas por editoria.",
}

export default function NewsIndexPage() {
  return (
    <>
      <AdBanner place="top" className="pb-0" />
      <WithSideAds>
        <div className="page-container py-10 sm:py-14">
          <Reveal as="header" className="max-w-3xl">
            <p className="type-overline text-brand">Notícias</p>
            <h1 className="type-h1 mt-3">Tudo o que publicamos, por editoria</h1>
          </Reveal>
          <div className="mt-12 lg:mt-16">
            <NewsIndex />
          </div>
        </div>
      </WithSideAds>
      <AdBanner place="bottom" />
    </>
  )
}
