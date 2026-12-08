/** Novo ciclo: apaga o movimento das três frentes (catálogo, dinâmicas, rifa), zera os estoques e mantém cadastros. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../convex/_generated/api'
import { TABELAS_APAGADAS } from '../../convex/novoCiclo'
import { equipe, novoBanco, pedidoPublico, semear } from './base'

afterEach(() => { vi.useRealTimers() })

async function cenario() {
  vi.useFakeTimers()
  const t = novoBanco()
  const { produto } = await semear(t, { estoque: 10 })
  const adm = await equipe(t, 'admin')
  const vend = await equipe(t, 'vendedor')
  // catálogo: um pedido pago
  const ped: any = await adm.como.mutation(api.loja.criarPedidoEquipe, { pedido: { ...pedidoPublico(produto as string), canal: 'vendedor' } as any })
  await adm.como.mutation(api.pedidos.confirmarPagamento, { id: ped.id, valor: 200, forma: 'pix' })
  // dinâmica: produto do grupo com entrada e um pedido
  const gp = await adm.como.mutation(api.arremates.salvarProduto, { nome: 'Produto G', unidades_por_caixa: 4, preco_venda: 80, estoque_minimo: 0, ativo: true })
  await adm.como.mutation(api.arremates.registrarEntrada, { data: '2026-12-01', produto_id: gp, caixas: 2, unidades_avulsas: 0, custo_caixa: 200 })
  const din = await adm.como.mutation(api.arremates.salvarDinamica, { nome: 'Dinâmica', data: '2026-12-03' })
  const cli = await adm.como.mutation(api.arremates.cadastrarCliente, { nome: 'Cliente', telefone: '21999990001' })
  await adm.como.mutation(api.arremates.criarPedido, { dinamica_id: din, customer_id: cli.id, itens: [{ produto_id: gp, qtd: 2 }] })
  // rifa, lista misteriosa e lixo em quantidade (passa de um lote)
  await t.run(async (ctx) => {
    const iso = new Date().toISOString()
    await ctx.db.insert('rifinha_numeros', { numero: 5, nome: 'Ana', telefone: '21999990002', pago: true, created_at: iso, expira_em: null })
    await ctx.db.insert('sorteio_participantes', { nome: 'Bia', telefone: '21999990003', created_at: iso })
    for (let i = 0; i < 450; i++) await ctx.db.insert('rate_limits', { chave: 'k' + i, janela: 1, n: 1 })
  })
  return { t, adm, vend, produto: produto as any, gp }
}

describe('novo ciclo', () => {
  it('apaga pedidos, dinâmicas, rifa e entradas; zera os estoques; mantém clientes, produtos, equipe e auditoria', async () => {
    const { t, adm, produto, gp } = await cenario()
    const prev = await adm.como.query(api.novoCiclo.previa, {})
    expect(prev.tabelas).toMatchObject({ orders: 1, arremate_pedidos: 1, grupo_entradas: 1, rifinha_numeros: 1, rate_limits: 450 })
    expect(prev.produtos_com_estoque).toBeGreaterThan(0)

    await adm.como.mutation(api.novoCiclo.iniciar, { confirmacao: 'novo ciclo' })
    await t.finishAllScheduledFunctions(vi.runAllTimers)

    await t.run(async (ctx) => {
      for (const tab of TABELAS_APAGADAS) expect(await ctx.db.query(tab).collect(), tab).toHaveLength(0)
      expect((await ctx.db.query('products').collect()).every((p) => p.estoque === 0)).toBe(true)
      expect(await ctx.db.get(produto)).toMatchObject({ estoque: 0 })
      expect((await ctx.db.query('grupo_produtos').collect()).map((p) => [p.nome, p.estoque, p.unidades_entradas, p.custo_entrado]))
        .toContainEqual(['Produto G', 0, 0, 0])
      expect(await ctx.db.query('customers').collect()).not.toHaveLength(0)
      expect(await ctx.db.query('profiles').collect()).toHaveLength(2)
      const acoes = (await ctx.db.query('audit_log').collect()).map((a) => a.acao)
      expect(acoes).toEqual(expect.arrayContaining(['novo_ciclo_iniciado', 'novo_ciclo_concluido']))
    })
    expect((await adm.como.query(api.arremates.produtos, {})).find((p) => p.id === gp)).toMatchObject({ estoque: 0 })
    // depois do ciclo, a loja funciona do zero
    expect(await adm.como.query(api.arremates.dinamicas, {})).toHaveLength(0)
  })

  it('sem a frase certa ou sem ser ADM, nada é apagado', async () => {
    const { t, adm, vend } = await cenario()
    await expect(adm.como.mutation(api.novoCiclo.iniciar, { confirmacao: 'sim' })).rejects.toThrow('digite NOVO CICLO')
    await expect(vend.como.mutation(api.novoCiclo.iniciar, { confirmacao: 'NOVO CICLO' })).rejects.toThrow()
    await expect(vend.como.query(api.novoCiclo.previa, {})).rejects.toThrow()
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await t.run((ctx) => ctx.db.query('orders').collect())).toHaveLength(1)
  })
})
