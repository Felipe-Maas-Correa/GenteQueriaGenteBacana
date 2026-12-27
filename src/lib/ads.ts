/**
 * Google AdSense. Estes códigos são públicos (aparecem em qualquer site com
 * anúncios). Sem eles, nenhum anúncio nem script do Google é carregado.
 *
 * Onde achar, em adsense.google.com:
 * - client: Conta › Informações da conta › ID do editor ("ca-pub-" + números).
 * - slots: Anúncios › Por bloco de anúncios › Display › data-ad-slot.
 *
 * Deixe os "Anúncios automáticos" DESLIGADOS no AdSense: são eles que criam
 * anúncios flutuantes e de tela cheia, fora dos espaços definidos aqui.
 *
 * Para ativar, o firebase.json (Content-Security-Policy) também precisa
 * liberar os endereços do Google; hoje ele bloqueia scripts de fora.
 */
export const adsConfig = {
  client: "",
  slots: { top: "", side: "", bottom: "" },
  /** false = anúncios sem perfil do leitor (o site ainda não pede consentimento). */
  personalized: false,
}

export type AdPlace = keyof typeof adsConfig.slots
