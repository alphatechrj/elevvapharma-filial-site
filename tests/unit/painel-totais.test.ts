import { totaisPeriodo } from '../../src/features/admin/totaisPeriodo'
import { saudacao } from '../../src/lib/saudacao'
let falhas = 0, n = 0
const ok = (nome: string, c: boolean, x?: unknown) => { n++; if (!c) { falhas++; console.log('FALHA', nome, JSON.stringify(x)) } }

// o relatório do servidor já traz as dinâmicas: R$ 1.000 no total, dos quais R$ 400 são delas
const sum: any = { pedidos: 3, itens: 10, faturamento: 1000, custo: 0, lucro: 0, serie: [] }
const acoes: any = { total: 400, itens: 4, clientes: 2 }
const t = totaisPeriodo(sum, acoes)
ok('dinâmicas não contam em dobro', t.faturamento === 1000 && t.itens === 10, t)
ok('origem separa pedidos e dinâmicas', t.pedidos?.faturamento === 600 && t.pedidos?.itens === 6, t)
ok('ticket médio = total / (pedidos + clientes das dinâmicas)', t.ticket === 200, t)
ok('só dinâmicas: R$ 400 continuam R$ 400', totaisPeriodo({ ...sum, pedidos: 0, itens: 4, faturamento: 400 }, acoes).faturamento === 400)
ok('sem vendas: ticket zero', totaisPeriodo({ ...sum, pedidos: 0, itens: 0, faturamento: 0 }, { ...acoes, total: 0, itens: 0, clientes: 0 }).ticket === 0)
const f = totaisPeriodo(null, acoes)
ok('relatório não carregou: nada vira zero', f.faturamento === null && f.itens === null && f.ticket === null && f.pedidos === null, f)
ok('dinâmicas não carregaram: total certo, ticket e origem sem valor', (() => { const x = totaisPeriodo(sum, null); return x.faturamento === 1000 && x.ticket === null && x.pedidos === null })())

const as = (h: string) => new Date(`2026-12-30T${h}:00-03:00`)
ok('primeiro nome e tarde', saudacao('Ana Souza', as('15:00')) === 'Olá, Ana, boa tarde!', saudacao('Ana Souza', as('15:00')))
for (const [h, p] of [['00:00', 'boa noite'], ['04:59', 'boa noite'], ['05:00', 'bom dia'], ['11:59', 'bom dia'], ['12:00', 'boa tarde'], ['17:59', 'boa tarde'], ['18:00', 'boa noite'], ['23:59', 'boa noite']])
  ok(`${h} de Brasília: ${p}`, saudacao('Ana', as(h)) === `Olá, Ana, ${p}!`, saudacao('Ana', as(h)))
ok('sem nome', saudacao('  ', as('09:00')) === 'Olá, bom dia!')
console.log(`TOTAL ${n - falhas}/${n}`); process.exit(falhas ? 1 : 0)
