import { CheckCircle2, Copy, Search, UserPlus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api'
import { WhatsAppIcon } from '../../components/BrandIcons'
import { brl, maskPhone } from '../../lib/format'
import { copiar } from '../../lib/copiar'
import { waLink } from '../../lib/whatsapp'
import { Button, Card, Field, Input, cx, toast } from '../../components/ui'
import type { AcaoCliente, AcaoDinamica, AcaoEnvio, AcaoPedido, AcoesConfig, GrupoProduto } from '../../lib/types'
import { EscolherItens, itensDe, totalDe } from './EscolherItens'
import { ENVIO, mensagemPedido } from './comum'
import { Passo } from './pecas'

/** Tela principal: cliente → produtos → salvar. O estoque baixa na hora (status Reservado). */
export function Lancar({ dinamica, produtos, cfg, onSalvo }: {
  dinamica: AcaoDinamica; produtos: GrupoProduto[]; cfg: AcoesConfig | null; onSalvo: () => void
}) {
  const [cliente, setCliente] = useState<AcaoCliente | null>(null)
  const [qtd, setQtd] = useState<Record<string, number>>({})
  const [envio, setEnvio] = useState<AcaoEnvio | null>(null)
  const [obs, setObs] = useState('')
  const [busy, setBusy] = useState(false)
  const [ultimo, setUltimo] = useState<AcaoPedido | null>(null)

  if (dinamica.status !== 'aberta') {
    return <Card className="py-8 text-center text-sm leading-relaxed text-white/55">Esta dinâmica está <b className="text-white/80">encerrada</b> e não aceita pedidos novos.<br />Use a Conferência para pagamento e entrega.</Card>
  }

  const total = totalDe(produtos, qtd)
  const itens = itensDe(qtd)
  const un = itens.reduce((s, i) => s + i.qtd, 0)

  async function salvar() {
    if (!cliente) return toast.err(new Error('Escolha o cliente'))
    if (!itens.length) return toast.err(new Error('Escolha pelo menos um produto'))
    setBusy(true)
    try {
      const p = await api.arremates.criarPedido({ dinamica_id: dinamica.id, customer_id: cliente.id, itens, envio, obs: obs.trim() || null })
      toast.ok(`Pedido #${p.numero} de ${p.cliente_nome} salvo · ${brl(p.total)}`)
      setUltimo(p); setCliente(null); setQtd({}); setEnvio(null); setObs('')
      onSalvo()
    } catch (e) { toast.err(e); onSalvo() } finally { setBusy(false) }
  }

  return (
    <div className="flex flex-col gap-6">
      {ultimo && <UltimoPedido pedido={ultimo} dinamica={dinamica.nome} cfg={cfg} onFechar={() => setUltimo(null)} />}

      <section aria-labelledby="t-cliente">
        <Passo n={1} id="t-cliente" titulo="Cliente" />
        {cliente ? (
          <Card className="flex items-center gap-3 p-3 ring-1 ring-emerald-400/30">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-400/15 font-semibold text-emerald-200">{cliente.nome.trim().charAt(0).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{cliente.nome}</span>
              <span className="text-xs text-white/50">{maskPhone(cliente.telefone)}</span>
            </span>
            <Button size="sm" variant="ghost" onClick={() => setCliente(null)}>Trocar</Button>
          </Card>
        ) : <BuscarCliente onEscolher={setCliente} />}
      </section>

      <section aria-labelledby="t-produtos">
        <Passo n={2} id="t-produtos" titulo="Produtos" extra={un > 0 ? `${un} un · ${brl(total)}` : undefined} />
        <EscolherItens produtos={produtos} qtd={qtd} onChange={setQtd} />
      </section>

      <section aria-labelledby="t-envio">
        <Passo n={3} id="t-envio" titulo="Envio e observação" extra="opcional" />
        <div className="flex flex-col gap-2">
          <EscolherEnvio valor={envio} onChange={setEnvio} />
          <Input placeholder="Observação (ex.: retira sábado)" maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} aria-label="Observação" />
        </div>
      </section>

      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 -mx-1 rounded-2xl bg-panel/95 p-3 shadow-[0_-8px_30px_rgba(0,0,0,.45)] ring-1 ring-gold/20 backdrop-blur lg:bottom-4">
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs text-white/50">{cliente ? cliente.nome : 'Escolha o cliente'} · {un} un</span>
            <span className="font-display text-2xl tabular-nums text-gold">{brl(total)}</span>
          </span>
          <Button size="lg" onClick={salvar} loading={busy} disabled={!cliente || !itens.length}>Salvar pedido</Button>
        </div>
      </div>
    </div>
  )
}

export function EscolherEnvio({ valor, onChange }: { valor: AcaoEnvio | null; onChange: (v: AcaoEnvio | null) => void }) {
  return (
    <div className="flex gap-2" role="radiogroup" aria-label="Envio">
      {([null, 'motoboy', 'sedex'] as const).map((v) => (
        <button key={v ?? 'nenhum'} type="button" role="radio" aria-checked={valor === v} onClick={() => onChange(v)}
          className={cx('h-11 flex-1 rounded-xl text-sm font-medium ring-1 transition', valor === v ? 'bg-gold/15 text-cyan-100 ring-gold/50' : 'bg-white/[0.04] text-white/55 ring-white/10')}>
          {v ? ENVIO[v] : 'A definir'}
        </button>
      ))}
    </div>
  )
}

/** Busca no cadastro de clientes do site por nome ou telefone; se não achar, cadastra ali mesmo. */
function BuscarCliente({ onEscolher }: { onEscolher: (c: AcaoCliente) => void }) {
  const [termo, setTermo] = useState('')
  const [achados, setAchados] = useState<AcaoCliente[] | null>(null)
  const [novo, setNovo] = useState<{ nome: string; telefone: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const pedido = useRef(0)

  useEffect(() => {
    const t = termo.trim()
    if (t.length < 2) { setAchados(null); return }
    const n = ++pedido.current
    const h = setTimeout(() => {
      api.arremates.buscarClientes(t).then((r) => { if (n === pedido.current) setAchados(r) }).catch(() => setAchados([]))
    }, 250)
    return () => clearTimeout(h)
  }, [termo])

  function abrirNovo() {
    const t = termo.trim()
    const soNumeros = /^[\d\s()+-]+$/.test(t)
    setNovo({ nome: soNumeros ? '' : t, telefone: soNumeros ? t.replace(/\D/g, '') : '' })
  }
  async function cadastrar() {
    if (!novo) return
    setBusy(true)
    try {
      const c = await api.arremates.cadastrarCliente(novo.nome, novo.telefone)
      if (c.existente) toast.ok(`Esse telefone já é de ${c.nome}: cliente selecionado`)
      onEscolher(c)
    } catch (e) { toast.err(e) } finally { setBusy(false) }
  }

  if (novo) {
    return (
      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <b className="text-sm">Novo cliente</b>
          <button type="button" className="rounded-full p-1 text-white/50 hover:bg-white/10" aria-label="Voltar à busca" onClick={() => setNovo(null)}><X className="size-4" /></button>
        </div>
        <Field label="Nome"><Input autoFocus={!novo.nome} value={novo.nome} maxLength={120} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} /></Field>
        <Field label="Telefone (com DDD)"><Input inputMode="tel" autoFocus={!!novo.nome} value={maskPhone(novo.telefone)} placeholder="(21) 99999-0000"
          onChange={(e) => setNovo({ ...novo, telefone: e.target.value.replace(/\D/g, '').slice(0, 13) })} /></Field>
        <Button onClick={cadastrar} loading={busy}>Cadastrar e usar</Button>
      </Card>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-white/40" />
        <Input className="pl-10" placeholder="Nome ou telefone" value={termo} onChange={(e) => setTermo(e.target.value)} aria-label="Buscar cliente por nome ou telefone" />
      </div>
      {achados && (
        <ul className="flex flex-col gap-1.5">
          {achados.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onEscolher(c)} className="flex w-full items-center justify-between gap-3 rounded-xl bg-white/[0.04] px-4 py-3 text-left ring-1 ring-white/10 active:bg-white/10">
                <span className="truncate font-medium">{c.nome}</span>
                <span className="shrink-0 text-xs text-white/50">{maskPhone(c.telefone)}</span>
              </button>
            </li>
          ))}
          {achados.length === 0 && <li className="px-1 text-sm text-white/45">Nenhum cliente encontrado.</li>}
        </ul>
      )}
      <Button variant="soft" size="sm" className="self-start" onClick={abrirNovo}><UserPlus className="size-4" /> Cadastrar cliente novo</Button>
    </div>
  )
}

/** Confirmação do último pedido salvo, com a mensagem pronta para o privado. */
function UltimoPedido({ pedido, dinamica, cfg, onFechar }: { pedido: AcaoPedido; dinamica: string; cfg: AcoesConfig | null; onFechar: () => void }) {
  const msg = mensagemPedido(pedido, dinamica, cfg)
  return (
    <Card className="flex flex-col gap-3 bg-emerald-500/[0.06] ring-1 ring-emerald-400/35">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-300" />
        <div className="min-w-0 flex-1">
          <p className="text-sm"><b>Pedido #{pedido.numero}</b> salvo · <b className="text-gold">{brl(pedido.total)}</b></p>
          <p className="truncate text-xs text-white/55">{pedido.cliente_nome} · {pedido.itens.map((i) => `${i.qtd}x ${i.produto_nome}`).join(', ')}</p>
        </div>
        <button type="button" className="-m-1 rounded-full p-1.5 text-white/50 hover:bg-white/10" aria-label="Fechar" onClick={onFechar}><X className="size-4" /></button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" variant="soft" className="h-10 whitespace-nowrap" onClick={() => copiar(msg).then(() => toast.ok('Mensagem copiada'), toast.err)}><Copy className="size-4" /> Copiar</Button>
        <a href={waLink(pedido.cliente_telefone, msg)} target="_blank" rel="noreferrer">
          <Button size="sm" variant="ghost" className="h-10 w-full whitespace-nowrap"><WhatsAppIcon className="size-[18px] text-[#25D366]" /> WhatsApp</Button>
        </a>
      </div>
    </Card>
  )
}
