import { makeArrematesDemo } from '../../src/lib/api/arremates'
let f = 0; const eq = (n: string, a: any, b: any) => { const ok = Object.is(a, b); if (!ok) f++; console.log(ok ? 'OK ' : 'FALHA', n, ok ? '' : JSON.stringify(a) + ' esperado ' + JSON.stringify(b)) }

;(async () => {
  const api = makeArrematesDemo(() => true)
  const pid = await api.saveProduto({ nome: 'Produto QA', unidades_por_caixa: 4, preco_venda: 80, estoque_minimo: 0, ativo: true })
  await api.registrarEntrada({ data: '2026-12-01', produto_id: pid, caixas: 3, unidades_avulsas: 0, custo_caixa: 200 })
  const din = await api.saveDinamica({ nome: 'Dinâmica QA', data: '2026-12-03' })
  const estoque = async () => (await api.listProdutos()).find((p) => p.id === pid)!.estoque
  const p1 = await api.criarPedido({ dinamica_id: din, customer_id: 'c1', itens: [{ produto_id: pid, qtd: 2 }] })
  const p2 = await api.criarPedido({ dinamica_id: din, customer_id: 'c2', itens: [{ produto_id: pid, qtd: 3 }] })
  await api.definirStatus(p2.id, 'pago')
  eq('estoque depois de 2 pedidos', await estoque(), 7)
  eq('cancelar devolve null', await api.definirStatus(p2.id, 'cancelado'), null)
  eq('estoque volta', await estoque(), 10)
  const det = await api.getDinamica(din)
  eq('pedido cancelado some da conferência', det.pedidos.map((p) => p.numero).join(','), '1')
  eq('some do financeiro', (await api.financeiro()).geral.faturamento, 160)
  const p3 = await api.criarPedido({ dinamica_id: din, customer_id: 'c2', itens: [{ produto_id: pid, qtd: 1 }] })
  eq('número não se repete', p3.numero, 3)
  eq('pedido apagado não volta', await api.definirStatus(p2.id, 'reservado').then(() => 'voltou', () => 'recusado'), 'recusado')
  void p1
  console.log(f ? 'FALHAS ' + f : 'TUDO OK'); process.exit(f ? 1 : 0)
})()
