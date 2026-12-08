/** Ações no grupo: controle de estoque das dinâmicas (docs/especificacao-acoes-dinamicas.md, seção 11). */
import { describe, expect, it } from 'vitest'
import { api } from '../../convex/_generated/api'
import { equipe, novoBanco, semear } from './base'

type Como = Awaited<ReturnType<typeof equipe>>['como']

async function cenario() {
  const t = novoBanco()
  await semear(t)
  const adm = (await equipe(t, 'admin')).como
  const vend = (await equipe(t, 'vendedor')).como
  return { t, adm, vend }
}
const produtoA = (adm: Como, extra: Record<string, unknown> = {}) =>
  adm.mutation(api.arremates.salvarProduto, { nome: 'Produto A', unidades_por_caixa: 4, preco_venda: 80, estoque_minimo: 2, ativo: true, ...extra })
const dinamica = (adm: Como, nome = 'Dinâmica 1', data = '2026-12-03') => adm.mutation(api.arremates.salvarDinamica, { nome, data })
const cliente = (c: Como, n: number) => c.mutation(api.arremates.cadastrarCliente, { nome: `Cliente ${n}`, telefone: `2199999000${n}` })
const pedido = (c: Como, din: string, cli: string, itens: { produto_id: string; qtd: number }[]) =>
  c.mutation(api.arremates.criarPedido, { dinamica_id: din, customer_id: cli, itens })
async function estoqueDe(c: Como, id: string) { return (await c.query(api.arremates.produtos, {})).find((p) => p.id === id)!.estoque }

/** Monta o teste de aceitação até antes da tentativa de vender 8. */
async function aceitacao() {
  const base = await cenario()
  const { adm, vend } = base
  const a = await produtoA(adm)
  await adm.mutation(api.arremates.registrarEntrada, { data: '2026-12-01', produto_id: a, caixas: 3, unidades_avulsas: 0, custo_caixa: 200 })
  const d1 = await dinamica(adm)
  const [c1, c2, c3] = [await cliente(vend, 1), await cliente(vend, 2), await cliente(vend, 3)]
  const p1 = await pedido(vend, d1, c1.id, [{ produto_id: a, qtd: 2 }])
  const p2 = await pedido(vend, d1, c2.id, [{ produto_id: a, qtd: 3 }])
  const p3 = await pedido(vend, d1, c3.id, [{ produto_id: a, qtd: 1 }])
  await vend.mutation(api.arremates.definirStatus, { id: p3.id, status: 'cancelado' })
  return { ...base, a, d1, c1, c2, c3, p1, p2, p3 }
}

describe('ações no grupo: teste de aceitação', () => {
  it('caixa de R$ 200 com 4 unidades: custo R$ 50 por unidade; 3 caixas = estoque 12', async () => {
    const { adm } = await cenario()
    const a = await produtoA(adm)
    await adm.mutation(api.arremates.registrarEntrada, { data: '2026-12-01', produto_id: a, caixas: 3, unidades_avulsas: 0, custo_caixa: 200 })
    const p = (await adm.query(api.arremates.produtos, {})).find((x) => x.id === a)!
    expect(p).toMatchObject({ estoque: 12, custo_medio: 50, lucro_unidade: 30 })
  })

  it('2 + 3 vendidas e 1 cancelada: estoque 7, faturamento R$ 400, custo R$ 250, lucro R$ 150', async () => {
    const { adm, a, d1 } = await aceitacao()
    expect(await estoqueDe(adm, a)).toBe(7)
    const f = await adm.query(api.arremates.financeiro, {})
    const linha = f.por_dinamica.find((x) => x.dinamica_id === d1)!
    expect(linha).toMatchObject({ pedidos: 2, unidades: 5, faturamento: 400, custo: 250, lucro: 150 })
    expect(f.geral).toMatchObject({ faturamento: 400, custo: 250, lucro: 150 })
  })

  it('tentar vender 8 unidades é bloqueado e diz quanto há; nada é gravado', async () => {
    const { adm, vend, a, d1, c1 } = await aceitacao()
    await expect(pedido(vend, d1, c1.id, [{ produto_id: a, qtd: 8 }])).rejects.toThrow('Só há 7 unidades de Produto A')
    expect(await estoqueDe(adm, a)).toBe(7)
    expect((await vend.query(api.arremates.detalhe, { id: d1 })).pedidos).toHaveLength(2)   // o cancelado foi apagado
    // 7 ainda passa
    await pedido(vend, d1, c1.id, [{ produto_id: a, qtd: 7 }])
    expect(await estoqueDe(adm, a)).toBe(0)
  })
})

describe('ações no grupo: regras', () => {
  it('mudar o preço não altera pedidos antigos', async () => {
    const { adm, a, d1 } = await aceitacao()
    await produtoA(adm, { id: a, preco_venda: 85 })
    const f = await adm.query(api.arremates.financeiro, {})
    expect(f.por_dinamica.find((x) => x.dinamica_id === d1)!.faturamento).toBe(400)
    const ped = (await adm.query(api.arremates.detalhe, { id: d1 })).pedidos[0]
    expect(ped.itens[0]).toMatchObject({ preco_unit: 80, valor: 160 })
  })

  it('compra com outro custo gera custo médio ponderado, gravado na venda', async () => {
    const { adm, vend } = await cenario()
    const s = await adm.mutation(api.arremates.salvarProduto, { nome: 'Sérum', unidades_por_caixa: 4, preco_venda: 149.9, estoque_minimo: 0, ativo: true })
    await adm.mutation(api.arremates.registrarEntrada, { data: '2026-12-01', produto_id: s, caixas: 1, unidades_avulsas: 0, custo_caixa: 240 })
    await adm.mutation(api.arremates.registrarEntrada, { data: '2026-12-02', produto_id: s, caixas: 1, unidades_avulsas: 0, custo_caixa: 260 })
    expect((await adm.query(api.arremates.produtos, {})).find((x) => x.id === s)).toMatchObject({ estoque: 8, custo_medio: 62.5 })
    const d = await dinamica(adm)
    const c = await cliente(vend, 1)
    await pedido(vend, d, c.id, [{ produto_id: s, qtd: 2 }])
    const ped = (await adm.query(api.arremates.detalhe, { id: d })).pedidos[0] as { itens: { custo_unit: number; custo: number }[]; custo_total: number }
    expect(ped.itens[0]).toMatchObject({ custo_unit: 62.5, custo: 125 })
    expect(ped.custo_total).toBe(125)
  })

  it('unidades avulsas entram no estoque com o custo da caixa de origem', async () => {
    const { adm } = await cenario()
    const w = await adm.mutation(api.arremates.salvarProduto, { nome: 'Whey', unidades_por_caixa: 4, preco_venda: 249.9, estoque_minimo: 0, ativo: true })
    await adm.mutation(api.arremates.registrarEntrada, { data: '2026-12-01', produto_id: w, caixas: 1, unidades_avulsas: 2, custo_caixa: 560 })
    expect((await adm.query(api.arremates.produtos, {})).find((x) => x.id === w)).toMatchObject({ estoque: 6, custo_medio: 140 })
  })

  it('cancelar apaga o pedido por completo, devolve o estoque e não repete o número', async () => {
    const { t, adm, vend, a, d1, c1, p2 } = await aceitacao()
    await vend.mutation(api.arremates.definirStatus, { id: p2.id, status: 'pago' })
    expect(await vend.mutation(api.arremates.definirStatus, { id: p2.id, status: 'cancelado' })).toBeNull()
    expect(await estoqueDe(adm, a)).toBe(10)
    const det = await vend.query(api.arremates.detalhe, { id: d1 })
    expect(det.pedidos.map((p) => p.numero)).toEqual([1])
    await t.run(async (ctx) => {
      expect(await ctx.db.query('arremate_pedidos').collect()).toHaveLength(1)
      expect(await ctx.db.query('arremate_pedido_itens').collect()).toHaveLength(1)
    })
    const f = (await adm.query(api.arremates.financeiro, {})).por_dinamica.find((x) => x.dinamica_id === d1)!
    expect(f).toMatchObject({ pedidos: 1, faturamento: 160, recebido: 0 })
    // os pedidos 2 e 3 foram apagados: o próximo é o 4
    expect(await pedido(vend, d1, c1.id, [{ produto_id: a, qtd: 8 }])).toMatchObject({ numero: 4 })
    expect(await estoqueDe(adm, a)).toBe(2)
    await expect(vend.mutation(api.arremates.definirStatus, { id: p2.id, status: 'reservado' })).rejects.toThrow()
  })

  it('Reservado → Pago → Entregue e volta; recebido e falta receber batem', async () => {
    const { adm, vend, d1, p1, p2 } = await aceitacao()
    const pago = await vend.mutation(api.arremates.definirStatus, { id: p1.id, status: 'pago' })
    expect(pago.pago_em).toBeTruthy()
    await vend.mutation(api.arremates.definirStatus, { id: p1.id, status: 'entregue' })
    let f = (await adm.query(api.arremates.financeiro, {})).por_dinamica.find((x) => x.dinamica_id === d1)!
    expect(f).toMatchObject({ recebido: 160, falta_receber: 240 })
    const volta = await vend.mutation(api.arremates.definirStatus, { id: p1.id, status: 'reservado' })
    expect(volta).toMatchObject({ pago_em: null, entregue_em: null })
    await vend.mutation(api.arremates.definirStatus, { id: p2.id, status: 'entregue' })   // pular etapa também conta como pago
    f = (await adm.query(api.arremates.financeiro, {})).por_dinamica.find((x) => x.dinamica_id === d1)!
    expect(f).toMatchObject({ recebido: 240, falta_receber: 160 })
  })

  it('vários produtos no pedido e o mesmo cliente com mais de um pedido', async () => {
    const { adm, vend } = await cenario()
    const a = await produtoA(adm)
    const b = await adm.mutation(api.arremates.salvarProduto, { nome: 'Produto B', unidades_por_caixa: 4, preco_venda: 50, estoque_minimo: 0, ativo: true })
    for (const id of [a, b]) await adm.mutation(api.arremates.registrarEntrada, { data: '2026-12-01', produto_id: id, caixas: 1, unidades_avulsas: 0, custo_caixa: 100 })
    const d = await dinamica(adm)
    const c = await cliente(vend, 1)
    const p1 = await pedido(vend, d, c.id, [{ produto_id: a, qtd: 1 }, { produto_id: b, qtd: 2 }, { produto_id: a, qtd: 1 }])
    expect(p1).toMatchObject({ numero: 1, total: 260, unidades: 4 })
    expect(p1.itens).toHaveLength(2)   // linhas repetidas do mesmo produto viram uma
    const p2 = await pedido(vend, d, c.id, [{ produto_id: b, qtd: 1 }])
    expect(p2.numero).toBe(2)
    expect(await estoqueDe(adm, a)).toBe(2)
    expect(await estoqueDe(adm, b)).toBe(1)
  })

  it('editar os produtos só enquanto Reservado, conferindo o estoque', async () => {
    const { adm, vend, a, p1 } = await aceitacao()
    await expect(vend.mutation(api.arremates.editarPedido, { id: p1.id, itens: [{ produto_id: a, qtd: 10 }] })).rejects.toThrow('Só há 9 unidades')
    const e = await vend.mutation(api.arremates.editarPedido, { id: p1.id, itens: [{ produto_id: a, qtd: 4 }], envio: 'sedex' })
    expect(e).toMatchObject({ total: 320, envio: 'sedex' })
    expect(await estoqueDe(adm, a)).toBe(5)
    await vend.mutation(api.arremates.definirStatus, { id: p1.id, status: 'pago' })
    await expect(vend.mutation(api.arremates.editarPedido, { id: p1.id, itens: [{ produto_id: a, qtd: 1 }] })).rejects.toThrow(/Reservado/)
    await vend.mutation(api.arremates.editarPedido, { id: p1.id, envio: 'motoboy', obs: 'portaria' })   // envio e obs continuam livres
  })

  it('dinâmica encerrada não aceita pedidos novos, mas o status ainda muda', async () => {
    const { adm, vend, a, d1, c1, p1 } = await aceitacao()
    await adm.mutation(api.arremates.salvarDinamica, { id: d1, nome: 'Dinâmica 1', data: '2026-12-03', status: 'encerrada' })
    await expect(pedido(vend, d1, c1.id, [{ produto_id: a, qtd: 1 }])).rejects.toThrow(/encerrada/)
    await vend.mutation(api.arremates.definirStatus, { id: p1.id, status: 'pago' })
  })

  it('produto inativo não pode ser vendido', async () => {
    const { adm, vend, a, d1, c1 } = await aceitacao()
    await produtoA(adm, { id: a, ativo: false })
    await expect(pedido(vend, d1, c1.id, [{ produto_id: a, qtd: 1 }])).rejects.toThrow(/inativo/)
  })

  it('excluir entrada só se as unidades ainda estão no estoque', async () => {
    const { adm, a } = await aceitacao()
    const [e] = await adm.query(api.arremates.entradas, {})
    await expect(adm.mutation(api.arremates.excluirEntrada, { id: e.id })).rejects.toThrow(/já foi vendida/)
  })
})

describe('ações no grupo: clientes do site', () => {
  it('cadastro rápido usa o cadastro do site e não duplica telefone', async () => {
    const { t, vend } = await cenario()
    const c = await vend.mutation(api.arremates.cadastrarCliente, { nome: 'Maria Silva', telefone: '(21) 98888-7777' })
    expect(c).toMatchObject({ telefone: '21988887777', existente: false })
    const de_novo = await vend.mutation(api.arremates.cadastrarCliente, { nome: 'Outro nome', telefone: '5521988887777' })
    expect(de_novo).toMatchObject({ id: c.id, nome: 'Maria Silva', existente: true })
    const n = await t.run(async (ctx) => (await ctx.db.query('customers').collect()).length)
    expect(n).toBe(1)
    await expect(vend.mutation(api.arremates.cadastrarCliente, { nome: 'X Y', telefone: '1234' })).rejects.toThrow(/Telefone inválido/)
  })
  it('busca por nome (sem acento) e por telefone', async () => {
    const { vend } = await cenario()
    await vend.mutation(api.arremates.cadastrarCliente, { nome: 'João Souza', telefone: '11977776666' })
    expect(await vend.query(api.arremates.buscarClientes, { termo: 'joao' })).toHaveLength(1)
    expect(await vend.query(api.arremates.buscarClientes, { termo: '1197777' })).toHaveLength(1)
    expect(await vend.query(api.arremates.buscarClientes, { termo: 'maria' })).toHaveLength(0)
  })
})

describe('ações no grupo: permissões', () => {
  it('vendedor lança e confere, mas não vê custo nem lucro', async () => {
    const { vend, d1, a } = await aceitacao()
    const prods = await vend.query(api.arremates.produtos, {})
    expect(prods.find((p) => p.id === a)).not.toHaveProperty('custo_medio')
    const det = await vend.query(api.arremates.detalhe, { id: d1 })
    expect(det.pedidos[0]).not.toHaveProperty('custo_total')
    expect(det.pedidos[0].itens[0]).not.toHaveProperty('custo_unit')
    expect(JSON.stringify(det)).not.toMatch(/"custo(_|")/)
  })
  it('vendedor não acessa produtos, entradas, financeiro, dinâmicas nem Pix', async () => {
    const { vend, a } = await aceitacao()
    await expect(vend.query(api.arremates.financeiro, {})).rejects.toThrow(/Sem permissão/)
    await expect(vend.query(api.arremates.entradas, {})).rejects.toThrow(/Sem permissão/)
    await expect(vend.query(api.arremates.resumo, { de: '2026-12-01', ate: '2026-12-31' })).rejects.toThrow(/Sem permissão/)
    await expect(produtoA(vend, { id: a, preco_venda: 1 })).rejects.toThrow(/Sem permissão/)
    await expect(vend.mutation(api.arremates.registrarEntrada, { data: '2026-12-01', produto_id: a, caixas: 1, unidades_avulsas: 0, custo_caixa: 1 })).rejects.toThrow(/Sem permissão/)
    await expect(dinamica(vend)).rejects.toThrow(/Sem permissão/)
    await expect(vend.mutation(api.arremates.salvarConfig, { pix_chave: 'x', pix_recebedor: '' })).rejects.toThrow(/Sem permissão/)
    expect(await vend.query(api.arremates.config, {})).toEqual({ pix_chave: '', pix_recebedor: '' })
  })
  it('visitante não acessa nada', async () => {
    const { t } = await aceitacao()
    await expect(t.query(api.arremates.dinamicas, {})).rejects.toThrow(/Sem permissão/)
    await expect(t.query(api.arremates.produtos, {})).rejects.toThrow(/Sem permissão/)
  })
})

describe('ações no grupo: dashboard, metas e relatórios', () => {
  it('pedidos não cancelados entram no resumo do dashboard e nos relatórios, com o custo gravado', async () => {
    const { adm } = await aceitacao()
    const r = await adm.query(api.arremates.resumo, { de: '2026-12-01', ate: '2026-12-31' })
    expect(r).toMatchObject({ total: 400, itens: 5, clientes: 2, dinamicas: 1 })
    const rel = await adm.query(api.relatorios.resumo, { de: '2026-12-01', ate: '2026-12-31', vendedor: null }) as Record<string, number>
    expect(rel.faturamento).toBe(400)
    expect(rel.custo).toBe(250)
  })
  it('o caixa do dia mostra o que foi pago (pela data do pagamento)', async () => {
    const { adm, vend, p1 } = await aceitacao()
    await vend.mutation(api.arremates.definirStatus, { id: p1.id, status: 'pago' })
    const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
    const caixa = await adm.query(api.relatorios.caixa, { dia: hoje }) as { vendedor: string; valor_recebido: number }[]
    expect(caixa.find((x) => x.vendedor === 'Ações no grupo')?.valor_recebido).toBe(160)
  })
})


describe('ações no grupo: resumo para exportar', () => {
  it('por produto, filtro por dinâmica e lista de pedidos (sem cancelados)', async () => {
    const { adm, vend, a, d1, c1 } = await aceitacao()
    const b = await adm.mutation(api.arremates.salvarProduto, { nome: 'Produto B', unidades_por_caixa: 2, preco_venda: 100, estoque_minimo: 0, ativo: true })
    await adm.mutation(api.arremates.registrarEntrada, { data: '2026-12-01', produto_id: b, caixas: 2, unidades_avulsas: 0, custo_caixa: 120 })
    const d2 = await dinamica(adm, 'Dinâmica 2', '2026-12-05')
    await pedido(vend, d2, c1.id, [{ produto_id: a, qtd: 1 }, { produto_id: b, qtd: 2 }])

    const tudo = await adm.query(api.arremates.financeiro, { com_pedidos: true })
    expect(tudo.geral).toMatchObject({ pedidos: 3, faturamento: 680, custo: 420, lucro: 260 })
    expect(tudo.por_produto).toEqual([
      expect.objectContaining({ nome: 'Produto A', unidades: 6, faturamento: 480, custo: 300, lucro: 180 }),
      expect.objectContaining({ nome: 'Produto B', unidades: 2, faturamento: 200, custo: 120, lucro: 80, margem: 40 }),
    ])
    expect(tudo.pedidos!.map((p) => [p.dinamica, p.numero])).toEqual([['Dinâmica 2', 1], ['Dinâmica 1', 1], ['Dinâmica 1', 2]])
    expect(tudo.pedidos![0]).toMatchObject({ itens: '1x Produto A, 2x Produto B', total: 280, custo: 170, lucro: 110 })

    const so1 = await adm.query(api.arremates.financeiro, { dinamica_id: d1 })
    expect(so1.geral).toMatchObject({ pedidos: 2, faturamento: 400, lucro: 150 })
    expect(so1.por_dinamica).toHaveLength(1)
    expect(so1.pedidos).toBeNull()
    await expect(vend.query(api.arremates.financeiro, { com_pedidos: true })).rejects.toThrow()
  })
})
