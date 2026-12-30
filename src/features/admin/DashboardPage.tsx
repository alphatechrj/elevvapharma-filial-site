import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertTriangle, Banknote, Boxes, Gavel, Headset, PackageOpen, Receipt, ShoppingBag, ShoppingCart, TrendingUp, Users, Wallet } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../../lib/api'
import { ENTREGA_LABEL } from '../../lib/format'
import { BotaoSaldo, MASCARA, SaldoProvider, useSaldoOculto } from '../../lib/saldo'
import { Button, Spinner, cx } from '../../components/ui'
import { PushCard } from './PushCard'
import { Secao } from './Secao'
import { Saudacao } from '../staff/Saudacao'
import { totaisPeriodo } from './totaisPeriodo'
import { useLeituras } from './useLeituras'
import type { DashboardAcoes, DashboardService, DashboardStats, GoalProgress, Product, ProductReportRow, ReportSummary, SellerReportRow } from '../../lib/types'
import { fmtDay, initialPeriod, type Period } from '../reports/parts'
import { AreaChart, ChartCard, Donut, GoalRing, HBars, SERIES, Sparkline, short as shortReais } from './dashCharts'
import { brl as brlReal } from '../../lib/format'

const PERIODO_META: Record<string, string> = { dia: 'Hoje', semana: 'Semana', mes: 'Mês' }
const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.round(m)} min`)

/** Todos os dias do período (dias sem venda entram com zero, para a linha não "pular"). */
function fillDays(from: string, to: string, serie: ReportSummary['serie']) {
  const map = new Map(serie.map((s) => [s.dia, s]))
  const out: { label: string; faturamento: number; lucro: number | null }[] = []
  const d = new Date(from + 'T12:00:00'), end = new Date(to + 'T12:00:00')
  for (let i = 0; d <= end && i < 400; i++) {
    const k = d.toLocaleDateString('sv-SE')
    const s = map.get(k)
    out.push({ label: fmtDay(k), faturamento: s?.faturamento ?? 0, lucro: s ? s.lucro : 0 })
    d.setDate(d.getDate() + 1)
  }
  return out
}

/** Partes da tela, com o nome que aparece no aviso quando a leitura falha. */
const PARTES = {
  hoje: 'vendas de hoje', produtos: 'estoque', resumo: 'faturamento em 30 dias', mais: 'produtos mais vendidos', vendedores: 'vendas por vendedor',
  atendimento: 'atendimento e envios', acoes: 'dinâmicas', metas: 'metas',
}
type Parte = keyof typeof PARTES

export function DashboardPage() {
  /* essencial em cima (hoje e 30 dias); o detalhe fica nas seções que abrem com um toque */
  const [s, setS] = useState<DashboardStats | null>(null)
  const [products, setProducts] = useState<Product[] | null>(null)
  const [goals, setGoals] = useState<GoalProgress[] | null>(null)
  // sempre os últimos 30 dias; para escolher outras datas, a tela de Relatórios
  const [period, setPeriod] = useState<Period>(() => initialPeriod('30d'))
  const [sum, setSum] = useState<ReportSummary | null>(null)
  const [top, setTop] = useState<ProductReportRow[] | null>(null)
  const [sellers, setSellers] = useState<SellerReportRow[] | null>(null)
  const [svc, setSvc] = useState<DashboardService | null>(null)
  const [acoes, setAcoes] = useState<DashboardAcoes | null>(null)
  const { falhas, ler } = useLeituras<Parte>()
  const [oculto, alternarSaldo] = useSaldoOculto()
  // todos os valores em reais desta tela passam por aqui: com o saldo oculto viram "R$ ••••"
  const brl = (v: number | null | undefined) => (oculto ? MASCARA : brlReal(v))
  const short = (v: number) => (oculto ? MASCARA : shortReais(v))

  const refresh = useCallback(() => {
    // painel aberto de um dia para o outro: os 30 dias andam junto
    setPeriod((p) => { const n = initialPeriod('30d'); return n.to === p.to ? p : n })
    ler('hoje', api.dashboard(), setS)
    ler('produtos', api.listProducts(true), setProducts)
    ler('metas', api.goalsProgress(true), setGoals)
  }, [ler])
  const loadPeriod = useCallback(() => {
    ler('resumo', api.reportSummary(period.from, period.to), setSum)
    ler('mais', api.reportProducts(period.from, period.to), setTop)
    ler('vendedores', api.reportSellers(period.from, period.to), setSellers)
    ler('atendimento', api.dashboardService(period.from, period.to), setSvc)
    ler('acoes', api.arremates.resumo(period.from, period.to), setAcoes)
  }, [period, ler])
  useEffect(() => { refresh(); return api.subscribeOrders(() => { refresh(); loadPeriod() }) }, [refresh, loadPeriod])
  // período novo: some com os números do anterior, para uma falha não deixar valores de outro período na tela
  useEffect(() => { setSum(null); setTop(null); setSellers(null); setSvc(null); setAcoes(null); loadPeriod() }, [loadPeriod])

  // a série do relatório já traz pedidos pagos e dinâmicas (ver totaisPeriodo)
  const days = useMemo(() => fillDays(period.from, period.to, sum?.serie ?? []), [period, sum])

  const partesComFalha = (Object.keys(PARTES) as Parte[]).filter((k) => falhas[k])
  const avisoFalha = partesComFalha.length > 0 && (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl bg-rose-500/10 p-3 text-sm text-rose-100 ring-1 ring-rose-400/40">
      <AlertTriangle className="size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Não foi possível atualizar: {partesComFalha.map((k) => PARTES[k]).join(', ')}.</p>
        <p className="text-xs text-rose-100/80">{[...new Set(partesComFalha.map((k) => falhas[k]))].join(' ')}</p>
      </div>
      <Button size="sm" variant="ghost" onClick={() => { refresh(); loadPeriod() }}>Tentar de novo</Button>
    </div>
  )
  if (!s) return avisoFalha || <Spinner />
  const st = s.por_status
  const n = (...k: (keyof typeof st)[]) => k.reduce((a, x) => a + (st[x] ?? 0), 0)
  const slices = [
    { label: 'Em aberto', value: n('recebido', 'aguardando_atendimento', 'em_atendimento', 'aguardando_pagamento'), color: SERIES.gold },
    { label: 'Pago / em entrega', value: n('pago', 'aguardando_entrega', 'em_entrega', 'enviado'), color: SERIES.violet },
    { label: 'Entregue', value: n('entregue'), color: SERIES.teal },
    { label: 'Cancelado / expirado', value: n('cancelado', 'reserva_expirada'), color: SERIES.coral },
  ]
  const tot = totaisPeriodo(sum, acoes)
  const fatAcoes = acoes?.total ?? 0
  const ou = (v: number | null | undefined) => (v == null ? '—' : brl(v))
  /** Texto de uma lista vazia: sem dados de verdade, ainda carregando ou falhou */
  const vazio = (dado: unknown, parte: Parte, texto: string) => (dado != null ? texto : falhas[parte] ? 'Não foi possível carregar.' : 'Carregando…')
  const semDado = (parte: Parte) => <p className="py-6 text-center text-sm text-white/60">{vazio(null, parte, '')}</p>
  const origem = (a: string, b: string) => (
    <div className="space-y-0.5 text-[11px] text-white/55">
      <div className="flex justify-between gap-2"><span>Pedidos pagos</span><span>{a}</span></div>
      <Link to="/painel/arremates" className="flex justify-between gap-2 text-cyan-200"><span>Dinâmicas</span><span>{b}</span></Link>
    </div>
  )
  const activeProducts = (products ?? []).filter((p) => p.ativo).sort((a, b) => a.estoque - b.estoque)
  const acabando = activeProducts.filter((p) => p.estoque <= (p.estoque_minimo ?? 2)).length
  const semContatoN = (svc?.primeiro_contato ?? []).reduce((a, x) => a + (x.sem_contato ?? 0), 0)
  const maxStock = Math.max(1, ...activeProducts.map((p) => p.estoque))

  return (
    <SaldoProvider value={oculto}>
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 break-words font-sans text-[22px] font-semibold leading-tight tracking-tight sm:text-2xl"><Saudacao /></h1>
        <BotaoSaldo compacto oculto={oculto} onClick={alternarSaldo} className="shrink-0" />
      </div>
      {avisoFalha}
      <PushCard compact />

      {/* ALERTAS DE ATENDIMENTO E FRETE */}
      {(() => {
        const alerts = [
          { n: svc?.sem_responsavel ?? 0, label: 'pedido(s) do site aguardando atendimento', to: '/painel/pedidos', cls: 'bg-orange-400/15 text-orange-100 ring-orange-400/40' },
          { n: s.frete_pendentes ?? 0, label: 'pedido(s) com frete a definir', to: '/painel/pedidos', cls: 'bg-amber-400/15 text-amber-100 ring-amber-400/40' },
          { n: svc?.sem_rastreio ?? 0, label: 'Sedex enviado(s) sem rastreio', to: '/painel/pedidos', cls: 'bg-sky-400/15 text-sky-100 ring-sky-400/40' },
          { n: s.produtos_sem_medidas ?? 0, label: 'produto(s) sem peso/medidas', to: '/painel/produtos', cls: 'bg-amber-400/15 text-amber-100 ring-amber-400/40' },
          { n: s.erros_frete_24h ?? 0, label: 'erro(s) de frete nas últimas 24 h', to: '/painel/erros-frete', cls: 'bg-white/5 text-white/80 ring-white/15' },
        ].filter((a) => a.n > 0) as { n: number | string; label: string; to: string; cls: string }[]
        if ((svc?.diferenca_frete ?? 0) > 0) alerts.push({ n: brl(svc!.diferenca_frete), label: 'de frete pago pela loja em 30 dias (centro mais caro)', to: '/painel/pedidos', cls: 'bg-amber-400/10 text-amber-100 ring-amber-400/30' })
        return alerts.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {alerts.map((a) => (
              <Link key={a.label} to={a.to} className={cx('flex items-center gap-2 rounded-xl px-3 py-2 text-sm ring-1 transition hover:brightness-125', a.cls)}>
                <AlertTriangle className="size-4" /><b>{a.n}</b> {a.label}
              </Link>
            ))}
          </div>
        )
      })()}

      {/* HOJE */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {/* site + arremates (dinâmicas do WhatsApp), com a origem separada para conferência */}
        <Kpi icon={<TrendingUp />} label="Vendas do dia" value={brl(s.vendido_hoje + (s.arremate_hoje ?? 0))} tone="gold"
          spark={(s.arremate_hoje ?? 0) > 0 ? (
            <div className="space-y-0.5 text-[11px] text-white/55">
              <div className="flex justify-between gap-2"><span>Site e WhatsApp</span><span>{brl(s.vendido_hoje)}</span></div>
              <Link to="/painel/arremates" className="flex justify-between gap-2 text-cyan-200"><span>Dinâmicas ({s.arremate_linhas_hoje})</span><span>{brl(s.arremate_hoje ?? 0)}</span></Link>
            </div>
          ) : undefined} />
        <Kpi icon={<ShoppingCart />} label="Pedidos hoje" value={String(s.pedidos_hoje)} tone="violet" />
        <Kpi icon={<Banknote />} label={`Recebido hoje (produtos)${s.frete_hoje ? ` · + ${brl(s.frete_hoje)} de frete` : ''}`} value={brl(s.recebido_hoje)} tone="teal" className="col-span-2 md:col-span-1" />
      </div>

      {/* PERÍODO */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<Wallet />} label="Faturamento em 30 dias" value={ou(tot.faturamento)} tone="gold"
          spark={fatAcoes > 0 && tot.pedidos ? origem(brl(tot.pedidos.faturamento), brl(fatAcoes)) : <Sparkline values={days.map((d) => d.faturamento)} />} />
        <Kpi icon={<TrendingUp />} label="Lucro em 30 dias" value={sum?.lucro != null ? brl(sum.lucro) : '—'} tone="violet"
          spark={fatAcoes > 0
            ? <p className="text-[11px] text-white/55">Pedidos pagos e dinâmicas.</p>
            : <Sparkline values={days.map((d) => d.lucro ?? 0)} color={SERIES.violet} />} />
        <Kpi icon={<Receipt />} label="Ticket médio" value={ou(tot.ticket)} tone="teal" />
        <Kpi icon={<PackageOpen />} label="Itens vendidos" value={tot.itens == null ? '—' : String(tot.itens)} tone="coral"
          spark={(acoes?.itens ?? 0) > 0 && tot.pedidos ? origem(String(tot.pedidos.itens), String(acoes!.itens)) : undefined} />
      </div>

      <ChartCard title={fatAcoes > 0 ? 'Faturamento por dia (pedidos + dinâmicas)' : 'Faturamento por dia'} right={<Link to="/painel/relatorios" className="text-xs text-cyan-300">Relatórios</Link>}>
        {sum ? <AreaChart data={days} showProfit={sum.lucro != null} /> : semDado('resumo')}
      </ChartCard>

      {/* AÇÕES NO GRUPO (dinâmicas do WhatsApp) + total geral, com a origem separada */}
      {acoes && (() => {
        const nomeCurto = (n: string) => n.replace(/\s+—\s+1 ampola de 15 mg$/i, '')
        const coresGrupo = [SERIES.violet, SERIES.gold, SERIES.teal, SERIES.coral, '#c99bff', '#7dd3c0']
        const diasAcoes = fillDays(period.from, period.to, acoes.por_dia.map((d) => ({ dia: d.dia, faturamento: d.total, lucro: null, pedidos: 0, itens: 0 })) as any)
        const ticketCliente = acoes.clientes ? acoes.total / acoes.clientes : 0
        return (
          <Secao id="dinamicas" titulo="Dinâmicas" icone={<Gavel />} resumo={`${brl(acoes.total)} em 30 dias · ${acoes.clientes} ${acoes.clientes === 1 ? 'cliente' : 'clientes'}`}>
            <Link to="/painel/arremates" className="self-end text-sm text-cyan-300">Ver dinâmicas</Link>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <ChartCard title="Total geral em 30 dias">
                <div className="mb-4">
                  <div className="font-display text-3xl font-bold text-gold">{ou(tot.faturamento)}</div>
                  <div className="text-xs text-white/45">site e WhatsApp (pagos) + dinâmicas</div>
                </div>
                {!tot.pedidos ? semDado('resumo') : <Donut centerLabel="total" format={brl} centerFormat={short} slices={[
                  { label: 'Site e WhatsApp', value: tot.pedidos.faturamento, color: SERIES.gold },
                  { label: 'Dinâmicas', value: acoes.total, color: SERIES.violet },
                ]} />}
              </ChartCard>
              <ChartCard title="Dinâmicas por lista">
                {acoes.por_grupo.length === 0 ? <p className="py-6 text-center text-sm text-white/40">Nenhuma ação confirmada nos últimos 30 dias.</p> : (
                  <Donut centerLabel="em ações" format={brl} centerFormat={short}
                    slices={acoes.por_grupo.map((g, i) => ({ label: `${g.grupo} · ${g.clientes} ${g.clientes === 1 ? 'nome' : 'nomes'} · ${g.itens} itens`, value: g.total, color: coresGrupo[i % coresGrupo.length] }))} />
                )}
              </ChartCard>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi icon={<Gavel />} label="Total em ações" value={brl(acoes.total)} tone="violet"
                spark={<Sparkline values={diasAcoes.map((d) => d.faturamento)} color={SERIES.violet} />} />
              <Kpi icon={<PackageOpen />} label="Itens nas ações" value={String(acoes.itens)} tone="gold" />
              <Kpi icon={<Users />} label="Clientes nas ações" value={String(acoes.clientes)} tone="teal" />
              <Kpi icon={<Receipt />} label="Média por cliente" value={brl(ticketCliente)} tone="coral" />
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <ChartCard title="Dinâmicas: produtos">
                <HBars color={SERIES.violet} empty="Nenhuma ação confirmada nos últimos 30 dias."
                  rows={acoes.por_produto.map((p) => ({ label: nomeCurto(p.produto), value: p.total, sub: `${p.un} un.` }))} />
              </ChartCard>
              <ChartCard title="Dinâmicas: clientes que mais compraram">
                <HBars color={SERIES.teal} empty="Nenhuma ação confirmada nos últimos 30 dias."
                  rows={acoes.top_clientes.map((c) => ({ label: c.cliente, value: c.total, sub: `${c.itens} ${c.itens === 1 ? 'item' : 'itens'}` }))} />
              </ChartCard>
            </div>

            {acoes.por_dia.length > 0 && (
              <ChartCard title="Dinâmicas por dia">
                <AreaChart data={diasAcoes.map((d) => ({ ...d, lucro: null }))} showProfit={false} />
              </ChartCard>
            )}
          </Secao>
        )
      })()}

      <Secao id="vendas" titulo="Vendas e pedidos" icone={<ShoppingBag />} resumo="Situação, mais vendidos e vendedores">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title={s.por_status_dias ? `Pedidos por situação (últimos ${s.por_status_dias} dias)` : 'Pedidos por situação'} right={<Link to="/painel/pedidos" className="text-xs text-cyan-300">Ver pedidos</Link>}>
          <Donut slices={slices} centerLabel="pedidos" />
        </ChartCard>
        <ChartCard title="Produtos mais vendidos">
          <HBars color={SERIES.gold} empty={vazio(top, 'mais', 'Nenhuma venda nos últimos 30 dias.')}
            rows={(top ?? []).slice(0, 6).map((r) => ({ label: r.nome, value: r.faturamento, sub: `${r.qtd} un.` }))} />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title="Vendas por vendedor">
          <HBars color={SERIES.violet} empty={vazio(sellers, 'vendedores', 'Nenhuma venda nos últimos 30 dias.')}
            rows={(sellers ?? []).slice(0, 6).map((r) => ({ label: r.nome, value: r.faturamento,
              sub: `site ${brl(r.faturamento_site ?? 0)} · WhatsApp/link ${brl(r.faturamento_outros ?? 0)} · ${r.pedidos} ${r.pedidos === 1 ? 'pedido' : 'pedidos'}` }))} />
        </ChartCard>
        <ChartCard title="Metas" right={<Link to="/painel/metas" className="text-xs text-cyan-300">Gerenciar</Link>}>
          {!goals ? semDado('metas') : goals.length === 0 ? (
            <p className="py-6 text-center text-sm text-white/40">Nenhuma meta ativa. <Link to="/painel/metas" className="text-cyan-300 underline">Criar meta</Link></p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {goals.map((g) => (
                <GoalRing key={g.id} pct={g.pct}
                  title={`${g.vendedor || 'Loja'} · ${PERIODO_META[g.periodo] ?? g.periodo}`}
                  sub={g.metrica === 'faturamento' ? `${brl(g.realizado)} de ${brl(g.valor_meta)}` : `${g.realizado} de ${g.valor_meta} itens`} />
              ))}
            </div>
          )}
        </ChartCard>
      </div>

      </Secao>

      {/* ATENDIMENTO (Fase 2) */}
      <Secao id="atendimento" titulo="Atendimento e envios" icone={<Headset />} alerta={semContatoN > 0}
        resumo={semContatoN > 0 ? `${semContatoN} sem contato em 30 dias` : 'Tempo de resposta, modalidades e centros'}>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard title="Tempo até o 1º contato (site, horário comercial)">
          <HBars color={SERIES.teal} empty={vazio(svc, 'atendimento', 'Nenhum pedido do site nos últimos 30 dias.')} format={(m) => fmtMin(m)}
            rows={(svc?.primeiro_contato ?? []).map((r) => ({
              label: r.responsavel, value: r.media_min ?? 0,
              sub: `${r.pedidos} ${r.pedidos === 1 ? 'pedido' : 'pedidos'}${r.sem_contato ? ` · ${r.sem_contato} sem contato` : ''}${r.media_min == null ? ' · sem contatos registrados' : ''}`,
            }))} />
          <p className="mt-3 text-[11px] text-white/40">Conta do pedido até o clique em "Chamar no WhatsApp", só dentro do horário de atendimento.</p>
        </ChartCard>
        <ChartCard title="Pedidos por modalidade">
          {!svc ? semDado('atendimento') : <Donut centerLabel="pedidos" slices={(['motoboy', 'sedex', 'a_combinar'] as const).map((m, i) => ({
            label: m === 'sedex' ? 'Sedex / Jadlog' : ENTREGA_LABEL[m], value: svc.por_modalidade.find((x) => x.modalidade === m)?.pedidos ?? 0,
            color: [SERIES.teal, SERIES.violet, SERIES.gold][i],
          }))} />}
        </ChartCard>
      </div>
      <ChartCard title="Pedidos por centro de envio" right={<Link to="/painel/centros" className="text-xs text-cyan-300">Centros</Link>}>
        <HBars color={SERIES.gold} empty={vazio(svc, 'atendimento', 'Nenhum pedido nos últimos 30 dias.')} format={(v) => `${v} ${v === 1 ? 'pedido' : 'pedidos'}`}
          rows={(svc?.por_centro ?? []).map((c) => ({ label: c.centro, value: c.pedidos }))} />
      </ChartCard>

      </Secao>

      <Secao id="estoque" titulo="Estoque" icone={<Boxes />} alerta={acabando > 0}
        resumo={!products ? undefined : acabando > 0 ? `${acabando} ${acabando === 1 ? 'produto acabando' : 'produtos acabando'}` : `${activeProducts.length} produtos ativos`}>
      <ChartCard title="Estoque atual" right={<Link to="/painel/produtos" className="text-xs text-cyan-300">Editar</Link>}>
        {!products ? semDado('produtos') : activeProducts.length === 0 ? (
          <p className="py-6 text-center text-sm text-white/40">Nenhum produto cadastrado. <Link to="/painel/produtos" className="text-cyan-300 underline">Cadastrar produto</Link></p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {activeProducts.map((p) => (
              <div key={p.id} className="flex items-center gap-3 text-sm">
                <span className="w-36 shrink-0 truncate sm:w-56">{p.nome}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/5">
                  <motion.div initial={{ width: 0 }} animate={{ width: `${(p.estoque / maxStock) * 100}%` }} transition={{ duration: 0.8 }}
                    className={cx('h-full rounded-full', p.estoque === 0 ? 'bg-rose-500' : p.estoque <= (p.estoque_minimo ?? 2) ? 'bg-amber-400' : 'bg-cyan-400')} />
                </div>
                <span className={cx('w-8 text-right font-display', p.estoque === 0 && 'text-rose-300')}>{p.estoque}</span>
                {p.estoque === 0 && <AlertTriangle className="size-4 text-rose-300" aria-label="Sem estoque" />}
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-[11px] text-white/40">Estoque disponível (já descontadas as reservas de pedidos não pagos).</p>
      </ChartCard>
      </Secao>
    </div>
    </SaldoProvider>
  )
}

function Kpi({ icon, label, value, tone, className, spark }: {
  icon: ReactNode; label: string; value: string; tone: 'gold' | 'violet' | 'teal' | 'coral'; className?: string; spark?: ReactNode
}) {
  const c = { gold: '#e9b949', violet: SERIES.violet, teal: SERIES.teal, coral: SERIES.coral }[tone]
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      className={cx('glass border-glow relative overflow-hidden rounded-2xl p-4', className)}>
      <div className="pointer-events-none absolute -right-8 -top-8 size-24 rounded-full blur-2xl" style={{ background: c + '40' }} />
      <div className="relative mb-2 [&>svg]:size-5" style={{ color: c }}>{icon}</div>
      <div className="relative text-xs text-white/50">{label}</div>
      <div className="relative font-display text-xl font-bold">{value}</div>
      {spark && <div className="relative mt-2">{spark}</div>}
    </motion.div>
  )
}
