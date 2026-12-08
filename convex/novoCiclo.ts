/**
 * Novo ciclo: apaga o movimento (pedidos do catálogo, das dinâmicas e da rifa, entradas de estoque, avisos) e zera os estoques.
 * FICAM: equipe e logins, clientes, produtos (preços, fotos, categorias, custos), produtos do grupo (cadastro), configurações,
 * centros de envio, metas (voltam a contar do zero), prêmios/preço/Pix da rifa, padrões das dinâmicas e o registro de auditoria.
 * Só ADM, e só com a frase de confirmação. Roda em partes (o Convex limita o tamanho de cada transação).
 */
import { ConvexError, v } from 'convex/values'
import { internalMutation, mutation, query, type MutationCtx } from './_generated/server'
import { internal } from './_generated/api'
import type { Id, TableNames } from './_generated/dataModel'
import { exigirAdmin, registrar } from './lib/acesso'

export const FRASE = 'NOVO CICLO'

/** Tabelas esvaziadas, na ordem (filhos antes dos pais). */
export const TABELAS_APAGADAS = [
  'order_items', 'order_status_history', 'order_links', 'payments', 'stock_movements', 'shipping_errors', 'shipping_quotes', 'orders',
  'arremate_pedido_itens', 'arremate_pedidos', 'grupo_entradas', 'arremate_vendas', 'arremate_folhas', 'arremate_itens', 'arremate_dinamicas',
  'rifinha_numeros', 'rifinha_expiradas', 'sorteio_participantes',
  'notifications_outbox', 'ia_propostas', 'ia_anexos', 'rate_limits',
] as const satisfies readonly TableNames[]

const LOTE = 200
const LIMITE_CONTAGEM = 500

/** Quantos registros cada tabela tem (até 500; acima disso mostra 500+). Também quantos produtos ficam com estoque zerado. */
export const previa = query({
  args: {},
  handler: async (ctx) => {
    await exigirAdmin(ctx)
    const tabelas: Record<string, number> = {}
    for (const t of TABELAS_APAGADAS) tabelas[t] = (await ctx.db.query(t).take(LIMITE_CONTAGEM + 1)).length
    const produtos = (await ctx.db.query('products').collect()).filter((p) => p.estoque !== 0).length
    const grupo = (await ctx.db.query('grupo_produtos').collect()).filter((p) => p.estoque !== 0 || p.unidades_entradas !== 0).length
    return { tabelas, limite: LIMITE_CONTAGEM, produtos_com_estoque: produtos, grupo_com_estoque: grupo }
  },
})

export const iniciar = mutation({
  args: { confirmacao: v.string() },
  handler: async (ctx, a) => {
    const eu = await exigirAdmin(ctx)
    if (a.confirmacao.trim().toUpperCase() !== FRASE) throw new ConvexError(`Para confirmar, digite ${FRASE}`)
    await registrar(ctx, eu, 'novo_ciclo_iniciado', 'sistema', null, null, { tabelas: TABELAS_APAGADAS })
    await ctx.scheduler.runAfter(0, internal.novoCiclo.passo, { ator: eu._id, apagados: 0 })
  },
})

async function apagarLote(ctx: MutationCtx): Promise<number> {
  for (const t of TABELAS_APAGADAS) {
    const docs = await ctx.db.query(t).take(LOTE)
    if (!docs.length) continue
    for (const d of docs) {
      if (t === 'arremate_folhas') {
        const s = (d as { foto_storage?: Id<'_storage'> }).foto_storage
        if (s && (await ctx.db.system.get(s))) await ctx.storage.delete(s)
      }
      if (t === 'ia_anexos') {
        const s = (d as { storage_id: Id<'_storage'> }).storage_id
        const emUso = await ctx.db.query('product_images').withIndex('por_storage', (q) => q.eq('storage_id', s)).first()
        if (!emUso && (await ctx.db.system.get(s))) await ctx.storage.delete(s)
      }
      await ctx.db.delete(d._id)
    }
    return docs.length
  }
  return 0
}

async function zerarLote(ctx: MutationCtx): Promise<number> {
  const prods = await ctx.db.query('products').filter((q) => q.neq(q.field('estoque'), 0)).take(LOTE)
  for (const p of prods) await ctx.db.patch(p._id, { estoque: 0 })
  if (prods.length) return prods.length
  const grupo = await ctx.db.query('grupo_produtos')
    .filter((q) => q.or(q.neq(q.field('estoque'), 0), q.neq(q.field('unidades_entradas'), 0), q.neq(q.field('custo_entrado'), 0))).take(LOTE)
  for (const p of grupo) await ctx.db.patch(p._id, { estoque: 0, unidades_entradas: 0, custo_entrado: 0 })
  if (grupo.length) return grupo.length
  const metas = await ctx.db.query('sales_goals').filter((q) => q.neq(q.field('notificada_em'), null)).take(LOTE)
  for (const m of metas) await ctx.db.patch(m._id, { notificada_em: null })
  return metas.length
}

export const passo = internalMutation({
  args: { ator: v.id('profiles'), apagados: v.number() },
  handler: async (ctx, a) => {
    const n = await apagarLote(ctx)
    if (n) { await ctx.scheduler.runAfter(0, internal.novoCiclo.passo, { ator: a.ator, apagados: a.apagados + n }); return }
    if (await zerarLote(ctx)) { await ctx.scheduler.runAfter(0, internal.novoCiclo.passo, a); return }
    await registrar(ctx, await ctx.db.get(a.ator), 'novo_ciclo_concluido', 'sistema', null, null, { registros_apagados: a.apagados })
  },
})
