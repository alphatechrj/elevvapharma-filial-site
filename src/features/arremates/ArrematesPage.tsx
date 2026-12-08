import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BarChart3, Boxes, CalendarDays, ClipboardCheck, Gavel, Package, PlusCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { Card, Select, Spinner, cx, toast } from '../../components/ui'
import type { ReactNode } from 'react'
import type { AcaoDetalhe, AcaoDinamica, AcoesConfig, GrupoProduto } from '../../lib/types'
import { dataBR } from '../../../convex/lib/regras'
import { useMe } from '../staff/StaffLayout'
import { Lancar } from './Lancar'
import { Conferencia } from './Conferencia'
import { Estoque } from './Estoque'
import { Produtos } from './Produtos'
import { Resumo } from './Resumo'
import { Dinamicas } from './Dinamicas'
import { Temporizador } from './Temporizador'

type Aba = 'lancar' | 'conferencia' | 'estoque' | 'produtos' | 'resumo' | 'dinamicas'
const ic = 'size-4'
const ABAS: { id: Aba; rotulo: string; icone: ReactNode; adm?: boolean; precisaDinamica?: boolean }[] = [
  { id: 'lancar', rotulo: 'Lançar', icone: <PlusCircle className={ic} />, precisaDinamica: true },
  { id: 'conferencia', rotulo: 'Conferência', icone: <ClipboardCheck className={ic} />, precisaDinamica: true },
  { id: 'estoque', rotulo: 'Estoque', icone: <Boxes className={ic} /> },
  { id: 'produtos', rotulo: 'Produtos', icone: <Package className={ic} />, adm: true },
  { id: 'resumo', rotulo: 'Resumo', icone: <BarChart3 className={ic} />, adm: true },
  { id: 'dinamicas', rotulo: 'Dinâmicas', icone: <CalendarDays className={ic} />, adm: true },
]

/** Ações no grupo: controle de estoque das dinâmicas (docs/especificacao-acoes-dinamicas.md). */
export function ArrematesPage() {
  const me = useMe()
  const adm = me.role === 'admin'
  const { id } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [lista, setLista] = useState<AcaoDinamica[] | null>(null)
  const [produtos, setProdutos] = useState<GrupoProduto[]>([])
  const [detalhe, setDetalhe] = useState<AcaoDetalhe | null>(null)
  const [cfg, setCfg] = useState<AcoesConfig | null>(null)
  const [versao, setVersao] = useState(0)

  const abas = ABAS.filter((a) => adm || !a.adm)
  const pedida = params.get('aba') as Aba | null
  const aba: Aba = abas.some((a) => a.id === pedida) ? pedida! : 'lancar'
  const irPara = (a: Aba) => setParams(a === 'lancar' ? {} : { aba: a }, { replace: true })

  // dinâmica escolhida: a do endereço; senão a aberta mais recente; senão a mais recente
  const atual = lista ? (lista.find((d) => d.id === id) ?? lista.find((d) => d.status === 'aberta') ?? lista[0] ?? null) : null

  const recarregar = useCallback(() => setVersao((v) => v + 1), [])
  // cada recarga ignora respostas de recargas anteriores que cheguem depois (senão a tela ficaria com dados velhos)
  useEffect(() => {
    let vivo = true
    api.arremates.listDinamicas().then((r) => vivo && setLista(r)).catch((e) => { toast.err(e); if (vivo) setLista((l) => l ?? []) })
    api.arremates.listProdutos().then((r) => vivo && setProdutos(r)).catch((e) => toast.err(e))
    api.arremates.config().then((r) => vivo && setCfg(r)).catch(() => {})
    return () => { vivo = false }
  }, [versao])
  useEffect(() => {
    if (!atual) { setDetalhe(null); return }
    let vivo = true
    api.arremates.getDinamica(atual.id).then((r) => vivo && setDetalhe(r)).catch((e) => toast.err(e))
    return () => { vivo = false }
  }, [atual?.id, versao])   // eslint-disable-line react-hooks/exhaustive-deps

  const abrir = (did: string) => nav(`/painel/arremates/${did}${aba === 'lancar' ? '' : `?aba=${aba}`}`, { replace: true })
  const precisa = ABAS.find((a) => a.id === aba)?.precisaDinamica

  if (!lista) return <Spinner />
  return (
    <div className="mx-auto max-w-2xl">
      <header className="mb-4 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-display text-2xl">Ações no grupo</h1>
          {atual && (
            <div className="flex shrink-0 items-center gap-2">
            {atual.status === 'aberta' && atual.termina_em && <Temporizador termina={atual.termina_em} onFim={recarregar} />}
            <span className={cx('flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs ring-1',
              atual.status === 'aberta' ? 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/30' : 'bg-white/5 text-white/50 ring-white/10')}>
              <span className={cx('size-1.5 rounded-full', atual.status === 'aberta' ? 'bg-emerald-400' : 'bg-white/40')} />
              {atual.status === 'aberta' ? 'Aberta' : 'Encerrada'}
            </span>
            </div>
          )}
        </div>

        {lista.length > 0 && (
          <div className="relative">
            <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-gold/80" />
            <label className="sr-only" htmlFor="sel-dinamica">Dinâmica</label>
            <Select id="sel-dinamica" className="pl-10 font-medium" value={atual?.id ?? ''} onChange={(e) => abrir(e.target.value)}>
              {lista.map((d) => <option key={d.id} value={d.id}>{d.nome} · {dataBR(d.data)}{d.status === 'encerrada' ? ' · encerrada' : ''}</option>)}
            </Select>
          </div>
        )}

        <nav className={cx('grid gap-1 rounded-2xl bg-white/[0.03] p-1 ring-1 ring-white/[0.07]', abas.length > 3 ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-3')}
          role="tablist" aria-label="Seções das ações no grupo">
          {abas.map((a) => (
            <button key={a.id} role="tab" aria-selected={aba === a.id} onClick={() => irPara(a.id)}
              className={cx('flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-[13px] font-medium transition',
                aba === a.id ? 'bg-gold/15 text-cyan-100 ring-1 ring-gold/45' : 'text-white/55 hover:bg-white/[0.04] hover:text-white/80')}>
              {a.icone}{a.rotulo}
            </button>
          ))}
        </nav>
      </header>

      {precisa && !atual ? (
        <Card className="py-10 text-center text-sm text-white/55">
          <Gavel className="mx-auto mb-3 size-9 text-gold/40" />
          {adm ? <>Nenhuma dinâmica ainda. Crie a primeira em <button className="text-cyan-300 underline" onClick={() => irPara('dinamicas')}>Dinâmicas</button>.</>
            : 'Nenhuma dinâmica aberta. Peça ao ADM para abrir uma.'}
        </Card>
      ) : precisa && (!detalhe || detalhe.dinamica.id !== atual!.id) ? <Spinner /> : (
        <>
          {aba === 'lancar' && <Lancar dinamica={atual!} produtos={produtos} cfg={cfg} onSalvo={recarregar} />}
          {aba === 'conferencia' && <Conferencia detalhe={detalhe!} produtos={produtos} cfg={cfg} onMudou={recarregar} />}
          {aba === 'estoque' && <Estoque produtos={produtos} />}
          {aba === 'produtos' && adm && <Produtos produtos={produtos} onMudou={recarregar} />}
          {aba === 'resumo' && adm && <Resumo versao={versao} dinamicas={lista} />}
          {aba === 'dinamicas' && adm && (
            <Dinamicas lista={lista} atual={atual?.id ?? null} detalhe={detalhe} cfg={cfg} onAbrir={abrir}
              onMudou={(novo) => { if (novo) abrir(novo); recarregar() }} />
          )}
        </>
      )}
    </div>
  )
}
