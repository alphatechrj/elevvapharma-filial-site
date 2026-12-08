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

/** Texto pronto para o privado do cliente. Muda conforme o status: reservado pede o Pix e o comprovante; pago confirma; entregue agradece. */
export function mensagemPedido(p: AcaoPedido, dinamica: string, cfg: AcoesConfig | null) {
  const nome = primeiroNome(p.cliente_nome) || p.cliente_nome
  const L: string[] = []
  const itens = () => {
    L.push('🛍️ *Itens*')
    for (const i of p.itens) L.push(`• ${i.qtd}x ${i.produto_nome} — ${real(i.valor)}`)
    L.push('', `*Total: ${real(p.total)}*`)
  }
  const envio = () => {
    if (p.envio === 'motoboy') L.push('', '🛵 *Entrega por motoboy:* vamos combinar aqui o melhor dia e horário para você.')
    else if (p.envio === 'sedex') L.push('', '📦 *Envio por Sedex:* assim que postarmos, te mando o código de rastreio aqui.')
  }

  if (p.status === 'pago') {
    L.push(`Olá, ${nome}! 💜`, '', `Recebemos o seu pagamento ✅ O pedido *#${p.numero}* da *${dinamica}* está confirmado.`, '')
    itens(); envio()
    L.push('', 'Obrigado pela compra! Qualquer dúvida, é só chamar. 😊')
  } else if (p.status === 'entregue') {
    L.push(`Olá, ${nome}! 💜`, '', `Seu pedido *#${p.numero}* da *${dinamica}* foi entregue ✅`, '',
      'Muito obrigado pela confiança! Se puder, conta pra gente o que achou. Até a próxima dinâmica! 😊')
  } else {
    L.push(`Olá, ${nome}! Tudo bem? 💜`, '', `Aqui está o resumo do seu pedido *#${p.numero}* na *${dinamica}*:`, '')
    itens()
    L.push('')
    if (cfg?.pix_chave) {
      L.push('💳 *Pagamento por Pix*', `Chave: ${cfg.pix_chave}`)
      if (cfg.pix_recebedor) L.push(`Nome: ${cfg.pix_recebedor}`)
    } else L.push('💳 Já te envio aqui os dados para o pagamento.')
    L.push('', `📎 Depois de pagar, *envie o comprovante aqui nesta conversa*. Assim que confirmarmos, seu pedido fica garantido.`)
    envio()
    L.push('', 'Obrigado por participar! Qualquer dúvida, é só chamar. 😊')
  }
  return L.join('\n')
}

export const faltaPagar = (p: AcaoPedido) => p.status === 'reservado'
export const faltaEntregar = (p: AcaoPedido) => p.status === 'reservado' || p.status === 'pago'
