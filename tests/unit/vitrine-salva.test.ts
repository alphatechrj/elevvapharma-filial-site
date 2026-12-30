// Vitrine guardada no aparelho: quem volta à loja vê os produtos na hora, sem esperar a internet.
import { abreNaVitrine, guardarVitrine, vitrineSalva, VALE_MS } from '../../src/lib/vitrineSalva'
let falhas = 0
const ok = (n: string, c: boolean) => { if (!c) { falhas++; console.log('FALHA', n) } }
const mem = new Map<string, string>()
;(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) } }

const T = Date.parse('2026-12-30T12:00:00Z')
const c: any = {
  products: [{ id: 'p1', nome: 'A', images: [] }], categories: [{ id: 'c1' }], settings: { whatsapp_loja: '1' },
  reservations: [{ product_id: 'p1', qtd: 1, libera_em: '2026-12-30T13:00:00Z' }, { product_id: 'p2', qtd: 1, libera_em: '2026-12-30T12:30:00Z' }],
}
ok('sem nada guardado', vitrineSalva(T) === null)
guardarVitrine(c, T)
ok('devolve o que guardou', JSON.stringify(vitrineSalva(T)) === JSON.stringify(c))
ok('reserva vencida não volta', vitrineSalva(T + 45 * 60_000)!.reservations.length === 1)
ok('ainda vale perto do prazo', vitrineSalva(T + VALE_MS - 1) !== null)
ok('vence depois do prazo', vitrineSalva(T + VALE_MS + 1) === null)
ok('relógio do aparelho atrasado: ignora', vitrineSalva(T - 3_600_000) === null)
guardarVitrine({ ...c, products: [] }, T)
ok('vitrine vazia não substitui a boa', vitrineSalva(T)?.products.length === 1)
for (const ruim of ['{', 'null', '{"em":1}', JSON.stringify({ em: T, c: { products: [{}] } })]) {
  mem.clear(); mem.set('elevva-vitrine', ruim)
  ok('conteúdo estragado: ' + ruim, vitrineSalva(T) === null)
}
;(globalThis as any).localStorage = { getItem() { throw new Error('bloqueado') }, setItem() { throw new Error('cheio') } }
guardarVitrine(c, T)
ok('sem armazenamento não quebra', vitrineSalva(T) === null)
ok('abre na home e nas categorias', abreNaVitrine('/') && abreNaVitrine('/c/skincare/'))
ok('não abre no painel, produto, carrinho nem checkout', !['/painel', '/painel/config', '/p/x', '/carrinho', '/checkout', '/f/abc'].some(abreNaVitrine))
console.log(falhas ? `${falhas} falha(s)` : 'TUDO OK')
process.exit(falhas ? 1 : 0)
