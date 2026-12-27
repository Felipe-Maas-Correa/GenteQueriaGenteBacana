import type { Metadata } from "next"
import { Suspense } from "react"

import { EditionReaderFromQuery } from "@/features/editions/components/edition-reader"

export const metadata: Metadata = { title: "Edição do jornal" }

/** Leitor da edição: /edicao?id=… */
export default function EditionPage() {
  return (
    <Suspense>
      <EditionReaderFromQuery />
    </Suspense>
  )
}
