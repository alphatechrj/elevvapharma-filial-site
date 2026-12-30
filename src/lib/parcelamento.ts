/** Ganchos do simulador de parcelas: atualizam sozinhos quando o ADM salva taxas novas ou o total muda. */
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { api } from './api'
import type { RegrasPublicas } from './api/parcelamento'
import { simular, type Simulacao } from '../../convex/lib/parcelamento'

// uma assinatura só para o site inteiro (vários cards de produto na tela), aberta enquanto alguém usa
const useRegras = create<{ r: RegrasPublicas | null }>(() => ({ r: null }))
let usuarios = 0
let parar: (() => void) | null = null

/** Regras públicas (taxa usada em cada Nx + regras gerais); null enquanto carrega. */
export function useRegrasParcelamento(): RegrasPublicas | null {
  const r = useRegras((s) => s.r)
  useEffect(() => {
    if (usuarios++ === 0) parar = api.parcelamento.observarRegras((r) => useRegras.setState({ r }))
    return () => { if (--usuarios === 0) { parar?.(); parar = null } }
  }, [])
  return r
}

/** Simulação local com as regras públicas (mesma função do servidor). Usada na linha do produto. */
export function useSimulacaoLocal(totalCentavos: number): Simulacao | null {
  const r = useRegrasParcelamento()
  return r ? simular(totalCentavos, r.taxas, r.regras) : null
}

/** Simulação do checkout, calculada no servidor (query `parcelamento.simularParcelas`). */
export function useSimulacao(totalCentavos: number): Simulacao | null {
  const [s, setS] = useState<{ total: number; sim: Simulacao } | null>(null)
  useEffect(() => {
    if (!(totalCentavos > 0)) return
    return api.parcelamento.observarSimulacao(totalCentavos, (sim) => setS({ total: totalCentavos, sim }))
  }, [totalCentavos])
  if (!(totalCentavos > 0)) return { pixCentavos: 0, opcoes: [] }
  // enquanto o servidor responde pelo total novo, não mostra valores do total antigo
  return s && s.total === totalCentavos ? s.sim : null
}
