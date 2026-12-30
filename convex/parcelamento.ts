/**
 * Simulador de parcelas (Configurações › Taxas de parcelamento). Só informativo: nenhuma integração com banco.
 * O cálculo fica em `lib/parcelamento.ts` (o mesmo usado pela prévia do painel e pela linha do produto).
 * Mudou a taxa no painel → as consultas abaixo são recalculadas e o site atualiza na hora (reatividade do Convex).
 */
import { ConvexError, v } from 'convex/values'
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import type { Id } from './_generated/dataModel'
import { agora, exigirAdmin, registrar } from './lib/acesso'
import { config } from './lib/base'
import {
  BANCOS_INICIAIS, LIMITE_PARCELAS, recusaParcelamento, REGRAS_PADRAO, simular, taxasUsadas, type BancoTaxas, type RegrasParcelamento,
} from './lib/parcelamento'

type Ctx = QueryCtx | MutationCtx

/** 12 posições (1x..12x): completa com null e corta o excesso. */
const doze = (t: (number | null)[]) => Array.from({ length: LIMITE_PARCELAS }, (_, i) => (typeof t[i] === 'number' ? t[i] : null))

async function lerBancos(ctx: Ctx) {
  const docs = await ctx.db.query('taxasParcelamento').withIndex('por_ordem').collect()
  if (docs.length === 0) return BANCOS_INICIAIS.map((b) => ({ id: null as Id<'taxasParcelamento'> | null, ...b, atualizadoEm: null as string | null }))
  return docs.map((d) => ({ id: d._id as Id<'taxasParcelamento'> | null, banco: d.banco, ativo: d.ativo, taxas: doze(d.taxas), atualizadoEm: d.atualizadoEm as string | null }))
}

async function lerRegras(ctx: Ctx) {
  const doc = await ctx.db.query('configParcelamento').first()
  const regras: RegrasParcelamento = doc
    ? { semJurosAte: doc.semJurosAte, parcelaMinimaCentavos: doc.parcelaMinimaCentavos, maxParcelas: doc.maxParcelas }
    : { ...REGRAS_PADRAO, maxParcelas: Math.max(1, Math.min((await config(ctx)).max_parcelas ?? LIMITE_PARCELAS, LIMITE_PARCELAS)) }
  return { regras, atualizadoEm: doc?.atualizadoEm ?? null }
}

/** Regras usadas pelo site. O máximo respeita também o `max_parcelas` da loja (que valida o pedido). */
async function regrasDoSite(ctx: Ctx) {
  const [bancos, { regras }, s] = await Promise.all([lerBancos(ctx), lerRegras(ctx), config(ctx)])
  const maxParcelas = Math.max(1, Math.min(regras.maxParcelas, s.max_parcelas ?? LIMITE_PARCELAS, LIMITE_PARCELAS))
  return { taxas: taxasUsadas(bancos).map((t) => t.taxa), regras: { ...regras, maxParcelas } }
}

/**
 * Público: taxa usada em cada Nx (a maior entre os bancos ativos; sem o nome do banco) e as regras.
 * Usada pela linha "ou em até Nx" da página e do card do produto, que calculam com a mesma função do servidor.
 */
export const regras = query({
  args: {},
  handler: async (ctx) => regrasDoSite(ctx),
})

/** Público: simulação do checkout. Total em centavos (produtos + frete). */
export const simularParcelas = query({
  args: { totalCentavos: v.number() },
  handler: async (ctx, a) => {
    const total = Math.round(a.totalCentavos)
    if (!Number.isFinite(total) || total < 0 || total > 1_000_000_000) throw new ConvexError('Total inválido')
    const { taxas, regras } = await regrasDoSite(ctx)
    return simular(total, taxas, regras)
  },
})

/** ADM: tudo para a tela de Configurações (taxas de cada banco, regras e data da última atualização). */
export const painel = query({
  args: {},
  handler: async (ctx) => {
    await exigirAdmin(ctx)
    const [bancos, { regras, atualizadoEm }] = await Promise.all([lerBancos(ctx), lerRegras(ctx)])
    const datas = [atualizadoEm, ...bancos.map((b) => b.atualizadoEm)].filter((d): d is string => !!d).sort()
    return {
      bancos: bancos.map((b) => ({ id: b.id, banco: b.banco, ativo: b.ativo, taxas: b.taxas })),
      ...regras,
      atualizadoEm: datas[datas.length - 1] ?? null,
    }
  },
})

const vBanco = v.object({
  id: v.optional(v.union(v.string(), v.null())),
  banco: v.string(), ativo: v.boolean(), taxas: v.array(v.union(v.number(), v.null())),
})

/**
 * ADM: salva bancos (editar, ativar/desativar, adicionar; banco que sumiu da lista é removido), taxas e regras de uma vez.
 * O `max_parcelas` da loja acompanha o máximo daqui (o pedido é validado por ele).
 */
export const salvar = mutation({
  args: { bancos: v.array(vBanco), semJurosAte: v.number(), parcelaMinimaCentavos: v.number(), maxParcelas: v.number() },
  handler: async (ctx, a) => {
    const eu = await exigirAdmin(ctx)
    const bancos: BancoTaxas[] = a.bancos.map((b) => ({ banco: b.banco.trim(), ativo: b.ativo, taxas: doze(b.taxas) }))
    const regras: RegrasParcelamento = { semJurosAte: a.semJurosAte, parcelaMinimaCentavos: a.parcelaMinimaCentavos, maxParcelas: a.maxParcelas }
    const recusa = recusaParcelamento(bancos, regras)
    if (recusa) throw new ConvexError(recusa)

    const t = agora()
    const antes = await ctx.db.query('taxasParcelamento').collect()
    const manter = new Set<string>()
    for (const [i, b] of a.bancos.entries()) {
      const id = b.id ? ctx.db.normalizeId('taxasParcelamento', b.id) : null
      const dados = { ...bancos[i], ordem: i + 1, atualizadoEm: t }
      if (id && antes.some((x) => x._id === id)) { await ctx.db.patch(id, dados); manter.add(id) }
      else manter.add(await ctx.db.insert('taxasParcelamento', dados))
    }
    for (const x of antes) if (!manter.has(x._id)) await ctx.db.delete(x._id)

    const cfg = await ctx.db.query('configParcelamento').first()
    if (cfg) await ctx.db.patch(cfg._id, { ...regras, atualizadoEm: t })
    else await ctx.db.insert('configParcelamento', { ...regras, atualizadoEm: t })
    const s = await ctx.db.query('settings').first()
    if (s && s.max_parcelas !== regras.maxParcelas) await ctx.db.patch(s._id, { max_parcelas: regras.maxParcelas, updated_at: t })

    await registrar(ctx, eu, 'alterar_taxas_parcelamento', 'parcelamento', null,
      antes.map((x) => ({ banco: x.banco, ativo: x.ativo, taxas: x.taxas })), { bancos, ...regras })
    return t
  },
})

/** Seed: os dois bancos com as taxas iniciais e as regras padrão. Não faz nada se já existir. `npx convex run parcelamento:iniciar` */
export const iniciar = internalMutation({
  args: {},
  handler: async (ctx) => {
    const t = agora()
    let feito = false
    if (!(await ctx.db.query('taxasParcelamento').first())) {
      for (const [i, b] of BANCOS_INICIAIS.entries()) await ctx.db.insert('taxasParcelamento', { ...b, ordem: i + 1, atualizadoEm: t })
      feito = true
    }
    if (!(await ctx.db.query('configParcelamento').first())) {
      await ctx.db.insert('configParcelamento', { ...REGRAS_PADRAO, atualizadoEm: t })
      feito = true
    }
    return feito ? 'criado' : 'já existe'
  },
})
