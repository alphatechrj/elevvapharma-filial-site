import { ChevronDown, CreditCard, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { brl } from '../../lib/format'
import { PixIcon } from '../../components/BrandIcons'
import { Field, Select, cx } from '../../components/ui'
import type { PayMethod } from '../../lib/types'
import type { Simulacao } from '../../../convex/lib/parcelamento'

/**
 * "Formas de pagamento" do checkout: Pix à vista em destaque e as parcelas do cartão com valor e total (simulação do
 * servidor). Só informativo: o pagamento é combinado depois, fora do site.
 */
export function FormasPagamento({ sim, forma, parcelas, setForma, setParcelas, formaTravada, parcelasTravadas, semSimulacaoMostraCredito, maxParcelas, freteForaDoTotal }: {
  /** null = calculando */
  sim: Simulacao | null
  forma: PayMethod
  parcelas: number
  setForma: (f: PayMethod) => void
  setParcelas: (n: number) => void
  /** link do vendedor com a forma já escolhida */
  formaTravada: PayMethod | null
  parcelasTravadas: number | null
  /** sem taxas cadastradas, o crédito continua disponível com o seletor simples (na filial, em todas as telas) */
  semSimulacaoMostraCredito: boolean
  maxParcelas: number
  /** frete a combinar ou motoboy sem valor: os valores não incluem a entrega */
  freteForaDoTotal: boolean
}) {
  const opcoes = sim?.opcoes ?? []
  const temCartao = opcoes.length > 0
  const [aberto, setAberto] = useState(forma === 'credito')
  const travadoCredito = formaTravada === 'pix'
  const travadoPix = formaTravada === 'credito'

  // a lista mudou (total, frete ou taxas novas): mantém uma escolha que exista
  useEffect(() => {
    if (!sim || forma !== 'credito') return
    if (temCartao) {
      if (parcelasTravadas || opcoes.some((o) => o.parcelas === parcelas)) return
      const menorOuIgual = [...opcoes].reverse().find((o) => o.parcelas <= parcelas)
      setParcelas((menorOuIgual ?? opcoes[0]).parcelas)
    } else if (!semSimulacaoMostraCredito && !formaTravada) setForma('pix')
  }, [sim]) // eslint-disable-line react-hooks/exhaustive-deps

  const radio = (ativo: boolean) => (
    <span className={cx('grid size-4 shrink-0 place-items-center rounded-full ring-1', ativo ? 'ring-cyan-300' : 'ring-white/30')}>
      {ativo && <span className="size-2 rounded-full bg-cyan-300" />}
    </span>
  )

  return (
    <div className="flex flex-col gap-3">
      {/* Pix à vista: sempre a opção mais barata */}
      <button type="button" role="radio" aria-checked={forma === 'pix'} disabled={travadoPix} onClick={() => setForma('pix')}
        className={cx('flex items-center gap-3 rounded-2xl p-4 text-left ring-1 transition disabled:opacity-30',
          forma === 'pix' ? 'bg-cyan-400/15 ring-cyan-300 glow-ring' : 'bg-white/5 ring-white/10 hover:ring-white/25')}>
        {radio(forma === 'pix')}
        <PixIcon className="size-6 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Pix à vista</span>
          <span className="block text-[11px] text-emerald-300">Melhor preço</span>
        </span>
        <span className="font-display text-lg">{sim ? (sim.pixCentavos > 0 ? brl(sim.pixCentavos / 100) : '') : <Loader2 className="size-4 animate-spin" />}</span>
      </button>

      {/* Cartão: lista de parcelas (accordion) */}
      {temCartao && (
        <div className={cx('rounded-2xl ring-1 transition', forma === 'credito' ? 'bg-cyan-400/[.07] ring-cyan-300/60' : 'bg-white/5 ring-white/10')}>
          <button type="button" aria-expanded={aberto} disabled={travadoCredito} onClick={() => setAberto(!aberto)}
            className="flex w-full items-center gap-3 p-4 text-left disabled:opacity-30">
            <CreditCard className="size-6 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">Cartão de crédito</span>
              <span className="block text-[11px] text-white/60">
                {forma === 'credito' && opcoes.find((o) => o.parcelas === parcelas)
                  ? `Escolhido: ${parcelas}x de ${brl(opcoes.find((o) => o.parcelas === parcelas)!.valorParcelaCentavos / 100)}`
                  : `em até ${opcoes[opcoes.length - 1].parcelas}x`}
              </span>
            </span>
            <ChevronDown className={cx('size-4 transition', aberto && 'rotate-180')} />
          </button>
          {aberto && !travadoCredito && (
            <div role="radiogroup" aria-label="Parcelas no cartão" className="flex flex-col gap-1 px-2 pb-2">
              {opcoes.map((o) => {
                const ativo = forma === 'credito' && parcelas === o.parcelas
                const bloqueado = !!parcelasTravadas && parcelasTravadas !== o.parcelas
                return (
                  <button key={o.parcelas} type="button" role="radio" aria-checked={ativo} disabled={bloqueado}
                    onClick={() => { setForma('credito'); setParcelas(o.parcelas) }}
                    className={cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition disabled:opacity-30',
                      ativo ? 'bg-cyan-400/15 ring-1 ring-cyan-300' : 'hover:bg-white/5')}>
                    {radio(ativo)}
                    <span className="min-w-0 flex-1 text-sm">
                      <b className="font-semibold">{o.parcelas}x</b> de {brl(o.valorParcelaCentavos / 100)}
                      {o.semJuros && <span className="ml-2 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">sem juros</span>}
                    </span>
                    <span className="text-xs text-white/60">total {brl(o.totalCentavos / 100)}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* sem taxas cadastradas: no painel (ou link já em crédito) o crédito continua com o seletor simples */}
      {sim && !temCartao && (semSimulacaoMostraCredito || formaTravada === 'credito') && (
        <div className="flex flex-col gap-2">
          <button type="button" role="radio" aria-checked={forma === 'credito'} disabled={travadoCredito} onClick={() => setForma('credito')}
            className={cx('flex items-center gap-3 rounded-2xl p-4 text-left ring-1 transition disabled:opacity-30',
              forma === 'credito' ? 'bg-cyan-400/15 ring-cyan-300 glow-ring' : 'bg-white/5 ring-white/10')}>
            {radio(forma === 'credito')}<CreditCard className="size-6" /><span className="text-sm font-medium">Crédito</span>
          </button>
          {forma === 'credito' && (
            <Field label="Parcelas" hint="As taxas da maquininha ficam por conta do comprador e são informadas no WhatsApp.">
              <Select value={parcelas} disabled={!!parcelasTravadas} onChange={(e) => setParcelas(Number(e.target.value))}>
                {Array.from({ length: maxParcelas }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}x {n === 1 ? '(à vista no crédito)' : '+ taxas'}</option>)}
              </Select>
            </Field>
          )}
        </div>
      )}

      {freteForaDoTotal && <p className="text-[11px] text-amber-200/80">Os valores ainda não incluem a entrega, que é combinada no atendimento.</p>}
    </div>
  )
}
