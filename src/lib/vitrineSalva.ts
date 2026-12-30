import type { Category, Product, Reservation, Settings } from './types'

/**
 * Vitrine da última visita, guardada no aparelho: quem já é cliente abre a loja e vê os produtos na hora, sem esperar a internet.
 * Em seguida a leitura normal troca pelos dados do momento, e o pedido sempre usa o preço e o estoque do banco.
 * Só guarda a cópia pública (/api/catalogo): a leitura direta, com a equipe logada, traz custos e configurações internas.
 */
export interface Vitrine { products: Product[]; categories: Category[]; settings: Settings; reservations: Reservation[] }

const CHAVE = 'elevva-vitrine'
/** Depois de 7 dias sem visita, espera os dados novos: preço antigo demais não aparece nem por um instante. */
export const VALE_MS = 7 * 86_400_000

export function guardarVitrine(c: Vitrine, agora = Date.now()) {
  if (!c.products.length) return
  try { localStorage.setItem(CHAVE, JSON.stringify({ em: agora, c })) } catch { /* sem espaço ou modo privado: só não guarda */ }
}

export function vitrineSalva(agora = Date.now()): Vitrine | null {
  try {
    const { em, c } = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') ?? {}
    if (!(em <= agora && agora - em <= VALE_MS)) return null
    if (!c?.products?.length || !Array.isArray(c.categories) || !Array.isArray(c.reservations) || !c.settings) return null
    return { ...c, reservations: c.reservations.filter((r: Reservation) => Date.parse(r.libera_em) > agora) }
  } catch { return null }
}

/** Só a home e as categorias abrem com a vitrine guardada; produto, carrinho, checkout e painel esperam os dados do momento. */
export const abreNaVitrine = (caminho: string) => caminho === '/' || caminho.startsWith('/c/')
