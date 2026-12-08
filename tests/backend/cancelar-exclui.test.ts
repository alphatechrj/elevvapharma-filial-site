/** Cancelar um pedido do catálogo = excluir por completo (estoque volta; nada do pedido fica no banco, só a linha de auditoria). */
import { describe, expect, it } from 'vitest'
import { api } from '../../convex/_generated/api'
import { equipe, novoBanco, pedidoPublico, semear } from './base'

async function cenario() {
  const t = novoBanco()
  const { produto } = await semear(t, { estoque: 10 })
  const adm = await equipe(t, 'admin')
  const ped: any = await adm.como.mutation(api.loja.criarPedidoEquipe, { pedido: { ...pedidoPublico(produto as string, {}, {}), items: [{ product_id: produto, qtd: 3 }], canal: 'vendedor' } as any })
  return { t, adm, produto: produto as any, ped }
}
const contar = (t: any, tabela: string, campo: string, id: string) =>
  t.run(async (ctx: any) => (await ctx.db.query(tabela).collect()).filter((r: any) => r[campo] === id).length)

describe('cancelar pedido do catálogo = excluir por completo', () => {
  it('o estoque volta e o pedido some com itens, histórico, movimentos de estoque, link e erros de frete', async () => {
    const { t, adm, produto, ped } = await cenario()
    expect((await t.run((ctx) => ctx.db.get(produto)) as any).estoque).toBe(7)
    await t.run(async (ctx) => {
      await ctx.db.insert('shipping_errors', { etapa: 'teste', mensagem: 'x', order_id: ped.id, created_at: new Date().toISOString() } as any)
      await ctx.db.insert('order_links', { token: 'tk-teste', seller_id: (await ctx.db.query('profiles').first())!._id, itens_prefill: null, forma_pagamento_prefill: null,
        parcelas_prefill: null, expira_em: new Date(Date.now() + 1e7).toISOString(), usado_em: new Date().toISOString(), order_id: ped.id, created_at: new Date().toISOString() } as any)
    })
    await adm.como.mutation(api.pedidos.definirStatus, { id: ped.id, status: 'cancelado', nota: 'cliente desistiu' })

    expect((await t.run((ctx) => ctx.db.get(produto)) as any).estoque).toBe(10)
    expect(await t.run((ctx) => ctx.db.get(ped.id))).toBeNull()
    for (const [tabela, campo] of [['order_items', 'order_id'], ['order_status_history', 'order_id'], ['stock_movements', 'order_id'],
      ['payments', 'order_id'], ['order_links', 'order_id'], ['shipping_errors', 'order_id']]) {
      expect(await contar(t, tabela, campo, ped.id), tabela).toBe(0)
    }
    const aud = await t.run((ctx) => ctx.db.query('audit_log').collect())
    expect(aud.filter((x) => x.acao === 'excluir_pedido')).toEqual([expect.objectContaining({ entidade_id: ped.codigo, depois: { excluido: true, nota: 'cliente desistiu' } })])
    expect(await adm.como.query(api.pedidos.listar, {})).not.toContainEqual(expect.objectContaining({ id: ped.id }))
  })

  it('pedido pago: some do caixa e dos relatórios', async () => {
    const { t, adm, ped } = await cenario()
    await adm.como.mutation(api.pedidos.confirmarPagamento, { id: ped.id, valor: 300, forma: 'pix' })
    const dia = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
    const antes: any = await adm.como.query(api.relatorios.resumo, { de: dia, ate: dia })
    await adm.como.mutation(api.pedidos.definirStatus, { id: ped.id, status: 'cancelado' })
    const depois: any = await adm.como.query(api.relatorios.resumo, { de: dia, ate: dia })
    expect(antes.faturamento).toBe(300)
    expect(depois.faturamento).toBe(0)
    expect(await t.run((ctx) => ctx.db.get(ped.id))).toBeNull()
  })

  it('com etiqueta do SuperFrete ativa, recusa e não apaga nada', async () => {
    const { t, adm, produto, ped } = await cenario()
    await t.run((ctx) => ctx.db.patch(ped.id, { etiqueta_id: 'et-1', etiqueta_status: 'released' } as any))
    await expect(adm.como.mutation(api.pedidos.definirStatus, { id: ped.id, status: 'cancelado' })).rejects.toThrow('Cancele a etiqueta antes')
    expect(await t.run((ctx) => ctx.db.get(ped.id))).not.toBeNull()
    expect((await t.run((ctx) => ctx.db.get(produto)) as any).estoque).toBe(7)
  })

  it('etiqueta já cancelada não impede', async () => {
    const { t, adm, ped } = await cenario()
    await t.run((ctx) => ctx.db.patch(ped.id, { etiqueta_id: 'et-1', etiqueta_status: 'canceled' } as any))
    await adm.como.mutation(api.pedidos.definirStatus, { id: ped.id, status: 'cancelado' })
    expect(await t.run((ctx) => ctx.db.get(ped.id))).toBeNull()
  })

  it('vendedor só cancela pedido que pode gerenciar', async () => {
    const { t, ped } = await cenario()
    const outra = await equipe(t, 'vendedor', 'Carla')
    await expect(outra.como.mutation(api.pedidos.definirStatus, { id: ped.id, status: 'cancelado' })).rejects.toThrow()
    expect(await t.run((ctx) => ctx.db.get(ped.id))).not.toBeNull()
  })
})
