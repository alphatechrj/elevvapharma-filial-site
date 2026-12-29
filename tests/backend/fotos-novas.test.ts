import { afterEach, describe, expect, it, vi } from 'vitest'
import { internal } from '../../convex/_generated/api'
import { TROCAS } from '../../convex/fotosNovas'
import { novoBanco } from './base'

afterEach(() => vi.unstubAllGlobals())
const antiga = 'https://x.convex.cloud/api/storage/' + Object.keys(TROCAS)[0]
async function cenario() {
  const t = novoBanco()
  const ids = await t.run(async (ctx) => {
    const p = await ctx.db.insert('products', {
      category_id: null, nome: 'A', slug: 'a', descricao: '', preco_venda: 1, estoque: 1, ativo: true, destaque: false, ordem: 0, cor: '#000', peso_g: null, altura_cm: null,
      largura_cm: null, comprimento_cm: null, estoque_minimo: 0, qtd_atacado: null, preco_atacado: null, apresentacao: null, created_at: '', updated_at: '',
    } as any)
    const a = await ctx.db.insert('product_images', { product_id: p, url: antiga, storage_path: null, ordem: 0 })
    const b = await ctx.db.insert('product_images', { product_id: p, url: 'https://x.convex.cloud/api/storage/do-painel', storage_path: null, ordem: 1 })
    return { a, b }
  })
  return { t, ler: () => t.run(async (ctx) => [await ctx.db.get(ids.a), await ctx.db.get(ids.b)]) }
}
const resposta = (tipo: string) => vi.fn(async () => new Response(new Uint8Array(30_000), { headers: { 'content-type': tipo } }))

describe('troca das fotos do catálogo', () => {
  it('troca só a foto da lista, uma vez', async () => {
    const { t, ler } = await cenario(); const f = resposta('image/jpeg'); vi.stubGlobal('fetch', f)
    expect(await t.action(internal.fotosNovas.executar, {})).toBe(1)
    const [a, b] = await ler()
    expect(a!.url).not.toBe(antiga); expect(a!.storage_id).toBeTruthy(); expect(a!.ordem).toBe(0)
    expect(b!.url).toContain('do-painel')
    expect(await t.action(internal.fotosNovas.executar, {})).toBe(0); expect(f).toHaveBeenCalledTimes(1)
  })
  it('site novo ainda fora do ar (devolve a página inicial): não mexe em nada', async () => {
    const { t, ler } = await cenario(); vi.stubGlobal('fetch', resposta('text/html'))
    expect(await t.action(internal.fotosNovas.executar, {})).toBe(0)
    expect((await ler())[0]!.url).toBe(antiga)
  })
})
