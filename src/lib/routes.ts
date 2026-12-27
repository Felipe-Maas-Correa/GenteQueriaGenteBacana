/**
 * Endereços das páginas com conteúdo do banco.
 *
 * O site é publicado como exportação estática no Firebase Hosting (plano
 * gratuito), que não executa servidor. Por isso as páginas de notícia e de
 * edição recebem o identificador por parâmetro (?slug= / ?id=) em vez de um
 * segmento dinâmico na URL.
 *
 * A exceção é /noticia/{slug}, o endereço de compartilhar: o build cria uma
 * página pronta para cada notícia publicada (app/(public)/noticia/[slug]).
 */
export const routes = {
  article: (slug: string) => `/noticia?slug=${encodeURIComponent(slug)}`,
  /** Link para fora do site (WhatsApp, Google): mostra título e foto. */
  shareArticle: (slug: string) => `/noticia/${encodeURIComponent(slug)}`,
  edition: (id: string) => `/edicao?id=${encodeURIComponent(id)}`,
  editArticle: (id: string) => `/admin/noticias/editar?id=${encodeURIComponent(id)}`,
  payment: (invoiceId: string) => `/pagamento?fatura=${encodeURIComponent(invoiceId)}`,
  editSubscriber: (id: string) => `/admin/assinantes/editar?id=${encodeURIComponent(id)}`,
}
