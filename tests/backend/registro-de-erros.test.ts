/** LGPD e mensagens: o registro de erros de frete não guarda o CEP inteiro, e o visitante não vê texto técnico. */
import { expect, it } from 'vitest'
import { internal } from '../../convex/_generated/api'
import { mensagem } from '../../convex/http'
import { novoBanco } from './base'

const ceps = (t: ReturnType<typeof novoBanco>) => t.run(async (ctx) => (await ctx.db.query('shipping_errors').collect()).map((e) => e.cep))
it('erro novo guarda só o começo do CEP', async () => {
  const t = novoBanco()
  await t.mutation(internal.frete.registrarErro, { etapa: 'cotacao', mensagem: 'x', cep: '26380000' })
  expect(await ceps(t)).toEqual(['26380-***'])
})
it('a limpeza diária esconde o CEP dos registros antigos', async () => {
  const t = novoBanco()
  await t.run((ctx) => ctx.db.insert('shipping_errors', { etapa: 'cotacao', mensagem: 'x', cep: '26380000', centro_id: null, provedor: null, detalhe: null, order_id: null, created_at: new Date().toISOString() }))
  await t.mutation(internal.rotinas.limpeza, {})
  expect(await ceps(t)).toEqual(['26380-***'])
})
it('texto técnico do Convex não chega ao visitante', () => {
  expect(mensagem(new Error('ArgumentValidationError: Object is missing the required field `pedido`. Validator: v.object({})'))).toBe('Pedido inválido. Recarregue a página e tente de novo.')
  expect(mensagem({ data: 'Estoque insuficiente' })).toBe('Estoque insuficiente')
})
