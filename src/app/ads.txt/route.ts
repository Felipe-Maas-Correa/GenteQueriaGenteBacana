import { adsConfig } from "@/lib/ads"

export const dynamic = "force-static"

/** /ads.txt: diz ao Google quem pode vender anúncios neste site. */
export function GET() {
  const publisher = adsConfig.client.replace(/^ca-/, "")
  const body = publisher
    ? `google.com, ${publisher}, DIRECT, f08c47fec0942fa0\n`
    : "# Nenhum vendedor de anúncios autorizado ainda.\n"
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } })
}
