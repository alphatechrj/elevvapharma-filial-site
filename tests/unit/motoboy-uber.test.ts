import { contactMessage, motoboyEstimado, orderMessage } from '../../src/lib/whatsapp'
let f = 0
const ok = (n: string, c: boolean) => { if (!c) f++; console.log(c ? 'OK ' : 'FALHA', n) }
ok('estimado lê a cotação', motoboyEstimado({ motoboy: { valor: 23.9 } }) === 23.9)
ok('sem valor = null', motoboyEstimado({ motoboy: { centro: {}, distancia_km: 3 } }) === null)
ok('sem cotação = null', motoboyEstimado(null) === null)
const base: any = { codigo: 'A1', total: 100, entrega: 'motoboy', frete_sedex_valor: null, cliente_nome: 'Ana Souza', order_items: [], forma_pagamento: 'pix', parcelas: 1, endereco: {} }
ok('contato com valor', contactMessage('{frete}', { ...base, frete_cotacao: { motoboy: { valor: 23.9 } } }, 'Bia').includes('23,90'))
ok('contato sem valor', contactMessage('{frete}', base, 'Bia') === 'Motoboy (valor a combinar)')
const m = (v: number | null) => orderMessage({ codigo: 'A1', itens: [], total: 100, cliente: {}, forma: 'pix', parcelas: 1, vendedor: null, entrega: 'motoboy', km: 4, motoboyValor: v })
ok('pedido com valor', m(23.9).includes('Motoboy — R$') && m(23.9).includes('23,90'))
ok('pedido sem valor', m(null).includes('Motoboy — a combinar'))
console.log(f ? 'FALHAS ' + f : 'TUDO OK'); process.exit(f ? 1 : 0)
