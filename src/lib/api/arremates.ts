import type {
  AcaoCliente, AcaoDetalhe, AcaoDinamica, AcaoEnvio, AcaoFinanceiro, AcaoFinanceiroLinha, AcaoFinanceiroPedido, AcaoPedido, AcaoStatus, AcoesConfig,
  DashboardAcoes, GrupoEntrada, GrupoProduto,
} from '../types'
import { cent, semAcento } from '../../../convex/lib/regras'

export type ItemPedido = { produto_id: string; qtd: number }

/**
 * Ações no grupo: controle de estoque das dinâmicas (docs/especificacao-acoes-dinamicas.md).
 * Toda a equipe lança, confere e muda status; produtos, entradas, custo, resumo financeiro, dinâmicas e Pix são do ADM.
 */
export interface ArrematesApi {
  /** Resumo do período para o dashboard (ADM) */
  resumo(from: string, to: string): Promise<DashboardAcoes>
  listDinamicas(): Promise<AcaoDinamica[]>
  getDinamica(id: string): Promise<AcaoDetalhe>
  /** `termina_em`: ausente mantém o temporizador atual; null tira; ISO define a hora em que a dinâmica encerra sozinha */
  saveDinamica(d: { id?: string; nome: string; data: string; status?: 'aberta' | 'encerrada'; termina_em?: string | null }): Promise<string>
  deleteDinamica(id: string): Promise<void>
  listProdutos(): Promise<GrupoProduto[]>
  saveProduto(p: { id?: string; nome: string; unidades_por_caixa: number; preco_venda: number; estoque_minimo: number; ativo: boolean }): Promise<string>
  listEntradas(): Promise<GrupoEntrada[]>
  registrarEntrada(e: { data: string; produto_id: string; caixas: number; unidades_avulsas: number; custo_caixa: number }): Promise<void>
  excluirEntrada(id: string): Promise<void>
  buscarClientes(termo: string): Promise<AcaoCliente[]>
  cadastrarCliente(nome: string, telefone: string): Promise<AcaoCliente>
  criarPedido(p: { dinamica_id: string; customer_id: string; itens: ItemPedido[]; envio?: AcaoEnvio | null; obs?: string | null }): Promise<AcaoPedido>
  editarPedido(id: string, mudancas: { itens?: ItemPedido[]; envio?: AcaoEnvio | null; obs?: string | null }): Promise<AcaoPedido>
  /** Cancelar APAGA o pedido (devolve as unidades) e devolve null. */
  definirStatus(id: string, status: AcaoStatus): Promise<AcaoPedido | null>
  financeiro(filtro?: { dinamica_id?: string; com_pedidos?: boolean }): Promise<AcaoFinanceiro>
  config(): Promise<AcoesConfig>
  salvarConfig(c: AcoesConfig): Promise<void>
}

// ───────────── modo demonstração (tudo no navegador, mesmas regras do servidor) ─────────────

type Prod = GrupoProduto & { unidades_entradas: number; custo_entrado: number }
type Ped = Omit<AcaoPedido, 'itens'> & { custo_total: number; itens: (AcaoPedido['itens'][number] & { custo_unit: number; custo: number })[] }

const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
const unid = (n: number) => `${n} ${n === 1 ? 'unidade' : 'unidades'}`

export interface LinhaAcaoDemo { dia: string; qtd: number; receita: number; custo: number }
/** `expor` recebe a leitura das vendas das dinâmicas, que o relatório da demonstração soma como o servidor faz. */
export function makeArrematesDemo(ehAdmin: () => boolean, expor?: (linhas: () => LinhaAcaoDemo[]) => void): ArrematesApi {
  let seq = 0
  const uid = () => `d${++seq}-${Date.now().toString(36)}`
  const agora = () => new Date().toISOString()
  const espera = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 80))
  const exigirAdm = () => { if (!ehAdmin()) throw new Error('Acesso negado: só o ADM pode fazer isto.') }

  const ds: AcaoDinamica[] = []
  const prods: Prod[] = []
  const ents: (GrupoEntrada & { custo_unitario: number })[] = []
  const peds: Ped[] = []
  /** maior número já usado por dinâmica (cancelar apaga o pedido; o número não se repete) */
  const ultimoNum = new Map<string, number>()
  const clis: AcaoCliente[] = [
    { id: 'c1', nome: 'Maria Silva', telefone: '21988887777' },
    { id: 'c2', nome: 'João Souza', telefone: '11977776666' },
  ]
  const cfg: AcoesConfig = { pix_chave: '', pix_recebedor: '' }

  const custoMedio = (p: Prod) => (p.unidades_entradas > 0 ? p.custo_entrado / p.unidades_entradas : 0)
  const prodSaida = (p: Prod): GrupoProduto => {
    const base = { id: p.id, nome: p.nome, unidades_por_caixa: p.unidades_por_caixa, preco_venda: p.preco_venda, estoque_minimo: p.estoque_minimo, ativo: p.ativo, estoque: p.estoque }
    if (!ehAdmin()) return base
    const c = custoMedio(p)
    return { ...base, custo_medio: cent(c), unidades_entradas: p.unidades_entradas, lucro_unidade: cent(p.preco_venda - c),
      margem: p.preco_venda > 0 ? Math.round(10000 * (p.preco_venda - c) / p.preco_venda) / 100 : null }
  }
  const pedSaida = (p: Ped): AcaoPedido => {
    if (ehAdmin()) return { ...p, itens: p.itens.map((i) => ({ ...i, custo_unit: cent(i.custo_unit) })) }
    const { custo_total, ...resto } = p
    void custo_total
    return { ...resto, itens: p.itens.map(({ custo_unit, custo, ...i }) => { void custo_unit; void custo; return i }) }
  }
  const prod = (id: string) => { const p = prods.find((x) => x.id === id); if (!p) throw new Error('Produto não encontrado'); return p }
  // temporizador: no servidor quem encerra é o agendador; aqui a dinâmica se encerra ao ser lida depois da hora
  const vencer = (d: AcaoDinamica) => { if (d.status === 'aberta' && d.termina_em && Date.parse(d.termina_em) <= Date.now()) d.status = 'encerrada'; return d }
  const din = (id: string) => { const d = ds.find((x) => x.id === id); if (!d) throw new Error('Dinâmica não encontrada'); return vencer(d) }
  const ped = (id: string) => { const p = peds.find((x) => x.id === id); if (!p) throw new Error('Pedido não encontrado'); return p }

  function normalizar(itens: ItemPedido[]) {
    const m = new Map<string, number>()
    for (const i of itens) {
      if (!i.qtd) continue
      const p = prod(i.produto_id)
      if (!Number.isInteger(i.qtd) || i.qtd < 1) throw new Error(`Quantidade de ${p.nome}: informe um número inteiro maior que 0`)
      m.set(p.id, (m.get(p.id) ?? 0) + i.qtd)
    }
    if (!m.size) throw new Error('Escolha pelo menos um produto com quantidade')
    return m
  }
  function trocar(antes: Map<string, number>, depois: Map<string, number>) {
    const novos: [Prod, number][] = []
    for (const id of new Set([...antes.keys(), ...depois.keys()])) {
      const p = prod(id), devolve = antes.get(id) ?? 0, leva = depois.get(id) ?? 0
      if (leva > devolve && !p.ativo) throw new Error(`${p.nome} está inativo e não pode ser vendido`)
      const disp = p.estoque + devolve
      if (leva > disp) throw new Error(`Só há ${unid(Math.max(0, disp))} de ${p.nome}`)
      novos.push([p, disp - leva])
    }
    for (const [p, e] of novos) p.estoque = e
  }
  const mapa = (p: Ped) => { const m = new Map<string, number>(); for (const i of p.itens) m.set(i.produto_id, (m.get(i.produto_id) ?? 0) + i.qtd); return m }
  function gravar(p: Ped, m: Map<string, number>) {
    p.itens = [...m].map(([id, qtd]) => {
      const x = prod(id), cu = custoMedio(x)
      return { id: uid(), produto_id: id, produto_nome: x.nome, qtd, preco_unit: x.preco_venda, valor: cent(x.preco_venda * qtd), custo_unit: cu, custo: cent(cu * qtd) }
    })
    p.total = cent(p.itens.reduce((s, i) => s + i.valor, 0))
    p.custo_total = cent(p.itens.reduce((s, i) => s + i.custo, 0))
    p.unidades = p.itens.reduce((s, i) => s + i.qtd, 0)
  }

  // exemplo para a demonstração: Produto A com 3 caixas e uma dinâmica aberta hoje
  const exemplo: Prod = { id: uid(), nome: 'Produto A', unidades_por_caixa: 4, preco_venda: 80, estoque_minimo: 2, ativo: true, estoque: 12, unidades_entradas: 12, custo_entrado: 600 }
  prods.push(exemplo)
  ents.push({ id: uid(), data: hojeSP(), produto_id: exemplo.id, produto_nome: exemplo.nome, caixas: 3, unidades_avulsas: 0, custo_caixa: 200, unidades: 12,
    custo_unitario: 50, custo_total: 600, created_at: agora() })
  ds.push({ id: uid(), nome: 'Dinâmica de hoje', data: hojeSP(), status: 'aberta', created_at: agora() })

  expor?.(() => peds.filter((p) => p.status !== 'cancelado').flatMap((p) => p.itens.map((i) => ({ dia: p.data, qtd: i.qtd, receita: i.valor, custo: i.custo }))))
  return {
    async resumo(from, to) {
      exigirAdm()
      const vs = peds.filter((p) => p.status !== 'cancelado' && p.data >= from && p.data <= to)
        .flatMap((p) => p.itens.map((i) => ({ ...i, data: p.data, cliente: p.cliente_nome, dinamica_id: p.dinamica_id })))
      type V = (typeof vs)[number]
      const soma = (a: V[]) => cent(a.reduce((s, x) => s + x.valor, 0))
      const by = <K extends string>(f: (x: V) => K) => { const m = new Map<K, V[]>(); for (const x of vs) m.set(f(x), [...(m.get(f(x)) ?? []), x]); return [...m.entries()] }
      return espera({
        total: soma(vs), itens: vs.reduce((s, x) => s + x.qtd, 0), linhas: vs.length,
        clientes: new Set(vs.map((x) => x.cliente.toLowerCase())).size, dinamicas: new Set(vs.map((x) => x.dinamica_id)).size,
        por_dia: by((x) => x.data).map(([dia, a]) => ({ dia, total: soma(a) })).sort((a, b) => a.dia.localeCompare(b.dia)),
        por_produto: by((x) => x.produto_nome).map(([produto, a]) => ({ produto, un: a.reduce((s, x) => s + x.qtd, 0), total: soma(a) })).sort((a, b) => b.total - a.total),
        por_grupo: by(() => 'Pedidos').map(([grupo, a]) => ({ grupo, total: soma(a), itens: a.reduce((s, x) => s + x.qtd, 0), clientes: new Set(a.map((x) => x.cliente.toLowerCase())).size })),
        top_clientes: by((x) => x.cliente.toLowerCase()).map(([, a]) => ({ cliente: a[0].cliente, total: soma(a), itens: a.reduce((s, x) => s + x.qtd, 0) })).sort((a, b) => b.total - a.total).slice(0, 8),
        por_dinamica: by((x) => x.dinamica_id).map(([id, a]) => { const d = din(id); return { nome: d.nome, data: d.data, total: soma(a), itens: a.reduce((s, x) => s + x.qtd, 0) } }),
      })
    },
    async listDinamicas() {
      return espera(ds.map(vencer).map((d) => {
        const ps = peds.filter((p) => p.dinamica_id === d.id && p.status !== 'cancelado')
        return { ...d, pedidos: ps.length, linhas: 0, total: cent(ps.reduce((s, p) => s + p.total, 0)) }
      }).sort((a, b) => b.data.localeCompare(a.data) || b.created_at.localeCompare(a.created_at)))
    },
    async getDinamica(id) {
      const d = din(id)
      return espera({ dinamica: { ...d }, pedidos: peds.filter((p) => p.dinamica_id === id).sort((a, b) => a.numero - b.numero).map(pedSaida), vendas_antigas: [] })
    },
    async saveDinamica(d) {
      exigirAdm()
      if (d.nome.trim().length < 2) throw new Error('Nome da dinâmica: informe pelo menos 2 letras')
      const status = d.status ?? 'aberta'
      const x = d.id ? din(d.id) : null
      let termina_em = d.termina_em === undefined ? (x?.termina_em ?? null) : d.termina_em
      if (d.termina_em) {
        const ms = Date.parse(d.termina_em)
        if (!Number.isFinite(ms)) throw new Error('Horário do temporizador inválido')
        if (status === 'aberta' && ms <= Date.now()) throw new Error('O horário do temporizador já passou')
        termina_em = new Date(ms).toISOString()
      } else if (termina_em && status === 'aberta' && Date.parse(termina_em) <= Date.now()) termina_em = null
      if (x) {
        Object.assign(x, { nome: d.nome.trim(), data: d.data, status, termina_em })
        for (const p of peds) if (p.dinamica_id === x.id) p.data = d.data
        return x.id
      }
      const id = uid(); ds.push({ id, nome: d.nome.trim(), data: d.data, status: 'aberta', termina_em, created_at: agora() }); return id
    },
    async deleteDinamica(id) {
      exigirAdm()
      if (peds.some((p) => p.dinamica_id === id)) throw new Error('Esta dinâmica tem pedidos. Para desfazer um pedido, cancele-o; a dinâmica fica no histórico.')
      ds.splice(ds.findIndex((d) => d.id === id), 1)
    },
    async listProdutos() {
      return espera([...prods].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR')).map(prodSaida))
    },
    async saveProduto(p) {
      exigirAdm()
      const nome = p.nome.replace(/\s+/g, ' ').trim()
      if (nome.length < 2) throw new Error('Nome do produto: informe pelo menos 2 letras')
      if (!Number.isInteger(p.unidades_por_caixa) || p.unidades_por_caixa < 1) throw new Error('Unidades por caixa: informe um número inteiro maior que 0')
      if (!Number.isInteger(p.estoque_minimo) || p.estoque_minimo < 0) throw new Error('Estoque mínimo: informe um número inteiro')
      if (!(p.preco_venda > 0)) throw new Error('Preço de venda inválido')
      const igual = prods.find((x) => semAcento(x.nome) === semAcento(nome) && x.id !== p.id)
      if (igual) throw new Error(`Já existe um produto chamado ${igual.nome}`)
      const campos = { nome, unidades_por_caixa: p.unidades_por_caixa, preco_venda: cent(p.preco_venda), estoque_minimo: p.estoque_minimo, ativo: p.ativo }
      if (p.id) { Object.assign(prod(p.id), campos); return p.id }
      const id = uid(); prods.push({ id, ...campos, estoque: 0, unidades_entradas: 0, custo_entrado: 0 }); return id
    },
    async listEntradas() {
      exigirAdm()
      return espera([...ents].sort((a, b) => b.data.localeCompare(a.data) || b.created_at.localeCompare(a.created_at))
        .map((e) => ({ ...e, custo_unitario: cent(e.custo_unitario) })))
    },
    async registrarEntrada(e) {
      exigirAdm()
      const p = prod(e.produto_id)
      if (![e.caixas, e.unidades_avulsas].every((n) => Number.isInteger(n) && n >= 0)) throw new Error('Caixas e unidades: informe números inteiros')
      if (!(e.custo_caixa >= 0)) throw new Error('Custo da caixa inválido')
      const unidades = e.caixas * p.unidades_por_caixa + e.unidades_avulsas
      if (unidades < 1) throw new Error('Informe pelo menos 1 caixa ou 1 unidade avulsa')
      const cu = e.custo_caixa / p.unidades_por_caixa
      ents.push({ id: uid(), data: e.data, produto_id: p.id, produto_nome: p.nome, caixas: e.caixas, unidades_avulsas: e.unidades_avulsas,
        custo_caixa: cent(e.custo_caixa), unidades, custo_unitario: cu, custo_total: cent(unidades * cu), created_at: agora() })
      p.estoque += unidades; p.unidades_entradas += unidades; p.custo_entrado += unidades * cu
    },
    async excluirEntrada(id) {
      exigirAdm()
      const i = ents.findIndex((x) => x.id === id); if (i < 0) throw new Error('Entrada não encontrada')
      const e = ents[i], p = prod(e.produto_id)
      if (p.estoque < e.unidades) throw new Error(`Não dá para excluir: parte destas unidades já foi vendida (só há ${unid(p.estoque)} de ${p.nome}).`)
      p.estoque -= e.unidades; p.unidades_entradas -= e.unidades; p.custo_entrado = Math.max(0, p.custo_entrado - e.unidades * e.custo_unitario)
      ents.splice(i, 1)
    },
    async buscarClientes(termo) {
      const t = termo.trim(), d = t.replace(/\D/g, '')
      if (d.length >= 4 && d.length === t.replace(/[\s()+-]/g, '').length) return espera(clis.filter((c) => c.telefone.includes(d)).slice(0, 8))
      const s = semAcento(t)
      return espera(s.length < 2 ? [] : clis.filter((c) => semAcento(c.nome).includes(s)).slice(0, 8))
    },
    async cadastrarCliente(nome, telefone) {
      let tel = telefone.replace(/\D/g, '')
      if (/^55\d{10,11}$/.test(tel)) tel = tel.slice(2)
      if (tel.length < 10 || tel.length > 11) throw new Error('Telefone inválido: use só números, com DDD')
      const existe = clis.find((c) => c.telefone === tel)
      if (existe) return espera({ ...existe, existente: true })
      const n = nome.replace(/\s+/g, ' ').trim()
      if (n.length < 2) throw new Error('Nome: informe pelo menos 2 letras')
      const c = { id: uid(), nome: n, telefone: tel }
      clis.push(c)
      return espera({ ...c, existente: false })
    },
    async criarPedido(x) {
      const d = din(x.dinamica_id)
      if (d.status !== 'aberta') throw new Error('Esta dinâmica está encerrada e não aceita pedidos novos')
      const c = clis.find((y) => y.id === x.customer_id); if (!c) throw new Error('Cliente não encontrado')
      const m = normalizar(x.itens)
      trocar(new Map(), m)
      const numero = Math.max(ultimoNum.get(d.id) ?? 0, ...peds.filter((p) => p.dinamica_id === d.id).map((p) => p.numero)) + 1
      ultimoNum.set(d.id, numero)
      const p: Ped = { id: uid(), dinamica_id: d.id, numero, data: d.data, customer_id: c.id, cliente_nome: c.nome, cliente_telefone: c.telefone,
        status: 'reservado', envio: x.envio ?? null, obs: x.obs?.trim() || null, total: 0, custo_total: 0, unidades: 0,
        pago_em: null, entregue_em: null, cancelado_em: null, created_at: agora(), updated_at: agora(), itens: [] }
      gravar(p, m)
      peds.push(p)
      return espera(pedSaida(p))
    },
    async editarPedido(id, mud) {
      const p = ped(id)
      if (mud.itens) {
        if (p.status !== 'reservado') throw new Error('Só dá para mudar os produtos enquanto o pedido está Reservado')
        if (din(p.dinamica_id).status !== 'aberta') throw new Error('Esta dinâmica está encerrada: os produtos do pedido não podem mudar')
        const m = normalizar(mud.itens)
        trocar(mapa(p), m)
        gravar(p, m)
      }
      if (mud.envio !== undefined) p.envio = mud.envio
      if (mud.obs !== undefined) p.obs = mud.obs?.trim() || null
      p.updated_at = agora()
      return espera(pedSaida(p))
    },
    async definirStatus(id, status) {
      const p = ped(id), t = agora()
      if (status === 'cancelado') {
        if (p.status !== 'cancelado') trocar(mapa(p), new Map())
        peds.splice(peds.indexOf(p), 1)
        return espera(null)
      }
      if (p.status === status) return espera(pedSaida(p))
      if (p.status === 'cancelado') throw new Error('Este pedido foi cancelado e não pode ser reaberto')
      if (status === 'reservado') Object.assign(p, { pago_em: null, entregue_em: null })
      if (status === 'pago') Object.assign(p, { entregue_em: null, pago_em: p.pago_em ?? t })
      if (status === 'entregue') Object.assign(p, { entregue_em: t, pago_em: p.pago_em ?? t })
      p.status = status; p.updated_at = t
      return espera(pedSaida(p))
    },
    async financeiro(filtro = {}) {
      exigirAdm()
      const zero = () => ({ pedidos: 0, unidades: 0, faturamento: 0, custo: 0, recebido: 0 })
      const margem = (f: number, c: number) => (f > 0 ? Math.round(10000 * (f - c) / f) / 100 : null)
      const fechar = (l: ReturnType<typeof zero>): AcaoFinanceiroLinha => ({ ...l, faturamento: cent(l.faturamento), custo: cent(l.custo), recebido: cent(l.recebido),
        lucro: cent(l.faturamento - l.custo), falta_receber: cent(l.faturamento - l.recebido), margem: margem(l.faturamento, l.custo) })
      const geral = zero()
      const prods = new Map<string, { produto_id: string; nome: string; unidades: number; faturamento: number; custo: number }>()
      const pedidos: AcaoFinanceiroPedido[] = []
      const escolhidas = ds.filter((d) => !filtro.dinamica_id || d.id === filtro.dinamica_id)
      if (filtro.dinamica_id && !escolhidas.length) throw new Error('Dinâmica não encontrada')
      const por_dinamica = [...escolhidas].sort((a, b) => b.data.localeCompare(a.data)).flatMap((d) => {
        const l = zero()
        for (const p of [...peds].sort((a, b) => a.numero - b.numero)) {
          if (p.dinamica_id !== d.id || p.status === 'cancelado') continue
          const rec = p.status === 'pago' || p.status === 'entregue' ? p.total : 0
          for (const x of [l, geral]) { x.pedidos++; x.unidades += p.unidades; x.faturamento += p.total; x.custo += p.custo_total; x.recebido += rec }
          for (const i of p.itens) {
            const pp = prods.get(i.produto_id) ?? { produto_id: i.produto_id, nome: i.produto_nome, unidades: 0, faturamento: 0, custo: 0 }
            pp.unidades += i.qtd; pp.faturamento += i.valor; pp.custo += i.custo
            prods.set(i.produto_id, pp)
          }
          if (filtro.com_pedidos) pedidos.push({ dinamica: d.nome, data: p.data, numero: p.numero, cliente_nome: p.cliente_nome, cliente_telefone: p.cliente_telefone,
            status: p.status, envio: p.envio, unidades: p.unidades, total: p.total, custo: cent(p.custo_total), lucro: cent(p.total - p.custo_total),
            itens: p.itens.map((i) => `${i.qtd}x ${i.produto_nome}`).join(', ') })
        }
        return l.pedidos ? [{ dinamica_id: d.id, nome: d.nome, data: d.data, status: d.status, ...fechar(l) }] : []
      })
      const por_produto = [...prods.values()].map((x) => ({ ...x, faturamento: cent(x.faturamento), custo: cent(x.custo),
        lucro: cent(x.faturamento - x.custo), margem: margem(x.faturamento, x.custo) })).sort((a, b) => b.faturamento - a.faturamento)
      return espera({ geral: fechar(geral), por_dinamica, por_produto, pedidos: filtro.com_pedidos ? pedidos : null })
    },
    async config() { return espera({ ...cfg }) },
    async salvarConfig(c) { exigirAdm(); Object.assign(cfg, { pix_chave: c.pix_chave.trim(), pix_recebedor: c.pix_recebedor.trim() }) },
  }
}
