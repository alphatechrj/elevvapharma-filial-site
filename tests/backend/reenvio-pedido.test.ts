/** A2: o mesmo envio repetido (queda de rede, toque em dobro) devolve o mesmo pedido, sem reservar estoque de novo. */
import { expect, it } from 'vitest'
import { api, internal } from '../../convex/_generated/api'
import { equipe, novoBanco, pedidoPublico, semear, type Banco } from './base'

const CHAVE = 'a1b2c3d4-0000-4000-8000-000000000001'
const enviar = (t: Banco, produto: string, extra = {}, chave_envio: string | undefined = CHAVE) =>
  t.mutation(internal.loja.criarPedido, { ip: '1.1.1.1', chave_envio, pedido: pedidoPublico(produto, extra) as never })
const retrato = (t: Banco, produto: any) => t.run(async (ctx) => ({ pedidos: (await ctx.db.query('orders').collect()).length, estoque: ((await ctx.db.get(produto)) as any).estoque }))

it('dois envios com a mesma chave = um pedido e uma reserva', async () => {
  const t = novoBanco(); const { produto } = await semear(t, { estoque: 10 })
  const a = await enviar(t, produto), b = await enviar(t, produto)
  expect(b).toEqual(a)
  expect(await retrato(t, produto)).toEqual({ pedidos: 1, estoque: 9 })
})
it('último item: o reenvio não responde "estoque insuficiente" ao próprio comprador', async () => {
  const t = novoBanco(); const { produto } = await semear(t, { estoque: 1 })
  const a = await enviar(t, produto)
  expect((await enviar(t, produto)).codigo).toBe(a.codigo)
})
it('vale também para o link de uso único', async () => {
  const t = novoBanco(); const { produto } = await semear(t, { estoque: 5 }); const v = await equipe(t, 'vendedor')
  const token = await v.como.mutation(api.pedidos.criarLink, { itens: [{ product_id: produto, qtd: 1 }], forma: null, parcelas: null }) as string
  const a = await enviar(t, produto, { canal: 'link', link_token: token })
  expect((await enviar(t, produto, { canal: 'link', link_token: token })).codigo).toBe(a.codigo)
})
it('chave diferente, ou nenhuma (site antigo aberto), continua criando outro pedido', async () => {
  const t = novoBanco(); const { produto } = await semear(t, { estoque: 10 })
  await enviar(t, produto); await enviar(t, produto, {}, CHAVE.replace(/1$/, '2'))
  await t.mutation(internal.loja.criarPedido, { ip: '1.1.1.1', pedido: pedidoPublico(produto) as never })
  expect(await retrato(t, produto)).toEqual({ pedidos: 3, estoque: 7 })
})
it('chave com outro telefone não devolve o pedido de ninguém', async () => {
  const t = novoBanco(); const { produto } = await semear(t, { estoque: 10 })
  const a = await enviar(t, produto)
  const b = await t.mutation(internal.loja.criarPedido, { ip: '2.2.2.2', chave_envio: CHAVE, pedido: pedidoPublico(produto, {}, { telefone: '21988887777' }) as never })
  expect(b.codigo).not.toBe(a.codigo)
})
it('chave fora do formato é recusada', async () => {
  const t = novoBanco(); const { produto } = await semear(t)
  await expect(enviar(t, produto, {}, 'x')).rejects.toThrow()
})
