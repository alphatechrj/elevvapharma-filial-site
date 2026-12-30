/**
 * Simulador de parcelas: contrato do site com o servidor (Convex) e versão do modo demonstração.
 * As consultas são "observadas": quando o ADM salva taxas novas, o site recebe o valor novo sozinho.
 */
import type { ConvexClient } from 'convex/browser'
import { api as fn } from '../../../convex/_generated/api'
import {
  BANCOS_PADRAO, LIMITE_PARCELAS, recusaParcelamento, REGRAS_PADRAO, simular, taxasUsadas,
  type BancoTaxas, type RegrasParcelamento, type Simulacao,
} from '../../../convex/lib/parcelamento'

/** Regras públicas: a taxa usada em cada Nx (posição 0 = 1x) e as regras gerais. */
export interface RegrasPublicas { taxas: (number | null)[]; regras: RegrasParcelamento }
export interface BancoPainel extends BancoTaxas { id: string | null }
export interface PainelParcelamento extends RegrasParcelamento { bancos: BancoPainel[]; atualizadoEm: string | null }
export type SalvarParcelamento = RegrasParcelamento & { bancos: BancoPainel[] }

export interface ParcelamentoApi {
  /** Observa as regras públicas (linha "ou em até Nx" do produto). Devolve a função que para de observar. */
  observarRegras(cb: (r: RegrasPublicas) => void): () => void
  /** Observa a simulação do checkout para um total em centavos (produtos + frete). */
  observarSimulacao(totalCentavos: number, cb: (s: Simulacao) => void): () => void
  /** ADM: taxas de cada banco, regras e última atualização. */
  painel(): Promise<PainelParcelamento>
  /** ADM: salva tudo de uma vez. Devolve a data da atualização. */
  salvar(d: SalvarParcelamento): Promise<string>
}

export function makeParcelamentoConvex(
  cx: ConvexClient,
  q: <T>(ref: any, args?: any) => Promise<T>,
  m: <T>(ref: any, args?: any) => Promise<T>,
): ParcelamentoApi {
  return {
    observarRegras(cb) { return cx.onUpdate(fn.parcelamento.regras, {}, (r) => cb(r as RegrasPublicas), () => { /* sem simulação: só o Pix */ }) },
    observarSimulacao(totalCentavos, cb) {
      return cx.onUpdate(fn.parcelamento.simularParcelas, { totalCentavos }, (s) => cb(s as Simulacao),
        () => cb({ pixCentavos: totalCentavos, opcoes: [] }) /* simulação fora do ar: o crédito continua com o seletor simples */)
    },
    async painel() { return q<PainelParcelamento>(fn.parcelamento.painel) },
    async salvar(d) {
      return m<string>(fn.parcelamento.salvar, {
        bancos: d.bancos.map((b) => ({ id: b.id, banco: b.banco, ativo: b.ativo, taxas: b.taxas })),
        semJurosAte: d.semJurosAte, parcelaMinimaCentavos: d.parcelaMinimaCentavos, maxParcelas: d.maxParcelas,
      })
    },
  }
}

/** Modo demonstração: guarda só neste navegador, com as mesmas regras do servidor. */
export function makeParcelamentoDemo(isAdmin: () => boolean, maxLoja: () => number, setMaxLoja: (n: number) => void): ParcelamentoApi {
  const KEY = 'elevva-demo-parcelamento'
  type Salvo = PainelParcelamento
  const inicial = (): Salvo => ({ bancos: BANCOS_PADRAO.map((b, i) => ({ ...b, id: `b${i + 1}` })), ...REGRAS_PADRAO, atualizadoEm: null })
  const ler = (): Salvo => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? inicial() } catch { return inicial() } }
  const ouvintes = new Set<() => void>()
  const publicas = (): RegrasPublicas => {
    const s = ler()
    return {
      taxas: taxasUsadas(s.bancos).map((t) => t.taxa),
      regras: { semJurosAte: s.semJurosAte, parcelaMinimaCentavos: s.parcelaMinimaCentavos, maxParcelas: Math.min(s.maxParcelas, maxLoja() || LIMITE_PARCELAS) },
    }
  }
  const observar = (enviar: () => void) => { enviar(); ouvintes.add(enviar); return () => { ouvintes.delete(enviar) } }
  return {
    observarRegras(cb) { return observar(() => cb(publicas())) },
    observarSimulacao(total, cb) { return observar(() => { const r = publicas(); cb(simular(total, r.taxas, r.regras)) }) },
    async painel() { if (!isAdmin()) throw new Error('Sem permissão'); return structuredClone(ler()) },
    async salvar(d) {
      if (!isAdmin()) throw new Error('Sem permissão')
      const bancos = d.bancos.map((b, i) => ({ ...b, id: b.id ?? `b${Date.now()}${i}`, banco: b.banco.trim() }))
      const recusa = recusaParcelamento(bancos, d)
      if (recusa) throw new Error(recusa)
      const t = new Date().toISOString()
      try { localStorage.setItem(KEY, JSON.stringify({ bancos, semJurosAte: d.semJurosAte, parcelaMinimaCentavos: d.parcelaMinimaCentavos, maxParcelas: d.maxParcelas, atualizadoEm: t })) } catch { /* noop */ }
      setMaxLoja(d.maxParcelas)
      ouvintes.forEach((f) => f())
      return t
    },
  }
}
