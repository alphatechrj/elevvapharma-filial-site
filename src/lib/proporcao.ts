import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react'
import type { Product } from './types'

/** Formato da maioria das fotos da loja (deitada, 4:3): reserva o espaço certo antes de a foto carregar. */
export const PROPORCAO_PADRAO = 4 / 3
/** Fotos muito altas ou muito largas param nestes limites, para um card não ficar desproporcional; a sobra é dissolvida. */
export const limitar = (r: number) => Math.min(1.5, Math.max(0.8, r))

// O formato de cada foto fica guardado no aparelho: na próxima visita o card já abre no tamanho certo, sem pular.
const CHAVE = 'elevva-proporcoes'
const chaveDe = (url: string) => url.slice(-36)
const ler = (): Record<string, number> => {
  try { const v = JSON.parse(localStorage.getItem(CHAVE) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} }
}
let guardadas: Record<string, number> | null = null
const mapa = () => (guardadas ??= ler())

/** Largura ÷ altura da foto do produto (já dentro dos limites) e a função que mede quando ela carrega. */
export function useProporcao(p: Product | null | undefined, index = 0) {
  const url = p?.images?.[index]?.url ?? ''
  const [medida, setMedida] = useState<{ url: string; r: number } | null>(null)
  const salva = medida?.url === url ? medida.r : url ? mapa()[chaveDe(url)] : undefined
  const medir = useCallback((e: SyntheticEvent<HTMLElement>) => {
    const i = e.target as HTMLImageElement
    if (!url || !i.naturalWidth) return
    const r = Math.round((i.naturalWidth / i.naturalHeight) * 1000) / 1000
    setMedida((m) => (m?.url === url && m.r === r ? m : { url, r }))
    if (mapa()[chaveDe(url)] === r) return
    mapa()[chaveDe(url)] = r
    try { localStorage.setItem(CHAVE, JSON.stringify(Object.fromEntries(Object.entries(mapa()).slice(-200)))) } catch { /* sem espaço: mede de novo na próxima */ }
  }, [url])
  return { proporcao: limitar(typeof salva === 'number' && salva > 0 ? salva : PROPORCAO_PADRAO), medir }
}

/** Formato da foto dividido pelo do espaço onde ela está (1 = encaixe perfeito). Acompanha mudanças de tamanho do espaço. */
export function useEncaixe<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [r, setR] = useState(1)
  const medir = useCallback(() => {
    const i = ref.current?.querySelector('img')
    if (!i?.naturalWidth || !i.clientHeight) return
    const novo = (i.naturalWidth / i.naturalHeight) / (i.clientWidth / i.clientHeight)
    setR(Math.abs(novo - 1) <= 0.03 ? 1 : novo)
  }, [])
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return
    const o = new ResizeObserver(medir)
    o.observe(ref.current)
    return () => o.disconnect()
  }, [medir])
  return { ref, r, medir }
}
