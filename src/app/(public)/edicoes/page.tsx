import type { Metadata } from "next"

import { Reveal } from "@/components/shared/reveal"
import { EditionsList } from "@/features/editions/components/editions-list"

export const metadata: Metadata = {
  title: "Edições",
  description: "Leia as edições completas do jornal na tela, página por página.",
}

export default function EditionsPage() {
  return (
    <div className="page-container py-10 sm:py-14">
      <Reveal as="header" className="max-w-3xl">
        <p className="type-overline text-brand">Edições</p>
        <h1 className="type-h1 mt-3">O jornal completo, página por página</h1>
      </Reveal>
      <div className="mt-12 lg:mt-16">
        <EditionsList />
      </div>
    </div>
  )
}
