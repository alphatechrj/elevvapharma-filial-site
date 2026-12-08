import { Ban, Copy, Package, Pencil, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { api } from '../../lib/api'
import { MotoIcon, WhatsAppIcon } from '../../components/BrandIcons'
import { brl, maskPhone } from '../../lib/format'
import { copiar } from '../../lib/copiar'
import { waLink } from '../../lib/whatsapp'
import { Button, Card, Field, Input, Sheet, cx, toast } from '../../components/ui'
import type { AcaoDetalhe, AcaoPedido, AcaoStatus, AcoesConfig, GrupoProduto } from '../../lib/types'
import { semAcento } from '../../../convex/lib/regras'
import { ENVIO, STATUS_ACAO, faltaEntregar, faltaPagar, mensagemPedido } from './comum'
import { EscolherItens, itensDe, totalDe } from './EscolherItens'
import { EscolherEnvio } from './Lancar'
import { Barra, IconeBtn, Pilulas } from './pecas'

type Filtro = 'todos' | 'pagar' | 'entregar'
const FILTROS: { id: Filtro; rotulo: string; f: (p: AcaoPedido) => boolean }[] = [
  { id: 'todos', rotulo: 'Todos', f: () => true },
  { id: 'pagar', rotulo: 'Falta pagar', f: faltaPagar },
  { id: 'entregar', rotulo: 'Falta entregar', f: faltaEntregar },
]

/** O "riscar" do caderno: lista por pedido, filtros, caixa da dinâmica e status com um toque. */
export function Conferencia({ detalhe, produtos, cfg, onMudou }: {
  detalhe: AcaoDetalhe; produtos: GrupoProduto[]; cfg: AcoesConfig | null; onMudou: () => void
}) {
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [busca, setBusca] = useState('')
  const [editar, setEditar] = useState<AcaoPedido | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const { pedidos, dinamica } = detalhe

  const validos = pedidos.filter((p) => p.status !== 'cancelado')
  const esperado = validos.reduce((s, p) => s + p.total, 0)
  const recebido = validos.filter((p) => p.status === 'pago' || p.status === 'entregue').reduce((s, p) => s + p.total, 0)
  const lista = useMemo(() => {
    const f = FILTROS.find((x) => x.id === filtro)!.f
    const s = semAcento(busca)
    return pedidos.filter((p) => f(p) && (!s || semAcento(p.cliente_nome).includes(s) || p.cliente_telefone.includes(busca.replace(/\D/g, '') || '¬')))
      .sort((a, b) => Number(a.status === 'cancelado') - Number(b.status === 'cancelado') || a.numero - b.numero)
  }, [pedidos, filtro, busca])

  async function status(p: AcaoPedido, s: AcaoStatus) {
    if (s === 'cancelado' && !confirm(`Cancelar e APAGAR o pedido #${p.numero} de ${p.cliente_nome}? As unidades voltam ao estoque e o pedido some da conferência e dos relatórios. Não dá para desfazer.`)) return
    setOcupado(p.id)
    try {
      await api.arremates.definirStatus(p.id, s)
      if (s === 'cancelado') toast.ok('Pedido cancelado e apagado')
      onMudou()
    } catch (e) { toast.err(e) } finally { setOcupado(null) }
  }
  async function envio(p: AcaoPedido, v: AcaoPedido['envio']) {
    setOcupado(p.id)
    try { await api.arremates.editarPedido(p.id, { envio: v }); onMudou() } catch (e) { toast.err(e) } finally { setOcupado(null) }
  }

  const entregues = validos.filter((p) => p.status === 'entregue').length
  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-col gap-3 p-4">
        <div className="grid grid-cols-3 gap-2">
          <div><p className="text-[10.5px] font-medium uppercase tracking-wider text-white/45">Esperado</p><p className="font-display text-lg tabular-nums">{brl(esperado)}</p></div>
          <div><p className="text-[10.5px] font-medium uppercase tracking-wider text-white/45">Recebido</p><p className="font-display text-lg tabular-nums text-emerald-200">{brl(recebido)}</p></div>
          <div className="text-right"><p className="text-[10.5px] font-medium uppercase tracking-wider text-white/45">Falta</p><p className={cx('font-display text-lg tabular-nums', esperado - recebido > 0 ? 'text-amber-200' : 'text-white/60')}>{brl(esperado - recebido)}</p></div>
        </div>
        <Barra valor={recebido} total={esperado} rotulo="Recebido do esperado" />
        <p className="text-xs text-white/45">{validos.length} {validos.length === 1 ? 'pedido' : 'pedidos'} · {entregues} {entregues === 1 ? 'entregue' : 'entregues'}</p>
      </Card>

      <div className="flex flex-col gap-2">
        <Pilulas rotulo="Filtro da conferência" valor={filtro} onChange={setFiltro}
          itens={FILTROS.map((x) => ({ id: x.id, rotulo: x.rotulo, extra: pedidos.filter((p) => p.status !== 'cancelado' && x.f(p)).length }))} />
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-white/40" />
          <Input className="h-11 pl-10" placeholder="Filtrar por cliente ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Filtrar por cliente" />
        </div>
      </div>

      {lista.length === 0 && <Card className="py-8 text-center text-sm text-white/50">{pedidos.length ? 'Nenhum pedido neste filtro.' : 'Nenhum pedido nesta dinâmica ainda.'}</Card>}
      {lista.map((p) => {
        const cancelado = p.status === 'cancelado'
        const msg = mensagemPedido(p, dinamica.nome, cfg)
        const ocup = ocupado === p.id
        return (
          <Card key={p.id} className={cx('flex flex-col gap-3 p-3.5', cancelado && 'opacity-55')}>
            <div className="flex items-start gap-3">
              <span className="grid h-9 min-w-9 shrink-0 place-items-center rounded-lg bg-white/[0.06] px-1.5 font-display text-sm tabular-nums text-white/70 ring-1 ring-white/10">#{p.numero}</span>
              <div className="min-w-0 flex-1">
                <p className={cx('truncate font-medium leading-tight', cancelado && 'line-through')}>{p.cliente_nome}</p>
                <p className="truncate text-xs text-white/45">{maskPhone(p.cliente_telefone)}</p>
              </div>
              <div className="shrink-0 text-right">
                <b className="block font-display text-lg leading-tight tabular-nums text-gold">{brl(p.total)}</b>
                {p.envio && !cancelado && <span className="inline-flex items-center gap-1 text-[11px] text-white/50">{p.envio === 'motoboy' ? <MotoIcon className="size-3.5" /> : <Package className="size-3" />}{ENVIO[p.envio]}</span>}
              </div>
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {p.itens.map((i) => (
                <li key={i.id} className="rounded-lg bg-white/[0.04] px-2.5 py-1 text-xs text-white/75 ring-1 ring-white/[0.07]"><b className="text-white">{i.qtd}x</b> {i.produto_nome}</li>
              ))}
            </ul>
            {p.obs && <p className="rounded-lg bg-amber-400/[0.06] px-2.5 py-1.5 text-xs text-amber-100/80 ring-1 ring-amber-400/15">{p.obs}</p>}

            {cancelado ? (
              <div className="flex items-center justify-between gap-2">
                <span className={cx('rounded-full px-3 py-1 text-xs ring-1', STATUS_ACAO.cancelado.cls)}>Cancelado</span>
                <Button size="sm" variant="ghost" loading={ocup} onClick={() => status(p, 'cancelado')}><Trash2 className="size-4" /> Apagar</Button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-white/[0.03] p-1 ring-1 ring-white/[0.07]" role="radiogroup" aria-label={`Status do pedido ${p.numero}`}>
                  {(['reservado', 'pago', 'entregue'] as const).map((s) => (
                    <button key={s} type="button" role="radio" aria-checked={p.status === s} disabled={ocup} onClick={() => status(p, s)}
                      className={cx('h-10 rounded-lg text-sm font-medium transition disabled:opacity-50', p.status === s ? cx('ring-1', STATUS_ACAO[s].cls) : 'text-white/45 hover:text-white/70')}>
                      {STATUS_ACAO[s].rotulo}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1" role="group" aria-label={`Envio do pedido ${p.numero} (toque de novo para desmarcar)`}>
                  {(['motoboy', 'sedex'] as const).map((v) => (
                    <button key={v} type="button" disabled={ocup} onClick={() => envio(p, p.envio === v ? null : v)} aria-pressed={p.envio === v}
                      className={cx('h-9 flex-1 rounded-lg text-xs ring-1 transition', p.envio === v ? 'bg-white/10 text-white ring-white/30' : 'text-white/45 ring-white/10')}>
                      {ENVIO[v]}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="soft" className="h-10 flex-1 whitespace-nowrap" onClick={() => copiar(msg).then(() => toast.ok('Mensagem copiada'), toast.err)}><Copy className="size-4" /> Copiar</Button>
                  <a className="flex-1" href={waLink(p.cliente_telefone, msg)} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="ghost" className="h-10 w-full whitespace-nowrap"><WhatsAppIcon className="size-[18px] text-[#25D366]" /> WhatsApp</Button>
                  </a>
                  <IconeBtn rotulo="Editar" onClick={() => setEditar(p)}><Pencil className="size-4" /></IconeBtn>
                  <IconeBtn rotulo="Cancelar pedido" perigo disabled={ocup} onClick={() => status(p, 'cancelado')}><Ban className="size-4" /></IconeBtn>
                </div>
              </>
            )}
          </Card>
        )
      })}

      <EditarPedido pedido={editar} produtos={produtos} podeItens={dinamica.status === 'aberta'} onClose={() => setEditar(null)} onSalvo={() => { setEditar(null); onMudou() }} />
    </div>
  )
}

/** Trocar produtos (só Reservado e com a dinâmica aberta), envio e observação. */
function EditarPedido({ pedido, produtos, podeItens, onClose, onSalvo }: {
  pedido: AcaoPedido | null; produtos: GrupoProduto[]; podeItens: boolean; onClose: () => void; onSalvo: () => void
}) {
  const [qtd, setQtd] = useState<Record<string, number>>({})
  const [envio, setEnvio] = useState<AcaoPedido['envio']>(null)
  const [obs, setObs] = useState('')
  const [busy, setBusy] = useState(false)
  const [aberto, setAberto] = useState<string | null>(null)
  if (pedido && aberto !== pedido.id) {
    setAberto(pedido.id)
    setQtd(Object.fromEntries(pedido.itens.map((i) => [i.produto_id, i.qtd])))
    setEnvio(pedido.envio); setObs(pedido.obs ?? '')
  }
  if (!pedido && aberto) setAberto(null)
  const mexeItens = !!pedido && podeItens && pedido.status === 'reservado'
  const devolve = Object.fromEntries((pedido?.itens ?? []).map((i) => [i.produto_id, i.qtd]))

  async function salvar() {
    if (!pedido) return
    setBusy(true)
    try {
      await api.arremates.editarPedido(pedido.id, { ...(mexeItens ? { itens: itensDe(qtd) } : {}), envio, obs: obs.trim() || null })
      toast.ok(`Pedido #${pedido.numero} atualizado`)
      onSalvo()
    } catch (e) { toast.err(e) } finally { setBusy(false) }
  }

  return (
    <Sheet open={!!pedido} onClose={() => !busy && onClose()} title={pedido ? `Pedido #${pedido.numero} · ${pedido.cliente_nome}` : ''}>
      {pedido && (
        <div className="flex flex-col gap-4">
          {mexeItens ? (
            <>
              <EscolherItens produtos={produtos} qtd={qtd} onChange={setQtd} devolve={devolve} />
              <p className="text-right text-sm text-white/60">Novo total: <b className="text-gold">{brl(totalDe(produtos, qtd))}</b></p>
            </>
          ) : (
            <p className="rounded-xl bg-white/5 p-3 text-sm text-white/55">
              {pedido.status !== 'reservado' ? 'Os produtos só mudam enquanto o pedido está Reservado.' : 'A dinâmica está encerrada: os produtos não mudam.'}
            </p>
          )}
          <Field label="Envio"><EscolherEnvio valor={envio} onChange={setEnvio} /></Field>
          <Field label="Observação"><Input maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} /></Field>
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" onClick={onClose} disabled={busy}>Voltar</Button>
            <Button className="flex-1" onClick={salvar} loading={busy}>Salvar</Button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
