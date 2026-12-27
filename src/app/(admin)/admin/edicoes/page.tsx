import type { Metadata } from "next"

import { PageHeader } from "@/components/shared/page-header"
import { EditionsManager } from "@/features/editions/components/editions-manager"

export const metadata: Metadata = { title: "Edições" }

export default function AdminEditionsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        overline="Redação"
        title="Edições"
        description="O jornal completo em PDF ou Word, para ler na tela. Você escolhe se é para todos ou só para assinantes."
      />
      <EditionsManager />
    </div>
  )
}
