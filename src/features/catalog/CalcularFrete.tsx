import { forwardRef, useEffect, useId, useRef, useState } from 'react'
import { Loader2, MapPin } from 'lucide-react'
import { cx } from '../../components/ui'
import { api } from '../../lib/api'
import { digits, maskCep } from '../../lib/format'
import { guardarCepCotado, lerCepCotado } from '../../lib/cepCotado'
import type { ShippingResult } from '../../lib/types'
import { ResultadoFrete } from './ResultadoFrete'

export type ItemFrete = { product_id: string; qtd: number }

/**
 * Campo de CEP + "Calcular" + resultado. Usado na tela inicial, no produto e no carrinho.
 * `automatico` (carrinho): sem botão. Calcula ao completar o CEP, ao abrir com ele já preenchido e quando os itens mudam.
 * Usa a MESMA cotação do site do cliente (shipping-quote, ação padrão): motoboy dentro do raio de um centro
 * ou o Sedex mais barato entre os centros; nunca Jadlog (isso é só do painel). Mostra só meio de envio e valor.
 * O CEP cotado fica guardado na aba: aparece já preenchido nos outros campos e no checkout.
 * `itens` muda (quantidade, carrinho): o resultado antigo some, para não mostrar valor de outra quantidade.
 */
export const CalcularFrete = forwardRef<HTMLInputElement, {
  itens: ItemFrete[]
  rotulo?: string
  linha?: boolean               // campo e botão lado a lado também no celular
  automatico?: boolean
  className?: string
  prefixo?: string              // ids fixos (ex.: "frete-" → #frete-cep); sem ele, ids únicos automáticos
}>(function CalcularFrete({ itens, rotulo = 'Digite o seu CEP', linha, automatico, className, prefixo }, ref) {
  const auto = useId()
  const id = prefixo ?? auto
  const [cep, setCep] = useState(() => maskCep(lerCepCotado()))
  const [erro, setErro] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [r, setR] = useState<ShippingResult | null>(null)
  const [falhou, setFalhou] = useState(false)   // rede ou limite: sem botão, o cliente precisa de um "Tentar de novo"
  const seq = useRef(0)
  const chave = itens.map((i) => `${i.product_id}:${i.qtd}`).join(',')
  useEffect(() => { seq.current++; setR(null); setBusy(false) }, [chave])

  const completo = digits(cep).length === 8 ? digits(cep) : ''
  const temItens = itens.length > 0
  useEffect(() => {
    if (!automatico || !completo || !temItens) return
    setBusy(true); setErro(null)
    const t = setTimeout(calcular, 400)   // espera a pessoa parar de mexer na quantidade: uma consulta só
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [automatico, completo, chave])

  function enviar(ev: React.FormEvent) {
    ev.preventDefault()
    if (!busy) calcular()
  }
  async function calcular() {
    const d = digits(cep)
    setFalhou(false)
    if (d.length !== 8) { setR(null); return setErro('Digite os 8 números do CEP.') }
    if (!itens.length) return setErro('O catálogo ainda está carregando. Tente de novo em instantes.')
    setErro(null)
    const eu = ++seq.current
    setBusy(true)
    try {
      const res = await api.quoteShipping(d, itens)
      if (eu !== seq.current) return
      if (res.modalidade === 'invalido') { setR(null); return setErro(res.mensagem ?? 'CEP inválido. Confira os 8 números.') }
      // a consulta nem chegou ao servidor (rede, limite de tentativas): é falha, não "frete a combinar"
      if (res.modalidade === 'a_combinar' && !res.quote_id) { setR(null); setFalhou(true); return setErro('Não foi possível calcular agora. Confira a internet e tente de novo.') }
      guardarCepCotado(d)   // o checkout (e os outros campos) abrem com este CEP já preenchido
      setR(res)
    } catch {
      if (eu === seq.current) { setR(null); setFalhou(true); setErro('Não foi possível calcular agora. Tente de novo.') }
    } finally { if (eu === seq.current) setBusy(false) }
  }

  return (
    <form onSubmit={enviar} noValidate className={cx('text-left', className)}>
      <label htmlFor={id + 'cep'} className="mb-2 block text-sm font-semibold text-white/90">{rotulo}</label>
      <div className={cx('flex gap-2', linha ? 'flex-row' : 'flex-col sm:flex-row')}>
        <input ref={ref} id={id + 'cep'} inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" maxLength={9}
          value={cep} onChange={(e) => {
            if (maskCep(e.target.value) === cep) return   // mesmo CEP (ex.: preenchimento automático): nada muda
            seq.current++; setBusy(false); setCep(maskCep(e.target.value)); setErro(null); setFalhou(false); setR(null)
            // celular: CEP completo fecha o teclado, que cobriria o resultado
            if (automatico && digits(e.target.value).length === 8 && matchMedia('(pointer: coarse)').matches) e.target.blur() }}
          aria-invalid={!!erro} aria-describedby={erro ? id + 'erro' : undefined}
          className={cx('h-12 w-full min-w-0 rounded-xl bg-white/[.06] px-3.5 text-base tabular-nums text-white ring-1 ring-white/15 placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-cyan-400/60', linha ? 'flex-1' : 'sm:flex-1')} />
        {!automatico && <button type="submit" disabled={busy}
          className={cx('btn-ouro inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl px-5 font-semibold disabled:opacity-70', linha ? 'w-auto' : 'w-full sm:w-auto')}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <MapPin className="size-4" aria-hidden="true" />} {busy ? 'Calculando' : 'Calcular'}
        </button>}
      </div>
      {erro && <p id={id + 'erro'} role="alert" className="mt-2 text-sm text-rose-200">{erro}</p>}
      {automatico && falhou && !busy && <button type="button" onClick={calcular} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-[#ffd977] underline underline-offset-4">Tentar de novo</button>}
      <div aria-live="polite">
        {automatico && busy && <p className="mt-3 flex items-center gap-2 text-sm text-white/75"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Calculando o frete…</p>}
        {r && <ResultadoFrete r={r} />}</div>
    </form>
  )
})
