import { brl } from '../../lib/format'
import { cx } from '../../components/ui'
import { paraCentavos, maiorParcelamento } from '../../../convex/lib/parcelamento'
import { useSimulacaoLocal } from '../../lib/parcelamento'

/** "ou em até Nx de R$ X no cartão": maior parcelamento que respeita a parcela mínima. Some se não houver cartão.
 *  `curta`: "até Nx de R$ X", para os cards do catálogo. */
export function ParcelaLinha({ valor, className, curta }: { valor: number; className?: string; curta?: boolean }) {
  const sim = useSimulacaoLocal(paraCentavos(valor))
  const o = sim ? maiorParcelamento(sim) : null
  if (!o) return null
  return (
    <span className={cx('block text-xs text-white/60', className)}>
      {curta ? 'até' : 'ou em até'} {o.parcelas}x de {brl(o.valorParcelaCentavos / 100)}{o.semJuros ? ' sem juros' : ''}{curta ? '' : ' no cartão'}
    </span>
  )
}
