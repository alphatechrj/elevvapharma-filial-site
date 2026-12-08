import { contactMessage, DEFAULT_CONTACT_TEMPLATE, modeloContato } from '../../src/lib/whatsapp'
let f = 0; const eq = (n: string, a: any, b: any) => { const ok = Object.is(a, b); if (!ok) f++; console.log(ok ? 'OK ' : 'FALHA', n, ok ? '' : JSON.stringify(a) + ' esperado ' + JSON.stringify(b)) }
const antigo = (loja: string) => `Olá, {primeiro_nome}! Aqui é {atendente}, da ${loja}\n\nRecebi o seu pedido *#{pedido}*:\n\n{itens}\n\nProdutos: {produtos}\nFrete: {frete}\n*Total: {total}*\nPagamento: {pagamento}\n\n📍 Entrega em:\n{endereco}\n\nEstá tudo certo com os dados? Se estiver, me responde "ok" que seguimos com o pagamento 😊`
eq('vazio usa o padrão', modeloContato(''), DEFAULT_CONTACT_TEMPLATE)
eq('undefined usa o padrão', modeloContato(undefined), DEFAULT_CONTACT_TEMPLATE)
eq('padrão antigo salvo (Elevva Pharma) vira o novo', modeloContato(antigo('Elevva Pharma 💜')), DEFAULT_CONTACT_TEMPLATE)
eq('padrão antigo salvo (Rio) vira o novo', modeloContato(antigo('Elevva Pharma Rio 💜')), DEFAULT_CONTACT_TEMPLATE)
eq('texto editado pela equipe é mantido', modeloContato('Oi {nome}!'), 'Oi {nome}!')
const pedido: any = {
  codigo: 'A1B2C3', cliente_nome: 'Maria da Silva', total: 150, entrega: 'motoboy', forma_pagamento: 'pix', parcelas: 1,
  order_items: [{ qtd: 2, nome: 'Colágeno', preco_unit: 75, nome_produto: 'Colágeno' }],
  endereco: { logradouro: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Rio de Janeiro', uf: 'RJ', cep: '20040020' },
}
const m = contactMessage(undefined, pedido, 'Ana')
eq('começa pelo primeiro nome e atendente', m.startsWith('Olá, Maria! Tudo bem? 😊\nAqui é Ana, da *Elevva Pharma Rio*'), true)
eq('traz o número do pedido', m.includes('*#A1B2C3*'), true)
eq('pede o comprovante', /mandar o \*comprovante\* aqui mesmo, nesta conversa/.test(m), true)
eq('pede para conferir os dados', /Está tudo certinho\? Me responde \*OK\*/.test(m), true)
eq('nenhuma variável sobrando', /\{[a-z_]+\}/.test(m), false)
eq('mensagem antiga salva também sai nova', contactMessage(antigo('Elevva Pharma 💜'), pedido, 'Ana'), m)
console.log(f ? 'FALHAS ' + f : 'TUDO OK'); process.exit(f ? 1 : 0)
