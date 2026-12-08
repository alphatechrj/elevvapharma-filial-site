import { mensagemPedido } from '../../src/features/arremates/comum'
let f = 0; const eq = (n: string, a: any, b: any) => { const ok = Object.is(a, b); if (!ok) f++; console.log(ok ? 'OK ' : 'FALHA', n, ok ? '' : JSON.stringify(a) + ' esperado ' + JSON.stringify(b)) }
const base: any = { numero: 12, cliente_nome: 'Joana Souza', total: 340, envio: null, status: 'reservado', itens: [{ qtd: 2, produto_nome: 'Produto A', valor: 300 }, { qtd: 1, produto_nome: 'Produto B', valor: 40 }] }
const cfg = { pix_chave: 'chave@pix.com', pix_recebedor: 'Loja' }
const r = mensagemPedido(base, 'Ação de sexta', cfg)
eq('reservado: primeiro nome', r.startsWith('Olá, Joana!'), true)
eq('reservado: número e dinâmica', r.includes('*#12*') && r.includes('*Ação de sexta*'), true)
eq('reservado: itens e total', r.includes('• 2x Produto A — R$ 300,00') && r.includes('*Total: R$ 340,00*'), true)
eq('reservado: chave Pix e nome', r.includes('Chave: chave@pix.com') && r.includes('Nome: Loja'), true)
eq('reservado: pede o comprovante', /envie o comprovante por aqui/.test(r), true)
eq('reservado sem Pix cadastrado: avisa que manda os dados', /Em seguida envio os dados para o pagamento/.test(mensagemPedido(base, 'X', null)), true)
eq('sem envio: não fala de entrega', /motoboy|Sedex/.test(r), false)
eq('motoboy: não fala de entrega', /motoboy|entrega|horário/i.test(mensagemPedido({ ...base, envio: 'motoboy' }, 'X', cfg)), false)
eq('sedex: não fala de envio', /sedex|rastreio/i.test(mensagemPedido({ ...base, envio: 'sedex' }, 'X', cfg)), false)
const pago = mensagemPedido({ ...base, status: 'pago' }, 'X', cfg)
eq('pago: confirma o pagamento', /Pagamento recebido ✅/.test(pago), true)
eq('pago: não pede Pix nem comprovante', /Chave:|comprovante/.test(pago), false)
const ent = mensagemPedido({ ...base, status: 'entregue' }, 'X', cfg)
eq('entregue: avisa', /foi entregue ✅/.test(ent), true)
eq('entregue: pede o feedback no grupo', /poste o seu feedback no grupo/.test(ent), true)
eq('sem espaço especial do Intl (cola certo no WhatsApp)', / /.test(r), false)
for (const [n, m] of [['reservado', r], ['pago', pago], ['entregue', ent]]) {
  eq(n + ': sem coração', /💜/.test(m), false)
  eq(n + ': sem agradecimento', /obrigad/i.test(m), false)
  eq(n + ': sem "qualquer dúvida" nem 😊', /qualquer dúvida|😊/i.test(m), false)
}
console.log(f ? 'FALHAS ' + f : 'TUDO OK'); process.exit(f ? 1 : 0)
