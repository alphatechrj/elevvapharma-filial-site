import { mensagemPedido } from '../../src/features/arremates/comum'
let f = 0; const eq = (n: string, a: any, b: any) => { const ok = Object.is(a, b); if (!ok) f++; console.log(ok ? 'OK ' : 'FALHA', n, ok ? '' : JSON.stringify(a) + ' esperado ' + JSON.stringify(b)) }
const base: any = { numero: 12, cliente_nome: 'Joana Souza', total: 340, envio: null, status: 'reservado', itens: [{ qtd: 2, produto_nome: 'Produto A', valor: 300 }, { qtd: 1, produto_nome: 'Produto B', valor: 40 }] }
const cfg = { pix_chave: 'chave@pix.com', pix_recebedor: 'Loja' }
const r = mensagemPedido(base, 'Ação de sexta', cfg)
eq('reservado: primeiro nome', r.startsWith('Olá, Joana!'), true)
eq('reservado: número e dinâmica', r.includes('*#12*') && r.includes('*Ação de sexta*'), true)
eq('reservado: itens e total', r.includes('• 2x Produto A — R$ 300,00') && r.includes('*Total: R$ 340,00*'), true)
eq('reservado: chave Pix e nome', r.includes('Chave: chave@pix.com') && r.includes('Nome: Loja'), true)
eq('reservado: pede o comprovante', /envie o comprovante aqui nesta conversa/.test(r), true)
eq('reservado sem Pix cadastrado: avisa que manda os dados', /Já te envio aqui os dados para o pagamento/.test(mensagemPedido(base, 'X', null)), true)
eq('sem envio: não fala de entrega', /motoboy|Sedex/.test(r), false)
eq('motoboy: combinar horário', /combinar aqui o melhor dia e horário/.test(mensagemPedido({ ...base, envio: 'motoboy' }, 'X', cfg)), true)
eq('sedex: código de rastreio', /código de rastreio/.test(mensagemPedido({ ...base, envio: 'sedex' }, 'X', cfg)), true)
const pago = mensagemPedido({ ...base, status: 'pago' }, 'X', cfg)
eq('pago: confirma o pagamento', /Recebemos o seu pagamento ✅/.test(pago), true)
eq('pago: não pede Pix nem comprovante', /Chave:|comprovante/.test(pago), false)
const ent = mensagemPedido({ ...base, status: 'entregue' }, 'X', cfg)
eq('entregue: agradece', /foi entregue ✅/.test(ent) && /obrigado/i.test(ent), true)
eq('sem espaço especial do Intl (cola certo no WhatsApp)', / /.test(r), false)
console.log(f ? 'FALHAS ' + f : 'TUDO OK'); process.exit(f ? 1 : 0)
