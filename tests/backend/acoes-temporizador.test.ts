/** Ações no grupo: temporizador da dinâmica (encerra sozinha ao fim do tempo). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../convex/_generated/api'
import { equipe, novoBanco, semear } from './base'

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-04T22:00:00Z')) })
afterEach(() => { vi.useRealTimers() })

const MIN = 60_000
const em = (min: number) => new Date(Date.now() + min * MIN).toISOString()

async function cenario() {
  const t = novoBanco()
  await semear(t)
  const adm = (await equipe(t, 'admin')).como
  const vend = (await equipe(t, 'vendedor')).como
  const a = await adm.mutation(api.arremates.salvarProduto, { nome: 'Produto A', unidades_por_caixa: 4, preco_venda: 80, estoque_minimo: 0, ativo: true })
  await adm.mutation(api.arremates.registrarEntrada, { data: '2026-12-01', produto_id: a, caixas: 3, unidades_avulsas: 0, custo_caixa: 200 })
  const c = await vend.mutation(api.arremates.cadastrarCliente, { nome: 'Cliente 1', telefone: '21999990001' })
  const pedir = (din: string) => vend.mutation(api.arremates.criarPedido, { dinamica_id: din, customer_id: c.id, itens: [{ produto_id: a, qtd: 1 }] })
  const ver = async (din: string) => (await vend.query(api.arremates.detalhe, { id: din })).dinamica
  return { t, adm, vend, pedir, ver }
}

describe('temporizador da dinâmica', () => {
  it('aceita pedidos até o fim do tempo e depois encerra sozinha', async () => {
    const { t, adm, pedir, ver } = await cenario()
    const fim = em(10)
    const d = await adm.mutation(api.arremates.salvarDinamica, { nome: 'Relâmpago', data: '2026-12-04', termina_em: fim })
    expect(await ver(d)).toMatchObject({ status: 'aberta', termina_em: fim })
    await pedir(d)
    vi.advanceTimersByTime(10 * MIN)
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect((await ver(d)).status).toBe('encerrada')
    await expect(pedir(d)).rejects.toThrow('encerrada')
  })

  it('mesmo antes do encerramento agendado rodar, o servidor recusa pedido depois da hora', async () => {
    const { adm, pedir } = await cenario()
    const d = await adm.mutation(api.arremates.salvarDinamica, { nome: 'Relâmpago', data: '2026-12-04', termina_em: em(5) })
    vi.setSystemTime(Date.now() + 6 * MIN)   // relógio passou, agendador ainda não rodou
    await expect(pedir(d)).rejects.toThrow('O tempo desta dinâmica acabou')
  })

  it('horário que já passou é recusado', async () => {
    const { adm } = await cenario()
    await expect(adm.mutation(api.arremates.salvarDinamica, { nome: 'Ação X', data: '2026-12-04', termina_em: em(-1) })).rejects.toThrow('já passou')
  })

  it('tirar o temporizador cancela o encerramento', async () => {
    const { t, adm, ver } = await cenario()
    const d = await adm.mutation(api.arremates.salvarDinamica, { nome: 'Ação X', data: '2026-12-04', termina_em: em(10) })
    await adm.mutation(api.arremates.salvarDinamica, { id: d, nome: 'Ação X', data: '2026-12-04', termina_em: null })
    vi.advanceTimersByTime(30 * MIN)
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await ver(d)).toMatchObject({ status: 'aberta', termina_em: null })
  })

  it('trocar o horário vale o novo: o agendamento antigo não encerra antes', async () => {
    const { t, adm, ver } = await cenario()
    const d = await adm.mutation(api.arremates.salvarDinamica, { nome: 'Ação X', data: '2026-12-04', termina_em: em(10) })
    const novo = em(60)
    await adm.mutation(api.arremates.salvarDinamica, { id: d, nome: 'Ação X', data: '2026-12-04', termina_em: novo })
    vi.advanceTimersByTime(11 * MIN)
    await t.finishInProgressScheduledFunctions()
    expect(await ver(d)).toMatchObject({ status: 'aberta', termina_em: novo })
    vi.advanceTimersByTime(50 * MIN)
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect((await ver(d)).status).toBe('encerrada')
  })

  it('editar sem mexer no temporizador mantém o horário; reabrir depois do fim volta sem temporizador', async () => {
    const { t, adm, pedir, ver } = await cenario()
    const fim = em(10)
    const d = await adm.mutation(api.arremates.salvarDinamica, { nome: 'Ação X', data: '2026-12-04', termina_em: fim })
    await adm.mutation(api.arremates.salvarDinamica, { id: d, nome: 'Novo nome', data: '2026-12-04' })
    expect(await ver(d)).toMatchObject({ nome: 'Novo nome', termina_em: fim })
    vi.advanceTimersByTime(10 * MIN)
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    await adm.mutation(api.arremates.salvarDinamica, { id: d, nome: 'Novo nome', data: '2026-12-04', status: 'aberta' })
    expect(await ver(d)).toMatchObject({ status: 'aberta', termina_em: null })
    await pedir(d)
  })

  it('só o ADM configura o temporizador', async () => {
    const { vend } = await cenario()
    await expect(vend.mutation(api.arremates.salvarDinamica, { nome: 'Ação X', data: '2026-12-04', termina_em: em(10) })).rejects.toThrow()
  })
})
