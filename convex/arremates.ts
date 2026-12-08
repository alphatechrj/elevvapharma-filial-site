/**
 * Ações no grupo: controle de estoque das dinâmicas do grupo de WhatsApp (docs/especificacao-acoes-dinamicas.md).
 *
 * - Estoque PRÓPRIO do grupo (`grupo_produtos`), separado do catálogo do site, e contínuo entre as dinâmicas.
 * - Lançar o pedido já baixa o estoque (status "reservado"), na mesma transação: a mesma unidade nunca é vendida duas vezes.
 * - Cancelado devolve as unidades. Preço e custo ficam gravados no item na hora da venda.
 * - Toda a equipe lança, confere e muda status. Custo, lucro, entradas, produtos, resumo financeiro, dinâmicas, Pix
 *   e o histórico antigo são só do ADM — e o servidor nem devolve custo para quem não é ADM.
 * - `arremate_itens`, `arremate_folhas` e `arremate_vendas` são o histórico da versão anterior: só leitura.
 */
import { ConvexError, v } from 'convex/values'
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import type { Doc, Id } from './_generated/dataModel'
import { agora, ehAdmin, exigirAdmin, exigirEquipe, registrar } from './lib/acesso'
import { saida } from './lib/doc'
import { brPhone, cent, digitos, semAcento, telefoneValido } from './lib/regras'
import { vendasAcoes } from './lib/vendas'
import { internal } from './_generated/api'

type Ctx = QueryCtx | MutationCtx
const STATUS = v.union(v.literal('reservado'), v.literal('pago'), v.literal('entregue'), v.literal('cancelado'))
const ENVIO = v.union(v.literal('motoboy'), v.literal('sedex'), v.null())
type Status = Doc<'arremate_pedidos'>['status']
const vItens = v.array(v.object({ produto_id: v.string(), qtd: v.number() }))

const inteiro = (n: number, campo: string, min = 0) => {
  if (!Number.isInteger(n) || n < min) throw new ConvexError(`${campo}: informe um número inteiro${min > 0 ? ` maior que ${min - 1}` : ''}`)
  return n
}
const nomeLimpo = (t: string, campo = 'Nome') => {
  const n = t.replace(/\s+/g, ' ').trim()
  if (n.length < 2) throw new ConvexError(`${campo}: informe pelo menos 2 letras`)
  return n.slice(0, 120)
}
const unid = (n: number) => `${n} ${n === 1 ? 'unidade' : 'unidades'}`
/** Custo médio ponderado de todas as entradas do produto (0 se ainda não houve entrada). */
const custoMedio = (p: Doc<'grupo_produtos'>) => (p.unidades_entradas > 0 ? p.custo_entrado / p.unidades_entradas : 0)

// ───────────── leitura comum ─────────────

async function dinamicaDe(ctx: Ctx, id: string): Promise<Doc<'arremate_dinamicas'>> {
  const did = ctx.db.normalizeId('arremate_dinamicas', id)
  const d = did && (await ctx.db.get(did))
  if (!d) throw new ConvexError('Dinâmica não encontrada')
  return d
}
async function produtoDe(ctx: Ctx, id: string): Promise<Doc<'grupo_produtos'>> {
  const pid = ctx.db.normalizeId('grupo_produtos', id)
  const p = pid && (await ctx.db.get(pid))
  if (!p) throw new ConvexError('Produto não encontrado')
  return p
}
async function pedidoDe(ctx: Ctx, id: string): Promise<Doc<'arremate_pedidos'>> {
  const pid = ctx.db.normalizeId('arremate_pedidos', id)
  const p = pid && (await ctx.db.get(pid))
  if (!p) throw new ConvexError('Pedido não encontrado')
  return p
}
/** O temporizador da dinâmica já chegou ao fim? (o encerramento agendado pode levar alguns instantes) */
const tempoAcabou = (d: Doc<'arremate_dinamicas'>) => !!d.termina_em && Date.parse(d.termina_em) <= Date.now()
const itensDe = (ctx: Ctx, pedido: Id<'arremate_pedidos'>) =>
  ctx.db.query('arremate_pedido_itens').withIndex('por_pedido', (q) => q.eq('pedido_id', pedido)).collect()

/** Produto para a tela. Custo e somas de entradas só para o ADM. */
function produtoSaida(p: Doc<'grupo_produtos'>, adm: boolean) {
  const base = { id: p._id as string, nome: p.nome, unidades_por_caixa: p.unidades_por_caixa, preco_venda: p.preco_venda,
    estoque_minimo: p.estoque_minimo, ativo: p.ativo, estoque: p.estoque }
  if (!adm) return base
  const custo = custoMedio(p)
  return { ...base, custo_medio: cent(custo), unidades_entradas: p.unidades_entradas, lucro_unidade: cent(p.preco_venda - custo),
    margem: p.preco_venda > 0 ? Math.round(10000 * (p.preco_venda - custo) / p.preco_venda) / 100 : null }
}

/** Pedido para a tela (com os itens). Custo só para o ADM. */
async function pedidoSaida(ctx: Ctx, p: Doc<'arremate_pedidos'>, adm: boolean) {
  const itens = (await itensDe(ctx, p._id)).map((i) => ({
    id: i._id as string, produto_id: i.produto_id as string, produto_nome: i.produto_nome, qtd: i.qtd, preco_unit: i.preco_unit, valor: i.valor,
    ...(adm ? { custo_unit: cent(i.custo_unit), custo: i.custo } : {}),
  }))
  const { custo_total, pago_por, criado_por, ...resto } = saida(p)
  void pago_por; void criado_por
  return { ...resto, itens, ...(adm ? { custo_total } : {}) }
}

// ───────────── baixa e devolução de estoque ─────────────

/** Junta linhas repetidas do mesmo produto e valida as quantidades. */
async function normalizarItens(ctx: Ctx, itens: { produto_id: string; qtd: number }[]) {
  const m = new Map<Id<'grupo_produtos'>, number>()
  for (const i of itens) {
    if (!i.qtd) continue
    const p = await produtoDe(ctx, i.produto_id)
    inteiro(i.qtd, `Quantidade de ${p.nome}`, 1)
    m.set(p._id, (m.get(p._id) ?? 0) + i.qtd)
  }
  if (!m.size) throw new ConvexError('Escolha pelo menos um produto com quantidade')
  return m
}

/**
 * Aplica no estoque a troca de "antes" por "depois" (mapas produto → unidades). Confere TUDO antes de gravar:
 * se algum produto não tiver unidades suficientes, nada é alterado e o erro diz quanto há.
 */
async function trocarEstoque(ctx: MutationCtx, antes: Map<Id<'grupo_produtos'>, number>, depois: Map<Id<'grupo_produtos'>, number>) {
  const ids = new Set([...antes.keys(), ...depois.keys()])
  const novos: [Doc<'grupo_produtos'>, number][] = []
  for (const id of ids) {
    const p = (await ctx.db.get(id))!
    const devolve = antes.get(id) ?? 0, leva = depois.get(id) ?? 0
    if (leva > devolve && !p.ativo) throw new ConvexError(`${p.nome} está inativo e não pode ser vendido`)
    const disponivel = p.estoque + devolve
    if (leva > disponivel) throw new ConvexError(`Só há ${unid(Math.max(0, disponivel))} de ${p.nome}`)
    novos.push([p, disponivel - leva])
  }
  for (const [p, estoque] of novos) if (estoque !== p.estoque) await ctx.db.patch(p._id, { estoque, updated_at: agora() })
}

const mapaDosItens = (itens: Doc<'arremate_pedido_itens'>[]) => {
  const m = new Map<Id<'grupo_produtos'>, number>()
  for (const i of itens) m.set(i.produto_id, (m.get(i.produto_id) ?? 0) + i.qtd)
  return m
}

/** Grava os itens com o preço atual e o custo médio de agora; devolve os totais. */
async function gravarItens(ctx: MutationCtx, pedido: Id<'arremate_pedidos'>, m: Map<Id<'grupo_produtos'>, number>) {
  let total = 0, custo = 0, unidades = 0
  for (const [id, qtd] of m) {
    const p = (await ctx.db.get(id))!
    const cu = custoMedio(p)
    const valor = cent(p.preco_venda * qtd), c = cent(cu * qtd)
    await ctx.db.insert('arremate_pedido_itens', { pedido_id: pedido, produto_id: id, produto_nome: p.nome, qtd, preco_unit: p.preco_venda,
      custo_unit: cu, valor, custo: c })
    total += valor; custo += c; unidades += qtd
  }
  return { total: cent(total), custo_total: cent(custo), unidades }
}

const metasDepois = (ctx: MutationCtx) => ctx.scheduler.runAfter(0, internal.pedidos.verificarMetasAgendada, {})

// ───────────── dashboard ─────────────

export const resumo = query({
  args: { de: v.string(), ate: v.string() },
  handler: async (ctx, a) => {
    await exigirAdmin(ctx)
    const vs = await vendasAcoes(ctx, a.de, a.ate)
    type V = (typeof vs)[number]
    const soma = (xs: V[], f: (x: V) => number) => cent(xs.reduce((s, x) => s + f(x), 0))
    const agrupar = <K>(chave: (x: V) => K) => {
      const m = new Map<K, V[]>()
      for (const x of vs) m.set(chave(x), [...(m.get(chave(x)) ?? []), x])
      return [...m]
    }
    const cli = (x: V) => x.cliente.trim().toLowerCase()
    const dinamicas = new Map<string, Doc<'arremate_dinamicas'>>()
    for (const id of new Set(vs.map((x) => x.dinamica_id))) { const d = await ctx.db.get(id); if (d) dinamicas.set(id, d) }
    return {
      total: soma(vs, (x) => x.valor), itens: soma(vs, (x) => x.qtd), linhas: vs.length,
      clientes: new Set(vs.map(cli)).size, dinamicas: dinamicas.size,
      por_dia: agrupar((x) => x.data).map(([dia, l]) => ({ dia, total: soma(l, (x) => x.valor) })).sort((x, y) => x.dia.localeCompare(y.dia)),
      por_produto: agrupar((x) => x.produto_nome).map(([produto, l]) => ({ produto, un: soma(l, (x) => x.qtd), total: soma(l, (x) => x.valor) }))
        .sort((x, y) => y.total - x.total),
      por_grupo: agrupar((x) => x.grupo?.trim() || (x.origem === 'pedido' ? 'Pedidos' : 'Sem lista')).map(([grupo, l]) => ({ grupo, total: soma(l, (x) => x.valor),
        itens: soma(l, (x) => x.qtd), clientes: new Set(l.map(cli)).size })).sort((x, y) => y.total - x.total),
      top_clientes: agrupar(cli).map(([, l]) => ({ cliente: l.map((x) => x.cliente).sort()[0], total: soma(l, (x) => x.valor), itens: soma(l, (x) => x.qtd) }))
        .sort((x, y) => y.total - x.total).slice(0, 8),
      por_dinamica: agrupar((x) => x.dinamica_id).filter(([id]) => dinamicas.has(id))
        .map(([id, l]) => ({ nome: dinamicas.get(id)!.nome, data: dinamicas.get(id)!.data, total: soma(l, (x) => x.valor), itens: soma(l, (x) => x.qtd) }))
        .sort((x, y) => y.data.localeCompare(x.data)),
    }
  },
})

// ───────────── dinâmicas ─────────────

export const dinamicas = query({
  args: {},
  handler: async (ctx) => {
    await exigirEquipe(ctx)
    const ds = (await ctx.db.query('arremate_dinamicas').collect())
      .sort((x, y) => y.data.localeCompare(x.data) || y.created_at.localeCompare(x.created_at))
    return await Promise.all(ds.map(async (d) => {
      const ps = (await ctx.db.query('arremate_pedidos').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).collect())
        .filter((p) => p.status !== 'cancelado')
      const antigas = await ctx.db.query('arremate_vendas').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).collect()
      return { id: d._id as string, nome: d.nome, data: d.data, status: d.status as 'aberta' | 'encerrada', created_at: d.created_at, termina_em: d.termina_em ?? null,
        pedidos: ps.length, linhas: antigas.length,
        total: cent(ps.reduce((s, p) => s + p.total, 0) + antigas.reduce((s, x) => s + x.valor, 0)) }
    }))
  },
})

/** Pedidos da dinâmica (com itens). O histórico antigo (vendas por folha) só vai para o ADM. */
export const detalhe = query({
  args: { id: v.string() },
  handler: async (ctx, a) => {
    const eu = await exigirEquipe(ctx)
    const adm = ehAdmin(eu)
    const d = await dinamicaDe(ctx, a.id)
    const ps = await ctx.db.query('arremate_pedidos').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).collect()
    const antigas = adm
      ? (await ctx.db.query('arremate_vendas').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).collect())
        .sort((x, y) => x.created_at.localeCompare(y.created_at)).map(saida)
      : []
    return {
      dinamica: { id: d._id as string, nome: d.nome, data: d.data, status: d.status as 'aberta' | 'encerrada', created_at: d.created_at, termina_em: d.termina_em ?? null },
      pedidos: await Promise.all(ps.sort((x, y) => x.numero - y.numero).map((p) => pedidoSaida(ctx, p, adm))),
      vendas_antigas: antigas,
    }
  },
})

export const salvarDinamica = mutation({
  args: {
    id: v.optional(v.string()), nome: v.string(), data: v.string(), status: v.optional(v.union(v.literal('aberta'), v.literal('encerrada'))),
    /** temporizador: hora em que a dinâmica encerra sozinha (ISO). Ausente = mantém o atual; null = sem temporizador. */
    termina_em: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, a) => {
    const eu = await exigirAdmin(ctx)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.data)) throw new ConvexError('Data inválida')
    const status = a.status ?? 'aberta'
    const antes = a.id ? await dinamicaDe(ctx, a.id) : null
    let termina_em = a.termina_em === undefined ? (antes?.termina_em ?? null) : a.termina_em
    if (a.termina_em) {
      const ms = Date.parse(a.termina_em)
      if (!Number.isFinite(ms)) throw new ConvexError('Horário do temporizador inválido')
      if (status === 'aberta' && ms <= Date.now()) throw new ConvexError('O horário do temporizador já passou')
      termina_em = new Date(ms).toISOString()
    } else if (termina_em && status === 'aberta' && Date.parse(termina_em) <= Date.now()) {
      termina_em = null   // reabrir depois que o tempo acabou: a dinâmica volta sem temporizador
    }
    const campos = { nome: nomeLimpo(a.nome, 'Nome da dinâmica').slice(0, 80), data: a.data, status, termina_em }
    const agendar = async (id: Id<'arremate_dinamicas'>) => {
      if (termina_em && status === 'aberta' && termina_em !== antes?.termina_em) {
        await ctx.scheduler.runAt(Date.parse(termina_em), internal.arremates.encerrarPorTempo, { id, termina_em })
      }
    }
    if (antes) {
      const d = antes
      if (d.data !== a.data && (await ctx.db.query('arremate_pedidos').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).first())) {
        // a data da dinâmica é a data das vendas: muda junto nos pedidos, para o dashboard e as metas continuarem certos
        for (const p of await ctx.db.query('arremate_pedidos').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).collect()) {
          await ctx.db.patch(p._id, { data: a.data })
        }
      }
      await ctx.db.patch(d._id, campos)
      await agendar(d._id)
      await registrar(ctx, eu, 'acao_dinamica_editada', 'arremate', d._id, { nome: d.nome, data: d.data, status: d.status, termina_em: d.termina_em ?? null }, campos)
      return d._id as string
    }
    const id = await ctx.db.insert('arremate_dinamicas', { ...campos, padrao_id: null, criado_por: eu._id, created_at: agora() })
    await agendar(id)
    await registrar(ctx, eu, 'acao_dinamica_criada', 'arremate', id, null, campos)
    return id as string
  },
})

/** Agendado pelo temporizador: encerra a dinâmica, se ela ainda estiver aberta com o mesmo horário (o ADM pode ter mudado ou tirado). */
export const encerrarPorTempo = internalMutation({
  args: { id: v.id('arremate_dinamicas'), termina_em: v.string() },
  handler: async (ctx, a) => {
    const d = await ctx.db.get(a.id)
    if (!d || d.status !== 'aberta' || d.termina_em !== a.termina_em) return
    await ctx.db.patch(d._id, { status: 'encerrada' })
    await registrar(ctx, null, 'acao_dinamica_encerrada_tempo', 'arremate', d._id, { status: 'aberta' }, { status: 'encerrada', termina_em: d.termina_em })
  },
})

export const excluirDinamica = mutation({
  args: { id: v.string() },
  handler: async (ctx, a) => {
    const eu = await exigirAdmin(ctx)
    const d = await dinamicaDe(ctx, a.id)
    if (await ctx.db.query('arremate_pedidos').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).first()) {
      throw new ConvexError('Esta dinâmica tem pedidos. Para desfazer um pedido, cancele-o; a dinâmica fica no histórico.')
    }
    if (await ctx.db.query('arremate_vendas').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).first()) {
      throw new ConvexError('Esta dinâmica tem vendas no histórico e não pode ser excluída.')
    }
    for (const i of await ctx.db.query('arremate_itens').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).collect()) await ctx.db.delete(i._id)
    for (const f of await ctx.db.query('arremate_folhas').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).collect()) {
      if (f.foto_storage) await ctx.storage.delete(f.foto_storage)
      await ctx.db.delete(f._id)
    }
    await ctx.db.delete(d._id)
    await registrar(ctx, eu, 'acao_dinamica_excluida', 'arremate', d._id, { nome: d.nome, data: d.data }, null)
  },
})

// ───────────── produtos e entradas ─────────────

export const produtos = query({
  args: {},
  handler: async (ctx) => {
    const eu = await exigirEquipe(ctx)
    return (await ctx.db.query('grupo_produtos').collect())
      .sort((x, y) => Number(y.ativo) - Number(x.ativo) || x.nome.localeCompare(y.nome, 'pt-BR'))
      .map((p) => produtoSaida(p, ehAdmin(eu)))
  },
})

export const salvarProduto = mutation({
  args: { id: v.optional(v.string()), nome: v.string(), unidades_por_caixa: v.number(), preco_venda: v.number(), estoque_minimo: v.number(), ativo: v.boolean() },
  handler: async (ctx, a) => {
    const eu = await exigirAdmin(ctx)
    const nome = nomeLimpo(a.nome, 'Nome do produto')
    inteiro(a.unidades_por_caixa, 'Unidades por caixa', 1)
    inteiro(a.estoque_minimo, 'Estoque mínimo')
    if (!(a.preco_venda > 0) || a.preco_venda > 1_000_000) throw new ConvexError('Preço de venda inválido')
    const atual = a.id ? await produtoDe(ctx, a.id) : null
    const igual = (await ctx.db.query('grupo_produtos').collect()).find((p) => semAcento(p.nome) === semAcento(nome) && p._id !== atual?._id)
    if (igual) throw new ConvexError(`Já existe um produto chamado ${igual.nome}`)
    const campos = { nome, unidades_por_caixa: a.unidades_por_caixa, preco_venda: cent(a.preco_venda), estoque_minimo: a.estoque_minimo,
      ativo: a.ativo, updated_at: agora() }
    if (atual) {
      await ctx.db.patch(atual._id, campos)
      await registrar(ctx, eu, 'acao_produto_editado', 'grupo_produto', atual._id,
        { nome: atual.nome, preco_venda: atual.preco_venda, ativo: atual.ativo }, { nome, preco_venda: campos.preco_venda, ativo: a.ativo })
      return atual._id as string
    }
    const id = await ctx.db.insert('grupo_produtos', { ...campos, estoque: 0, unidades_entradas: 0, custo_entrado: 0, created_at: agora() })
    await registrar(ctx, eu, 'acao_produto_criado', 'grupo_produto', id, null, { nome, preco_venda: campos.preco_venda })
    return id as string
  },
})

export const entradas = query({
  args: {},
  handler: async (ctx) => {
    await exigirAdmin(ctx)
    const es = (await ctx.db.query('grupo_entradas').withIndex('por_data').order('desc').take(500))
    const nomes = new Map<string, string>()
    for (const e of es) if (!nomes.has(e.produto_id)) nomes.set(e.produto_id, (await ctx.db.get(e.produto_id))?.nome ?? 'Produto')
    return es.sort((x, y) => y.data.localeCompare(x.data) || y.created_at.localeCompare(x.created_at))
      .map((e) => ({ ...saida(e), produto_id: e.produto_id as string, produto_nome: nomes.get(e.produto_id)!, custo_unitario: cent(e.custo_unitario),
        custo_total: cent(e.unidades * e.custo_unitario) }))
  },
})

export const registrarEntrada = mutation({
  args: { data: v.string(), produto_id: v.string(), caixas: v.number(), unidades_avulsas: v.number(), custo_caixa: v.number() },
  handler: async (ctx, a) => {
    const eu = await exigirAdmin(ctx)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.data)) throw new ConvexError('Data inválida')
    const p = await produtoDe(ctx, a.produto_id)
    inteiro(a.caixas, 'Caixas'); inteiro(a.unidades_avulsas, 'Unidades avulsas')
    if (!(a.custo_caixa >= 0) || a.custo_caixa > 1_000_000) throw new ConvexError('Custo da caixa inválido')
    const unidades = a.caixas * p.unidades_por_caixa + a.unidades_avulsas
    if (unidades < 1) throw new ConvexError('Informe pelo menos 1 caixa ou 1 unidade avulsa')
    const custo_unitario = a.custo_caixa / p.unidades_por_caixa
    const id = await ctx.db.insert('grupo_entradas', { data: a.data, produto_id: p._id, caixas: a.caixas, unidades_avulsas: a.unidades_avulsas,
      custo_caixa: cent(a.custo_caixa), unidades, custo_unitario, criado_por: eu._id, created_at: agora() })
    await ctx.db.patch(p._id, { estoque: p.estoque + unidades, unidades_entradas: p.unidades_entradas + unidades,
      custo_entrado: p.custo_entrado + unidades * custo_unitario, updated_at: agora() })
    await registrar(ctx, eu, 'acao_entrada', 'grupo_produto', p._id, null, { produto: p.nome, unidades, custo_caixa: cent(a.custo_caixa) })
    return id as string
  },
})

/** Desfaz uma entrada lançada errada (só se as unidades ainda estiverem no estoque). */
export const excluirEntrada = mutation({
  args: { id: v.string() },
  handler: async (ctx, a) => {
    const eu = await exigirAdmin(ctx)
    const eid = ctx.db.normalizeId('grupo_entradas', a.id)
    const e = eid && (await ctx.db.get(eid))
    if (!e) throw new ConvexError('Entrada não encontrada')
    const p = (await ctx.db.get(e.produto_id))!
    if (p.estoque < e.unidades) throw new ConvexError(`Não dá para excluir: parte destas unidades já foi vendida (só há ${unid(p.estoque)} de ${p.nome}).`)
    await ctx.db.patch(p._id, { estoque: p.estoque - e.unidades, unidades_entradas: p.unidades_entradas - e.unidades,
      custo_entrado: Math.max(0, p.custo_entrado - e.unidades * e.custo_unitario), updated_at: agora() })
    await ctx.db.delete(e._id)
    await registrar(ctx, eu, 'acao_entrada_excluida', 'grupo_produto', p._id, { produto: p.nome, unidades: e.unidades, custo_caixa: e.custo_caixa }, null)
  },
})

// ───────────── clientes (cadastro do site) ─────────────

export const buscarClientes = query({
  args: { termo: v.string() },
  handler: async (ctx, a) => {
    await exigirEquipe(ctx)
    const termo = a.termo.trim()
    const tel = digitos(termo)
    let achados: Doc<'customers'>[]
    if (tel.length >= 4 && tel.length === termo.replace(/[\s()+-]/g, '').length) {
      const t = brPhone(tel)
      achados = await ctx.db.query('customers').withIndex('por_telefone', (q) => q.gte('telefone', t).lt('telefone', t + '￿')).take(8)
      if (!achados.length) achados = (await ctx.db.query('customers').take(5000)).filter((c) => c.telefone.includes(tel)).slice(0, 8)
    } else {
      const s = semAcento(termo)
      if (s.length < 2) return []
      achados = (await ctx.db.query('customers').take(5000)).filter((c) => semAcento(c.nome).includes(s))
        .sort((x, y) => Number(!semAcento(x.nome).startsWith(s)) - Number(!semAcento(y.nome).startsWith(s)) || x.nome.localeCompare(y.nome, 'pt-BR'))
        .slice(0, 8)
    }
    return achados.map((c) => ({ id: c._id as string, nome: c.nome, telefone: c.telefone }))
  },
})

/** Cadastro rápido (nome + telefone). Se o telefone já existe, devolve o cliente existente sem mudar o cadastro. */
export const cadastrarCliente = mutation({
  args: { nome: v.string(), telefone: v.string() },
  handler: async (ctx, a) => {
    const eu = await exigirEquipe(ctx)
    const telefone = brPhone(a.telefone)
    if (!telefoneValido(telefone) || telefone.length > 11) throw new ConvexError('Telefone inválido: use só números, com DDD')
    const existente = await ctx.db.query('customers').withIndex('por_telefone', (q) => q.eq('telefone', telefone)).first()
    if (existente) return { id: existente._id as string, nome: existente.nome, telefone: existente.telefone, existente: true }
    const nome = nomeLimpo(a.nome)
    const id = await ctx.db.insert('customers', { telefone, nome, documento: null, created_at: agora(), updated_at: agora() })
    await registrar(ctx, eu, 'acao_cliente_cadastrado', 'cliente', id, null, { nome, telefone })
    return { id: id as string, nome, telefone, existente: false }
  },
})

// ───────────── pedidos ─────────────

export const criarPedido = mutation({
  args: { dinamica_id: v.string(), customer_id: v.string(), itens: vItens, envio: v.optional(ENVIO), obs: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, a) => {
    const eu = await exigirEquipe(ctx)
    const d = await dinamicaDe(ctx, a.dinamica_id)
    if (d.status !== 'aberta') throw new ConvexError('Esta dinâmica está encerrada e não aceita pedidos novos')
    if (tempoAcabou(d)) throw new ConvexError('O tempo desta dinâmica acabou e ela não aceita pedidos novos')
    const cid = ctx.db.normalizeId('customers', a.customer_id)
    const c = cid && (await ctx.db.get(cid))
    if (!c) throw new ConvexError('Cliente não encontrado')
    const itens = await normalizarItens(ctx, a.itens)
    await trocarEstoque(ctx, new Map(), itens)
    const ultimo = await ctx.db.query('arremate_pedidos').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).order('desc').first()
    // cancelar apaga o pedido: o número segue de onde parou para não repetir um número já passado ao cliente
    const numero = Math.max(ultimo?.numero ?? 0, d.ultimo_numero ?? 0) + 1
    await ctx.db.patch(d._id, { ultimo_numero: numero })
    const t = agora()
    const id = await ctx.db.insert('arremate_pedidos', { dinamica_id: d._id, numero, data: d.data,
      customer_id: c._id, cliente_nome: c.nome, cliente_telefone: c.telefone, status: 'reservado', envio: a.envio ?? null,
      obs: a.obs?.trim().slice(0, 200) || null, total: 0, custo_total: 0, unidades: 0,
      pago_em: null, pago_por: null, entregue_em: null, cancelado_em: null, criado_por: eu._id, created_at: t, updated_at: t })
    const totais = await gravarItens(ctx, id, itens)
    await ctx.db.patch(id, totais)
    const p = (await ctx.db.get(id))!
    await registrar(ctx, eu, 'acao_pedido_criado', 'arremate', d._id, null, { pedido: p.numero, cliente: c.nome, total: totais.total })
    await metasDepois(ctx)
    return await pedidoSaida(ctx, p, ehAdmin(eu))
  },
})

/** Troca itens (só enquanto Reservado e com a dinâmica aberta), envio e observação. */
export const editarPedido = mutation({
  args: { id: v.string(), itens: v.optional(vItens), envio: v.optional(ENVIO), obs: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, a) => {
    const eu = await exigirEquipe(ctx)
    const p = await pedidoDe(ctx, a.id)
    const patch: Partial<Doc<'arremate_pedidos'>> = { updated_at: agora() }
    if (a.envio !== undefined) patch.envio = a.envio
    if (a.obs !== undefined) patch.obs = a.obs?.trim().slice(0, 200) || null
    if (a.itens) {
      if (p.status !== 'reservado') throw new ConvexError('Só dá para mudar os produtos enquanto o pedido está Reservado')
      const d = (await ctx.db.get(p.dinamica_id))!
      if (d.status !== 'aberta') throw new ConvexError('Esta dinâmica está encerrada: os produtos do pedido não podem mudar')
      const antigos = await itensDe(ctx, p._id)
      const novos = await normalizarItens(ctx, a.itens)
      await trocarEstoque(ctx, mapaDosItens(antigos), novos)
      for (const i of antigos) await ctx.db.delete(i._id)
      Object.assign(patch, await gravarItens(ctx, p._id, novos))
      await registrar(ctx, eu, 'acao_pedido_editado', 'arremate', p.dinamica_id, { pedido: p.numero, total: p.total }, { pedido: p.numero, total: patch.total })
    }
    await ctx.db.patch(p._id, patch)
    if (a.itens) await metasDepois(ctx)
    return await pedidoSaida(ctx, (await ctx.db.get(p._id))!, ehAdmin(eu))
  },
})

/** Reservado → Pago → Entregue (e volta). Cancelar APAGA o pedido por completo e devolve as unidades ao estoque (devolve null). */
export const definirStatus = mutation({
  args: { id: v.string(), status: STATUS },
  handler: async (ctx, a) => {
    const eu = await exigirEquipe(ctx)
    const p = await pedidoDe(ctx, a.id)
    const de: Status = p.status, para: Status = a.status
    const linhas = await itensDe(ctx, p._id)
    if (para === 'cancelado') {
      // pedidos cancelados antes desta regra já devolveram o estoque
      if (de !== 'cancelado') await trocarEstoque(ctx, mapaDosItens(linhas), new Map())
      for (const i of linhas) await ctx.db.delete(i._id)
      await ctx.db.delete(p._id)
      await registrar(ctx, eu, 'acao_pedido_excluido', 'arremate', p.dinamica_id,
        { pedido: p.numero, cliente: p.cliente_nome, status: de, total: p.total }, { excluido: true })
      await metasDepois(ctx)
      return null
    }
    if (de === para) return await pedidoSaida(ctx, p, ehAdmin(eu))
    if (de === 'cancelado') throw new ConvexError('Este pedido foi cancelado e não pode ser reaberto')
    const t = agora()
    const patch: Partial<Doc<'arremate_pedidos'>> = { status: para, updated_at: t }
    if (para === 'reservado') Object.assign(patch, { pago_em: null, pago_por: null, entregue_em: null })
    if (para === 'pago') Object.assign(patch, { entregue_em: null, ...(p.pago_em ? {} : { pago_em: t, pago_por: eu._id }) })
    if (para === 'entregue') Object.assign(patch, { entregue_em: t, ...(p.pago_em ? {} : { pago_em: t, pago_por: eu._id }) })
    await ctx.db.patch(p._id, patch)
    await registrar(ctx, eu, 'acao_pedido_status', 'arremate', p.dinamica_id, { pedido: p.numero, status: de }, { pedido: p.numero, status: para })
    return await pedidoSaida(ctx, (await ctx.db.get(p._id))!, ehAdmin(eu))
  },
})

// ───────────── resumo financeiro (ADM) ─────────────

/**
 * Resumo financeiro só com os pedidos novos (o histórico antigo não tem custo por venda). Cancelados não contam.
 * `dinamica_id` restringe a uma dinâmica; `com_pedidos` devolve também cada pedido com itens (para exportar).
 */
export const financeiro = query({
  args: { dinamica_id: v.optional(v.string()), com_pedidos: v.optional(v.boolean()) },
  handler: async (ctx, { dinamica_id, com_pedidos }) => {
    await exigirAdmin(ctx)
    const ds = dinamica_id ? [await dinamicaDe(ctx, dinamica_id)] : await ctx.db.query('arremate_dinamicas').collect()
    type Linha = { pedidos: number; unidades: number; faturamento: number; custo: number; recebido: number }
    const zero = (): Linha => ({ pedidos: 0, unidades: 0, faturamento: 0, custo: 0, recebido: 0 })
    const margem = (fat: number, custo: number) => (fat > 0 ? Math.round(10000 * (fat - custo) / fat) / 100 : null)
    const fechar = (l: Linha) => ({ ...l, faturamento: cent(l.faturamento), custo: cent(l.custo), recebido: cent(l.recebido),
      lucro: cent(l.faturamento - l.custo), falta_receber: cent(l.faturamento - l.recebido), margem: margem(l.faturamento, l.custo) })
    const geral = zero()
    const porDinamica = []
    const porProduto = new Map<string, { produto_id: string; nome: string; unidades: number; faturamento: number; custo: number }>()
    const pedidos = []
    for (const d of ds.sort((x, y) => y.data.localeCompare(x.data) || y.created_at.localeCompare(x.created_at))) {
      const l = zero()
      for (const p of await ctx.db.query('arremate_pedidos').withIndex('por_dinamica', (q) => q.eq('dinamica_id', d._id)).collect()) {
        if (p.status === 'cancelado') continue
        const recebido = p.status === 'pago' || p.status === 'entregue' ? p.total : 0
        for (const x of [l, geral]) { x.pedidos++; x.unidades += p.unidades; x.faturamento += p.total; x.custo += p.custo_total; x.recebido += recebido }
        const itens = await itensDe(ctx, p._id)
        for (const i of itens) {
          const k = i.produto_id as string
          const pp = porProduto.get(k) ?? { produto_id: k, nome: i.produto_nome, unidades: 0, faturamento: 0, custo: 0 }
          pp.unidades += i.qtd; pp.faturamento += i.valor; pp.custo += i.custo
          porProduto.set(k, pp)
        }
        if (com_pedidos) {
          pedidos.push({ dinamica: d.nome, data: p.data, numero: p.numero, cliente_nome: p.cliente_nome, cliente_telefone: p.cliente_telefone,
            status: p.status, envio: p.envio, unidades: p.unidades, total: p.total, custo: cent(p.custo_total), lucro: cent(p.total - p.custo_total),
            itens: itens.map((i) => `${i.qtd}x ${i.produto_nome}`).join(', ') })
        }
      }
      if (l.pedidos) porDinamica.push({ dinamica_id: d._id as string, nome: d.nome, data: d.data, status: d.status, ...fechar(l) })
    }
    const por_produto = [...porProduto.values()]
      .map((x) => ({ ...x, faturamento: cent(x.faturamento), custo: cent(x.custo), lucro: cent(x.faturamento - x.custo), margem: margem(x.faturamento, x.custo) }))
      .sort((a, b) => b.faturamento - a.faturamento || a.nome.localeCompare(b.nome, 'pt-BR'))
    return { geral: fechar(geral), por_dinamica: porDinamica, por_produto, pedidos: com_pedidos ? pedidos : null }
  },
})

// ───────────── configuração (Pix da mensagem) ─────────────

export const config = query({
  args: {},
  handler: async (ctx) => {
    await exigirEquipe(ctx)
    const c = await ctx.db.query('acoes_config').first()
    return { pix_chave: c?.pix_chave ?? '', pix_recebedor: c?.pix_recebedor ?? '' }
  },
})

export const salvarConfig = mutation({
  args: { pix_chave: v.string(), pix_recebedor: v.string() },
  handler: async (ctx, a) => {
    const eu = await exigirAdmin(ctx)
    const campos = { pix_chave: a.pix_chave.trim().slice(0, 120), pix_recebedor: a.pix_recebedor.trim().slice(0, 120), updated_at: agora() }
    const c = await ctx.db.query('acoes_config').first()
    if (c) await ctx.db.patch(c._id, campos)
    else await ctx.db.insert('acoes_config', campos)
    await registrar(ctx, eu, 'acao_config', 'arremate', null, c ? { pix_chave: c.pix_chave } : null, { pix_chave: campos.pix_chave })
  },
})
