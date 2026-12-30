/** A lista da tela de Pedidos vem sem itens e histórico; o detalhe e a lista do assistente continuam completos. */
import { describe, expect, it } from 'vitest'
import { api } from '../../convex/_generated/api'
import { equipe, novoBanco, pedidoPublico, semear } from './base'

describe('lista de pedidos leve', () => {
  it('sem itens nem histórico; obter e a lista completa trazem tudo', async () => {
    const t = novoBanco(); const { produto } = await semear(t, { estoque: 10 }); const adm = await equipe(t, 'admin')
    const ped: any = await adm.como.mutation(api.loja.criarPedidoEquipe, { pedido: { ...pedidoPublico(produto as string), items: [{ product_id: produto, qtd: 2 }], canal: 'vendedor' } as any })
    const leve: any[] = await adm.como.query(api.pedidos.listarLeve, {})
    expect(leve.find((o) => o.id === ped.id)).toMatchObject({ resumo: true, order_items: [], order_status_history: [], total: expect.any(Number) })
    const completo: any = await adm.como.query(api.pedidos.obter, { id: ped.id })
    expect(completo.order_items).toEqual([expect.objectContaining({ qtd: 2 })])
    expect(completo.order_status_history.length).toBeGreaterThan(0)
    const todos: any[] = await adm.como.query(api.pedidos.listar, {})
    expect(todos.find((o) => o.id === ped.id).order_items).toHaveLength(1)
  })
  it('vendedor vê os mesmos pedidos nas duas listas, e nunca os de outro', async () => {
    const t = novoBanco(); const { produto } = await semear(t, { estoque: 20 })
    const v1 = await equipe(t, 'vendedor', 'Vendedor Um'), v2 = await equipe(t, 'vendedor', 'Vendedor Dois')
    const criar = (q: any) => q.como.mutation(api.loja.criarPedidoEquipe, { pedido: { ...pedidoPublico(produto as string), canal: 'vendedor' } as any }) as Promise<any>
    const meu = await criar(v1), outro = await criar(v2)
    const leve = (await v1.como.query(api.pedidos.listarLeve, {}) as any[]).map((o) => o.id)
    expect(leve).toContain(meu.id)
    expect(leve).not.toContain(outro.id)
    expect(leve).toEqual((await v1.como.query(api.pedidos.listar, {}) as any[]).map((o) => o.id))
  })
  it('visitante não lê a lista', async () => {
    await expect(novoBanco().query(api.pedidos.listarLeve, {})).rejects.toThrow()
  })
})
