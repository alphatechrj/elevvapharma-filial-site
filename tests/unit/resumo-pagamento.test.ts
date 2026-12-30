// Total do resumo da finalização: tem de ser o mesmo valor mostrado na forma de pagamento escolhida.
import { resumoPagamento } from '../../src/lib/resumoPagamento'
import { simular } from '../../convex/lib/parcelamento'
let f = 0
const ok = (n: string, c: boolean, x: unknown = '') => { if (!c) f++; console.log(c ? 'OK ' : 'FALHA', n, c ? '' : JSON.stringify(x)) }
const nb = (s: string | null) => (s ?? '').replace(/[\u00a0\u202f]/g, ' ')
const taxas = [5.99, 11.39, 12.49, 13.09, 13.79, 14.49, 15.49, 16.09, 16.69, 17.39, 18.39, 18.79]
const regras = { semJurosAte: 0, parcelaMinimaCentavos: 2000, maxParcelas: 12 }
const sim = simular(24890, taxas, regras)

const pix = resumoPagamento({ sim, forma: 'pix', parcelas: 1, base: 248.9, entrega: 'estimada' })
ok('Pix: total com a entrega estimada', pix.valor === 248.9 && pix.rotulo === 'Total no Pix' && pix.detalhe === 'Já com a entrega estimada', pix)
const c9 = resumoPagamento({ sim, forma: 'credito', parcelas: 9, base: 248.9, entrega: 'estimada' })
ok('Cartão 9x: total igual ao da lista (R$ 298,80)', c9.valor === 298.8 && c9.rotulo === 'Total no cartão', c9)
ok('Cartão 9x: diz a parcela, a taxa e a entrega', nb(c9.detalhe) === '9x de R$ 33,20, já com a taxa do cartão e a entrega estimada', c9)
ok('São 12 opções', sim.opcoes.length === 12)
for (const o of sim.opcoes) {
  const r = resumoPagamento({ sim, forma: 'credito', parcelas: o.parcelas, base: 248.9, entrega: 'inclusa' })
  ok(`${o.parcelas}x: resumo = total da opção`, r.valor === o.totalCentavos / 100, r)
}
const semJuros = resumoPagamento({ sim: simular(24890, taxas, { ...regras, semJurosAte: 3 }), forma: 'credito', parcelas: 2, base: 248.9, entrega: 'inclusa' })
ok('Sem juros: não fala de taxa', nb(semJuros.detalhe) === '2x de R$ 124,45 sem juros, já com a entrega', semJuros)
ok('Entrega fora do total: não diz que está incluída', !/entrega/.test(resumoPagamento({ sim, forma: 'credito', parcelas: 2, base: 219.9, entrega: 'fora' }).detalhe!))
ok('Pix sem CEP: sem detalhe', resumoPagamento({ sim, forma: 'pix', parcelas: 1, base: 219.9, entrega: null }).detalhe === null)
ok('Calculando as parcelas: não mostra o valor sem taxa', resumoPagamento({ sim: null, forma: 'credito', parcelas: 9, base: 248.9, entrega: 'inclusa' }).valor === null)
const semTaxas = resumoPagamento({ sim: { pixCentavos: 24890, opcoes: [] }, forma: 'credito', parcelas: 3, base: 248.9, entrega: 'inclusa' })
ok('Crédito sem taxas cadastradas: avisa que faltam as taxas', semTaxas.valor === 248.9 && /sem as taxas do cartão/.test(semTaxas.detalhe!), semTaxas)
console.log(f ? `${f} falha(s)` : 'tudo certo'); process.exit(f ? 1 : 0)
