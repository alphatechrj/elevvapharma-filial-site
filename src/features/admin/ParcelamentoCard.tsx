import { CreditCard, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api'
import { brl } from '../../lib/format'
import { Button, Card, Field, Input, Select, Spinner, cx, toast } from '../../components/ui'
import {
  LIMITE_PARCELAS, paraCentavos, recusaParcelamento, simularComBancos, taxasUsadas, type BancoTaxas, type RegrasParcelamento,
} from '../../../convex/lib/parcelamento'

interface BancoTela { id: string | null; banco: string; ativo: boolean; taxas: string[] }

/** '4,99' → 4.99 · '' → null · texto inválido → NaN (a validação avisa) */
const lerTaxa = (s: string): number | null => { const t = s.trim().replace(',', '.'); return t === '' ? null : Number(t) }
const mostrarTaxa = (n: number | null) => (n == null ? '' : String(n).replace('.', ','))
const pct = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`

/** Configurações › Taxas de parcelamento (só ADM). O site usa, em cada Nx, a maior taxa entre os bancos ativos. */
export function ParcelamentoCard() {
  const [bancos, setBancos] = useState<BancoTela[] | null>(null)
  const [semJurosAte, setSemJurosAte] = useState(0)
  const [parcelaMinima, setParcelaMinima] = useState('20,00')
  const [maxParcelas, setMaxParcelas] = useState(12)
  const [atualizadoEm, setAtualizadoEm] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.parcelamento.painel().then((p) => {
      setBancos(p.bancos.map((b) => ({ id: b.id, banco: b.banco, ativo: b.ativo, taxas: Array.from({ length: LIMITE_PARCELAS }, (_, i) => mostrarTaxa(b.taxas[i] ?? null)) })))
      setSemJurosAte(p.semJurosAte); setMaxParcelas(p.maxParcelas)
      setParcelaMinima((p.parcelaMinimaCentavos / 100).toFixed(2).replace('.', ','))
      setAtualizadoEm(p.atualizadoEm)
    }).catch((e) => toast.err(e))
  }, [])

  // o que está na tela, já convertido: a prévia e a coluna "Taxa usada no site" usam isso (antes de salvar)
  const lidos: BancoTaxas[] = useMemo(() => (bancos ?? []).map((b) => ({ banco: b.banco, ativo: b.ativo, taxas: b.taxas.map(lerTaxa) })), [bancos])
  const regras: RegrasParcelamento = { semJurosAte, maxParcelas, parcelaMinimaCentavos: paraCentavos(Number(parcelaMinima.includes(',') ? parcelaMinima.replace(/\./g, '').replace(',', '.') : parcelaMinima)) }
  const usadas = useMemo(() => taxasUsadas(lidos), [lidos])
  const previa = simularComBancos(10000, lidos, regras)

  if (!bancos) return <Card><Spinner /></Card>

  const mudar = (i: number, d: Partial<BancoTela>) => setBancos(bancos.map((b, j) => (j === i ? { ...b, ...d } : b)))
  const mudarTaxa = (i: number, n: number, v: string) => mudar(i, { taxas: bancos[i].taxas.map((t, k) => (k === n ? v.replace(/[^\d.,]/g, '') : t)) })

  async function salvar() {
    const recusa = recusaParcelamento(lidos, regras)
    if (recusa) return toast.err(recusa)
    if (!confirm('Salvar as taxas de parcelamento? O site passa a usar os valores novos na hora.')) return
    setBusy(true)
    try {
      const t = await api.parcelamento.salvar({ ...regras, bancos: bancos!.map((b, i) => ({ id: b.id, ...lidos[i] })) })
      const p = await api.parcelamento.painel()
      setBancos(p.bancos.map((b) => ({ id: b.id, banco: b.banco, ativo: b.ativo, taxas: Array.from({ length: LIMITE_PARCELAS }, (_, i) => mostrarTaxa(b.taxas[i] ?? null)) })))
      setAtualizadoEm(t); toast.ok('Taxas de parcelamento salvas')
    } catch (e) { toast.err(e) } finally { setBusy(false) }
  }

  return (
    <Card>
      <h2 className="mb-1 flex items-center gap-2 font-display text-sm tracking-wider text-white/80"><CreditCard className="size-4" />Taxas de parcelamento</h2>
      <p className="mb-3 text-xs text-white/50">
        Taxa (%) de cada banco por parcela. Em cada linha o site usa a <b>maior</b> taxa entre os bancos ativos e repassa ao cliente, para você receber o valor cheio.
        Campo vazio ou 0% = não usar essa parcela. Só simulação: o pagamento continua sendo combinado fora do site.
      </p>

      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[420px] border-separate border-spacing-y-1 text-sm">
          <thead>
            <tr className="text-left text-[11px] text-white/50">
              <th className="w-12 pr-2 font-normal">Parcela</th>
              {bancos.map((b, i) => (
                <th key={b.id ?? `novo-${i}`} className="px-1 align-bottom font-normal">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1">
                      <Input aria-label={`Nome do banco ${i + 1}`} className="!h-8 min-w-0 flex-1 !px-2 text-xs" value={b.banco} onChange={(e) => mudar(i, { banco: e.target.value })} />
                      {bancos.length > 1 && (
                        <button type="button" aria-label={`Remover ${b.banco}`} className="text-rose-300"
                          onClick={() => { if (confirm(`Remover ${b.banco || 'este banco'}? (vale ao salvar)`)) setBancos(bancos.filter((_, j) => j !== i)) }}>
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                    <button type="button" role="switch" aria-checked={b.ativo} onClick={() => mudar(i, { ativo: !b.ativo })}
                      className={cx('rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1', b.ativo ? 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/40' : 'bg-white/5 text-white/40 ring-white/10')}>
                      {b.ativo ? 'Ativo' : 'Inativo'}
                    </button>
                  </div>
                </th>
              ))}
              <th className="pl-2 align-bottom font-normal">Taxa usada no site</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: LIMITE_PARCELAS }, (_, n) => {
              const u = usadas[n]
              const fora = n + 1 > maxParcelas
              return (
                <tr key={n} className={cx(fora && 'opacity-40')}>
                  <td className="pr-2 font-display">{n + 1}x</td>
                  {bancos.map((b, i) => {
                    const v = lerTaxa(b.taxas[n])
                    const ruim = v != null && (!Number.isFinite(v) || v < 0 || v > 30)
                    return (
                      <td key={i} className="px-1">
                        <div className="relative">
                          <Input inputMode="decimal" aria-label={`${b.banco} ${n + 1}x (%)`} placeholder="—"
                            className={cx('!h-8 w-full !pr-6 !pl-2 text-right text-xs', !b.ativo && 'opacity-50', ruim && '!ring-rose-400')}
                            value={b.taxas[n]} onChange={(e) => mudarTaxa(i, n, e.target.value)} />
                          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-white/40">%</span>
                        </div>
                      </td>
                    )
                  })}
                  <td className="pl-2 text-xs">
                    {u.taxa != null ? <><b className="text-cyan-200">{pct(u.taxa)}</b> <span className="text-white/50">{u.banco}</span></> : <span className="text-white/40">não usada</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Button variant="soft" size="sm" className="mt-2" disabled={bancos.length >= 10}
        onClick={() => setBancos([...bancos, { id: null, banco: '', ativo: true, taxas: Array(LIMITE_PARCELAS).fill('') }])}>
        <Plus className="size-4" /> Adicionar banco
      </Button>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Sem juros até" hint="Até essa parcela você absorve a taxa">
          <Select value={semJurosAte} onChange={(e) => setSemJurosAte(Number(e.target.value))}>
            <option value={0}>Desligado</option>
            {Array.from({ length: LIMITE_PARCELAS }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}x</option>)}
          </Select>
        </Field>
        <Field label="Parcela mínima (R$)" hint="Parcelas menores não aparecem (o 1x sempre aparece)">
          <Input inputMode="decimal" value={parcelaMinima} onChange={(e) => setParcelaMinima(e.target.value.replace(/[^\d.,]/g, ''))} />
        </Field>
        <Field label="Máximo de parcelas" hint="Vale também para o pedido e os links">
          <Select value={maxParcelas} onChange={(e) => setMaxParcelas(Number(e.target.value))}>
            {Array.from({ length: LIMITE_PARCELAS }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}x</option>)}
          </Select>
        </Field>
      </div>

      <div className="mt-4 rounded-xl bg-white/[.03] p-3 ring-1 ring-white/10">
        <p className="mb-2 text-sm font-medium">Prévia: um pedido de {brl(100)} fica assim</p>
        <ul className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
          <li className="flex justify-between text-emerald-300"><span>Pix à vista</span><span>{brl(previa.pixCentavos / 100)}</span></li>
          {previa.opcoes.map((o) => (
            <li key={o.parcelas} className="flex justify-between gap-2 text-white/80">
              <span>{o.parcelas}x de {brl(o.valorParcelaCentavos / 100)}{o.semJuros && <span className="ml-1 text-emerald-300">sem juros</span>}</span>
              <span className="text-white/50">total {brl(o.totalCentavos / 100)}</span>
            </li>
          ))}
        </ul>
        {previa.opcoes.length === 0 && <p className="mt-1 text-xs text-amber-200/80">Sem taxas preenchidas em bancos ativos: o cartão continua no site, mas sem o valor das parcelas.</p>}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button loading={busy} onClick={salvar}>Salvar taxas de parcelamento</Button>
        <span className="text-[11px] text-white/45">
          {atualizadoEm ? `Última atualização: ${new Date(atualizadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : 'Ainda não salvo (bancos com taxas vazias)'}
        </span>
      </div>
    </Card>
  )
}
