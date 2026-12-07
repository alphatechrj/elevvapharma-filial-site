import { FileSpreadsheet, FileText } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { brl } from '../../lib/format'
import { Button, Card, Select, Spinner, cx, toast } from '../../components/ui'
import type { AcaoDinamica, AcaoFinanceiro } from '../../lib/types'
import { dataBR } from '../../../convex/lib/regras'
import { Barra, Secao, Stat, pct } from './pecas'
import type { Escopo } from './exportar'

/** ADM: números das dinâmicas (todas ou uma), por produto, e exportação em PDF e Excel. */
export function Resumo({ versao, dinamicas }: { versao: number; dinamicas: AcaoDinamica[] }) {
  const [filtro, setFiltro] = useState('')
  const [f, setF] = useState<AcaoFinanceiro | null>(null)
  const [exportando, setExportando] = useState<'pdf' | 'xlsx' | null>(null)

  useEffect(() => {
    let vivo = true
    setF(null)
    api.arremates.financeiro(filtro ? { dinamica_id: filtro } : {}).then((r) => vivo && setF(r)).catch((e) => toast.err(e))
    return () => { vivo = false }
  }, [versao, filtro])

  const escolhida = dinamicas.find((d) => d.id === filtro)
  const escopo: Escopo = escolhida
    ? { titulo: `${escolhida.nome} · ${dataBR(escolhida.data)}`, arquivo: escolhida.nome }
    : { titulo: 'Todas as dinâmicas', arquivo: '' }

  async function exportar(tipo: 'pdf' | 'xlsx') {
    setExportando(tipo)
    try {
      const completo = await api.arremates.financeiro({ ...(filtro ? { dinamica_id: filtro } : {}), com_pedidos: true })
      const m = await import('./exportar')
      await (tipo === 'pdf' ? m.exportarPdf(completo, escopo) : m.exportarXlsx(completo, escopo))
      toast.ok(tipo === 'pdf' ? 'PDF gerado' : 'Planilha gerada')
    } catch (e) { toast.err(e) } finally { setExportando(null) }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="sr-only" htmlFor="res-filtro">Período do resumo</label>
        <Select id="res-filtro" className="sm:flex-1" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="">Todas as dinâmicas</option>
          {dinamicas.map((d) => <option key={d.id} value={d.id}>{d.nome} · {dataBR(d.data)}</option>)}
        </Select>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button variant="soft" size="sm" className="h-11" loading={exportando === 'pdf'} disabled={!f || !!exportando} onClick={() => exportar('pdf')}>
            <FileText className="size-4" /> PDF
          </Button>
          <Button variant="soft" size="sm" className="h-11" loading={exportando === 'xlsx'} disabled={!f || !!exportando} onClick={() => exportar('xlsx')}>
            <FileSpreadsheet className="size-4" /> Excel
          </Button>
        </div>
      </div>

      {!f ? <Spinner /> : (
        <>
          <Card className="flex flex-col gap-4 ring-1 ring-gold/25">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-white/45">Lucro · {escopo.titulo}</p>
                <p className={cx('font-display text-4xl tabular-nums', f.geral.lucro < 0 ? 'text-rose-300' : 'text-emerald-200')}>{brl(f.geral.lucro)}</p>
              </div>
              <span className="mb-1 shrink-0 rounded-full bg-emerald-400/10 px-3 py-1 text-sm font-semibold text-emerald-200 ring-1 ring-emerald-400/30">margem {pct(f.geral.margem)}</span>
            </div>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat rotulo="Faturamento" valor={brl(f.geral.faturamento)} cls="text-gold" />
              <Stat rotulo="Custo" valor={brl(f.geral.custo)} />
              <Stat rotulo="Pedidos" valor={f.geral.pedidos} />
              <Stat rotulo="Unidades" valor={f.geral.unidades} />
            </dl>
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-white/55">Recebido <b className="text-emerald-200">{brl(f.geral.recebido)}</b></span>
                <span className="text-white/55">Falta <b className={f.geral.falta_receber > 0 ? 'text-amber-200' : 'text-white/70'}>{brl(f.geral.falta_receber)}</b></span>
              </div>
              <Barra valor={f.geral.recebido} total={f.geral.faturamento} rotulo="Recebido do faturamento" />
            </div>
          </Card>

          {f.geral.pedidos === 0 ? <Card className="py-6 text-center text-sm text-white/50">Nenhum pedido {escolhida ? 'nesta dinâmica' : 'ainda'}.</Card> : (
            <>
              <Secao id="t-res-prod" titulo="Por produto">
                <Card className="overflow-hidden !p-0">
                  <ul className="divide-y divide-white/[0.06]">
                    {f.por_produto.map((p) => (
                      <li key={p.produto_id} className="flex items-center gap-3 px-4 py-3">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{p.nome}</span>
                          <span className="text-xs text-white/45">{p.unidades} un · fat. {brl(p.faturamento)} · custo {brl(p.custo)}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className={cx('block font-display tabular-nums', p.lucro < 0 ? 'text-rose-300' : 'text-emerald-200')}>{brl(p.lucro)}</span>
                          <span className="text-[11px] text-white/40">{pct(p.margem)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </Secao>

              {!escolhida && (
                <Secao id="t-res-din" titulo="Por dinâmica">
                  <Card className="overflow-hidden !p-0">
                    <ul className="divide-y divide-white/[0.06]">
                      {f.por_dinamica.map((d) => (
                        <li key={d.dinamica_id}>
                          <button type="button" onClick={() => setFiltro(d.dinamica_id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.03]">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">{d.nome}</span>
                              <span className="text-xs text-white/45">{dataBR(d.data)} · {d.pedidos} {d.pedidos === 1 ? 'pedido' : 'pedidos'} · fat. {brl(d.faturamento)}{d.status === 'aberta' ? ' · aberta' : ''}</span>
                            </span>
                            <span className="shrink-0 text-right">
                              <span className={cx('block font-display tabular-nums', d.lucro < 0 ? 'text-rose-300' : 'text-emerald-200')}>{brl(d.lucro)}</span>
                              <span className="text-[11px] text-white/40">{pct(d.margem)}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </Card>
                </Secao>
              )}
            </>
          )}
          <p className="text-xs leading-relaxed text-white/40">Contam os pedidos não cancelados. O custo é o custo médio gravado em cada venda. Vendas do histórico antigo (por folha) não entram aqui. A exportação traz também a lista de pedidos.</p>
        </>
      )}
    </div>
  )
}
