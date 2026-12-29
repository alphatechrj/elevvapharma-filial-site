import { create } from 'zustand'

/** Texto da busca do catálogo: o campo aparece na página e, ao rolar, também no topo fixo. */
export const useBusca = create<{ q: string; setQ: (q: string) => void }>((set) => ({ q: '', setQ: (q) => set({ q }) }))
