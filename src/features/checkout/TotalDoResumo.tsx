import { brl } from '../../lib/format'
import type { ThankYouSummary } from './CheckoutForm'

type Resumo = Pick<ThankYouSummary, 'total' | 'entrega' | 'motoboy'>

/** O total do pedido no servidor não leva o motoboy: aqui ele entra na conta, para bater com o que o checkout mostrou. */
export const totalComEntrega = (o: Resumo) => o.total + (o.entrega === 'motoboy' ? o.motoboy ?? 0 : 0)

/** Linha final do resumo do pedido, na tela de agradecimento. */
export function TotalDoResumo({ o }: { o: Resumo }) {
  const rotulo = o.entrega === 'sedex' ? 'Total' : o.entrega === 'motoboy' && o.motoboy ? 'Total com a entrega' : 'Total (sem frete)'
  return (
    <div className="mt-3 flex items-center justify-between rounded-2xl bg-white/[.04] px-4 py-3 ring-1 ring-white/10">
      <span className="text-white/70">{rotulo}</span>
      <span className="font-display text-xl font-bold text-gold">{brl(totalComEntrega(o))}</span>
    </div>
  )
}
