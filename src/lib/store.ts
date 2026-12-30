import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useEffect, useState, useCallback } from 'react'
import { api } from './api'
import { salvarConteudo } from './conteudoSalvo'
import { abreNaVitrine, guardarVitrine, vitrineSalva } from './vitrineSalva'
import type { CartLine, Category, Product, Profile, Reservation, Settings } from './types'

// ---------- carrinho ----------
interface CartState {
  lines: CartLine[]
  add: (id: string, qtd?: number, max?: number) => void
  set: (id: string, qtd: number) => void
  /** Oferta: o produto tem uma linha só; escolher a quantidade troca a linha (não soma). */
  escolher: (id: string, qtd: number) => void
  remove: (id: string) => void
  clear: () => void
}
export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      add: (id, qtd = 1, max = 99) =>
        set((s) => {
          const cur = s.lines.find((l) => l.product_id === id)
          if (cur) return { lines: s.lines.map((l) => (l.product_id === id ? { ...l, qtd: Math.min(max, l.qtd + qtd) } : l)) }
          return { lines: [...s.lines, { product_id: id, qtd: Math.min(max, qtd) }] }
        }),
      set: (id, qtd) => set((s) => ({ lines: qtd <= 0 ? s.lines.filter((l) => l.product_id !== id) : s.lines.map((l) => (l.product_id === id ? { ...l, qtd } : l)) })),
      escolher: (id, qtd) =>
        set((s) => ({
          lines: s.lines.some((l) => l.product_id === id)
            ? s.lines.map((l) => (l.product_id === id ? { ...l, qtd } : l))
            : [...s.lines, { product_id: id, qtd }],
        })),
      remove: (id) => set((s) => ({ lines: s.lines.filter((l) => l.product_id !== id) })),
      clear: () => set({ lines: [] }),
    }),
    { name: 'nexus-cart' },
  ),
)

// ---------- catálogo ----------
interface CatalogState {
  loaded: boolean
  /** false enquanto a tela usa a vitrine guardada no aparelho ou a cópia rápida (até 1 min de idade); true depois da leitura direta do Convex */
  confirmado: boolean
  settings: Settings | null
  categories: Category[]
  products: Product[]
  reservations: Reservation[]
  error: string | null
  load: () => Promise<void>
}
let pediuRapido = false
// quem já visitou a loja abre direto nos produtos (o modo demonstração não tem cópia rápida e não usa isto)
const guardada = api.catalogoRapido && abreNaVitrine(location.pathname) ? vitrineSalva() : null
export const useCatalog = create<CatalogState>((set) => ({
  loaded: false, confirmado: false, settings: null, categories: [], products: [], reservations: [], error: null,
  ...(guardada && { ...guardada, loaded: true }),
  load: async () => {
    if (!pediuRapido) {
      pediuRapido = true
      // 1ª abertura: a cópia que já desceu junto com a página mostra a vitrine; a leitura direta, abaixo, troca pelos dados do momento
      api.catalogoRapido?.().then((c) => { if (c) { guardarVitrine(c); salvarConteudo(c.settings.conteudo); set((st) => (st.confirmado ? {} : { ...c, loaded: true, error: null })) } }).catch(() => { /* segue só com o Convex */ })
    }
    try {
      // os textos do site chegam primeiro e já liberam o topo da tela inicial; o resto vem em paralelo
      const pSettings = api.getSettings()
      pSettings.then((settings) => { salvarConteudo(settings?.conteudo); set((st) => (st.loaded ? {} : { settings })) }).catch(() => { /* o erro aparece pelo Promise.all */ })
      const [settings, categories, products, reservations] = await Promise.all([
        pSettings, api.listCategories(), api.listProducts(), api.listReservations(),
      ])
      set({ settings, categories, products, reservations, loaded: true, confirmado: true, error: null })
    } catch (e: any) {
      // com produtos na tela, uma falha passageira não apaga a vitrine (o pedido confere preço e estoque no servidor)
      set((st) => (st.products.length ? { loaded: true } : { error: e.message ?? String(e), loaded: true }))
    }
  },
}))

/** Situação de estoque de um produto para o cliente. */
export function stockState(p: Product, reservations: Reservation[]) {
  const r = reservations.find((x) => x.product_id === p.id)
  if (p.estoque > 0) return { kind: p.estoque <= 2 ? ('poucas' as const) : ('ok' as const), disponivel: p.estoque, reserva: r }
  if (r) return { kind: 'reservado' as const, disponivel: 0, reserva: r }
  return { kind: 'esgotado' as const, disponivel: 0, reserva: undefined }
}

// ---------- sessão da equipe ----------
export function useSession() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const refresh = useCallback(async () => {
    setProfile(await api.currentProfile())
    setLoading(false)
  }, [])
  useEffect(() => {
    refresh()
    return api.onAuthChange(refresh)
  }, [refresh])
  return { profile, loading, refresh }
}
