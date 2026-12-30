// A5: quem lê a mensagem ou a tela final precisa ver o total com a entrega (ou que ela ainda falta).
import { renderToStaticMarkup } from 'react-dom/server'
import { contactMessage, orderMessage } from '../../src/lib/whatsapp'
import { TotalDoResumo } from '../../src/features/checkout/TotalDoResumo'
let f = 0
const ok = (n: string, c: boolean, x = '') => { if (!c) f++; console.log(c ? 'OK ' : 'FALHA', n, c ? '' : x) }
const nb = (s: string) => s.replace(/\u00a0/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const base: any = { codigo: 'A1', cliente_nome: 'Maria Silva', total: 100, subtotal: 100, entrega: 'motoboy', endereco: {}, order_items: [], forma_pagamento: 'pix', parcelas: 1, frete_cotacao: null }
const total = (o: any) => nb(contactMessage('{total}', { ...base, ...o }, 'Bia'))
const com = { frete_cotacao: { motoboy: { valor: 23.9 } } }
ok('motoboy com valor: total somado', total(com).startsWith('R$ 123,90') && /com a entrega/.test(total(com)) && !/estimad/i.test(total(com)), total(com))
ok('valor já combinado pela equipe vale mais que o estimado', total({ ...com, frete_combinado_valor: 30 }).startsWith('R$ 130,00'), total({ ...com, frete_combinado_valor: 30 }))
ok('entrega registrada como 0: não soma a estimativa', total({ ...com, frete_combinado_valor: 0 }) === 'R$ 100,00 (entrega sem custo)', total({ ...com, frete_combinado_valor: 0 }))
ok('entrega 0: a linha do frete também diz', nb(contactMessage('{frete}', { ...base, ...com, frete_combinado_valor: 0 }, 'Bia')) === 'sem custo')
ok('retirada: não cobra nem promete entrega', total({ ...com, frete_combinado_meio: 'Retirada' }) === 'R$ 100,00' && contactMessage('{frete}', { ...base, ...com, frete_combinado_meio: 'Retirada' }, 'Bia') === 'Retirada', total({ ...com, frete_combinado_meio: 'Retirada' }))
ok('retirada com o valor estimado que o painel preenche sozinho: não cobra entrega', total({ ...com, frete_combinado_valor: 23.9, frete_combinado_meio: 'Retirada' }) === 'R$ 100,00', total({ ...com, frete_combinado_valor: 23.9, frete_combinado_meio: 'Retirada' }))
ok('valor registrado inválido (NaN) não some com a estimativa', total({ ...com, frete_combinado_valor: NaN }).startsWith('R$ 123,90'))
ok('motoboy sem valor: avisa que falta a entrega', total({}) === 'R$ 100,00 + entrega a combinar', total({}))
ok('a combinar: avisa que falta a entrega', total({ entrega: 'a_combinar' }) === 'R$ 100,00 + entrega a combinar', total({ entrega: 'a_combinar' }))
ok('sedex: não muda', total({ entrega: 'sedex', total: 130, frete_sedex_valor: 30 }) === 'R$ 130,00', total({ entrega: 'sedex', total: 130, frete_sedex_valor: 30 }))
const m = nb(orderMessage({ codigo: 'A1', itens: [], total: 100, cliente: {}, forma: 'pix', parcelas: 1, vendedor: null, entrega: 'motoboy', km: 4, motoboyValor: 23.9 }))
ok('mensagem do novo pedido mostra o total com a entrega', m.includes('R$ 123,90') && !/estimad/i.test(m), m)
const tela = (o: any) => nb(renderToStaticMarkup(<TotalDoResumo o={{ total: 100, entrega: 'motoboy', motoboy: null, ...o }} />))
ok('tela final soma o motoboy', /Total com a entrega R\$ 123,90/.test(tela({ motoboy: 23.9 })), tela({ motoboy: 23.9 }))
ok('tela final sem valor de entrega', /Total \(sem frete\) R\$ 100,00/.test(tela({})), tela({}))
ok('tela final com Sedex', /Total R\$ 130,00/.test(tela({ entrega: 'sedex', total: 130 })), tela({ entrega: 'sedex', total: 130 }))
console.log(f ? 'FALHAS ' + f : 'TUDO OK'); process.exit(f ? 1 : 0)
