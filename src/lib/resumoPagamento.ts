/**
 * Total do resumo da finalização (site e link), de acordo com a forma escolhida: o mesmo valor da lista de parcelas,
 * para o cliente não ler um total acima do botão e outro no cartão.
 */
import { brl } from './format'
import type { PayMethod } from './types'
import type { Simulacao } from '../../convex/lib/parcelamento'

/** inclusa = valor certo no total; estimada = no total, mas confirmada no atendimento; fora = sem valor; null = ainda sem CEP válido */
export type EntregaNoTotal = 'inclusa' | 'estimada' | 'fora' | null

export interface ResumoPagamento {
  rotulo: string
  /** em reais; null = calculando as parcelas */
  valor: number | null
  detalhe: string | null
}

export function resumoPagamento({ sim, forma, parcelas, base, entrega }: {
  /** null = calculando */
  sim: Simulacao | null
  forma: PayMethod
  parcelas: number
  /** produtos + entrega com valor, em reais, sem a taxa do cartão */
  base: number
  entrega: EntregaNoTotal
}): ResumoPagamento {
  const comEntrega = entrega === 'inclusa' ? 'a entrega' : entrega === 'estimada' ? 'a entrega estimada' : null
  if (forma === 'pix') return { rotulo: 'Total no Pix', valor: base, detalhe: comEntrega && `Já com ${comEntrega}` }
  if (!sim) return { rotulo: 'Total no cartão', valor: null, detalhe: null }
  const o = sim.opcoes.find((x) => x.parcelas === parcelas)
  // link com crédito já escolhido e sem taxas cadastradas: não há valor simulado
  if (!o) return { rotulo: 'Total', valor: base, detalhe: `${comEntrega ? `Já com ${comEntrega}` : 'Valor'}, sem as taxas do cartão` }
  const inclui = [o.semJuros ? null : 'a taxa do cartão', comEntrega].filter(Boolean).join(' e ')
  return {
    rotulo: 'Total no cartão',
    valor: o.totalCentavos / 100,
    detalhe: `${o.parcelas}x de ${brl(o.valorParcelaCentavos / 100)}${o.semJuros ? ' sem juros' : ''}${inclui ? `, já com ${inclui}` : ''}`,
  }
}
