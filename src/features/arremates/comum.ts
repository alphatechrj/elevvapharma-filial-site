import type { AcaoEnvio, AcaoPedido, AcaoStatus, AcoesConfig } from '../../lib/types'
import { brl } from '../../lib/format'
import { primeiroNome } from '../../../convex/lib/regras'

export const STATUS_ACAO: Record<AcaoStatus, { rotulo: string; cls: string }> = {
  reservado: { rotulo: 'Reservado', cls: 'bg-amber-400/15 text-amber-200 ring-amber-400/40' },
  pago: { rotulo: 'Pago', cls: 'bg-sky-400/15 text-sky-200 ring-sky-400/40' },
  entregue: { rotulo: 'Entregue', cls: 'bg-emerald-400/15 text-emerald-200 ring-emerald-400/40' },
  cancelado: { rotulo: 'Cancelado', cls: 'bg-white/5 text-white/40 ring-white/10' },
}
export const ENVIO: Record<AcaoEnvio, string> = { motoboy: 'Motoboy', sedex: 'Sedex' }

/** Valor em R$ sem o espaço especial do Intl (cola certo no WhatsApp). */
const real = (v: number) => brl(v).replace(/ /g, ' ')

/** Texto pronto para o privado do cliente: itens, total, Pix e envio. */
export function mensagemPedido(p: AcaoPedido, dinamica: string, cfg: AcoesConfig | null) {
  const linhas = [
    `Olá, ${primeiroNome(p.cliente_nome) || p.cliente_nome}! Seu pedido #${p.numero} na ${dinamica}:`,
    ...p.itens.map((i) => `• ${i.qtd}x ${i.produto_nome} — ${real(i.valor)}`),
    `Total: ${real(p.total)}`,
  ]
  if (cfg?.pix_chave) linhas.push(`Pix: ${cfg.pix_chave}${cfg.pix_recebedor ? ` (${cfg.pix_recebedor})` : ''}`)
  if (p.envio) linhas.push(`Envio: ${ENVIO[p.envio]}`)
  return linhas.join('\n')
}

export const unidades = (n: number) => `${n} ${n === 1 ? 'unidade' : 'unidades'}`
export const faltaPagar = (p: AcaoPedido) => p.status === 'reservado'
export const faltaEntregar = (p: AcaoPedido) => p.status === 'reservado' || p.status === 'pago'
