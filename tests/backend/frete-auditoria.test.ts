import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { internal } from '../../convex/_generated/api'
import { cenario, centro, internet, kmEsperado, so } from './frete-base'

// Auditoria de produção (filial): frete a partir do centro de origem 06784-298 (Taboão da Serra/SP), raio de 40 km.
// Nada aqui chama CEP, geocodificação ou SuperFrete de verdade: `internet` troca o fetch por respostas combinadas.
beforeEach(() => { vi.useFakeTimers(); process.env.SUPERFRETE_TOKEN = 'token-teste' })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete process.env.SUPERFRETE_TOKEN })

const ORIGEM = { lat: -23.6261, lng: -46.7917 }        // 06784-298, Taboão da Serra/SP
const SE_SP = { lat: -23.5505, lng: -46.6333 }         // 01001-000, Praça da Sé (≈ 24 km de rota)
const CAMPINAS = { lat: -22.9056, lng: -47.0608 }      // 13010-001, Campinas (≈ 110 km de rota)

const VIACEP: Record<string, unknown> = {
  '01001000': { logradouro: 'Praça da Sé', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP', estado: 'São Paulo' },
  '13010001': { logradouro: 'Rua Barão de Jaguara', bairro: 'Centro', localidade: 'Campinas', uf: 'SP', estado: 'São Paulo' },
}
const geo = {
  viacep: (u: URL) => VIACEP[u.pathname.split('/')[2]] ?? { erro: true },
  photon: (u: URL) => {
    const q = decodeURIComponent(u.searchParams.get('q') ?? '')
    const p = q.includes('Campinas') ? CAMPINAS : q.includes('São Paulo') ? SE_SP : null
    return { features: p ? [{ geometry: { coordinates: [p.lng, p.lat] }, properties: { city: q.includes('Campinas') ? 'Campinas' : 'São Paulo', state: 'São Paulo' } }] : [] }
  },
}
const superfrete = (preco: number, prazo = 2) => () => [{ id: 2, name: 'SEDEX', price: String(preco), delivery_time: prazo }]
const centroOrigem = () => centro('Centro Taboão', '06784298', ORIGEM, { uf: 'SP', raio_motoboy_km: 40 })

type Cenario = Awaited<ReturnType<typeof cenario>>
const cotar = (c: Cenario, cep: string, qtd = 1) =>
  c.t.action(internal.frete.cotar, { cep, items: [{ product_id: c.produto, qtd }] }) as Promise<Record<string, any>>

describe('auditoria: frete a partir de 06784-298 (raio 40 km)', () => {
  it('CEP dentro de 40 km vira motoboy, sem consultar a SuperFrete', async () => {
    const c = await cenario({ centros: [centroOrigem()] })
    const chamadas = internet({ ...geo, superfrete: superfrete(30) })
    const r = await cotar(c, '01001-000')
    expect(kmEsperado(SE_SP, ORIGEM)).toBeLessThanOrEqual(40)
    expect(r).toMatchObject({ modalidade: 'motoboy', sedex: null, centro: { nome: 'Centro Taboão' } })
    expect(r.distancia_km).toBe(kmEsperado(SE_SP, ORIGEM))
    expect(so(chamadas, 'superfrete')).toHaveLength(0)
  })

  it('CEP fora do raio: só SuperFrete (Sedex), sem motoboy', async () => {
    const c = await cenario({ centros: [centroOrigem()] })
    const chamadas = internet({ ...geo, superfrete: superfrete(42.9, 3) })
    const r = await cotar(c, '13010001')
    expect(kmEsperado(CAMPINAS, ORIGEM)).toBeGreaterThan(40)
    expect(r.modalidade).toBe('sedex')
    expect(r.sedex).toMatchObject({ valor: 42.9, prazo_dias: 3, provedor: 'superfrete' })
    expect(so(chamadas, 'superfrete')).toHaveLength(1)
    expect(so(chamadas, 'superfrete')[0].corpo).toMatchObject({ from: { postal_code: '06784298' }, to: { postal_code: '13010001' } })
    expect(so(chamadas, 'outro')).toHaveLength(0)   // nenhuma outra API (Uber/99, pagamento) é chamada
  })

  it('o limite é inclusivo: exatamente no raio ainda é motoboy', async () => {
    const km = kmEsperado(SE_SP, ORIGEM)
    const c = await cenario({ centros: [centro('Centro Taboão', '06784298', ORIGEM, { uf: 'SP', raio_motoboy_km: km })] })
    internet({ ...geo, superfrete: superfrete(30) })
    expect((await cotar(c, '01001000')).modalidade).toBe('motoboy')
  })
})

describe('auditoria: entrada inválida devolve erro tratado (sem quebrar)', () => {
  for (const cep of ['', '0678', '067842981', 'abcdefgh', '06784-29']) {
    it(`CEP malformado "${cep}"`, async () => {
      const c = await cenario({ centros: [centroOrigem()] }); const chamadas = internet({ ...geo, superfrete: superfrete(30) })
      await expect(cotar(c, cep)).resolves.toMatchObject({ erro: 'cep_invalido', status: 400 })
      expect(chamadas).toHaveLength(0)
    })
  }

  it('peso zero: "a combinar" com o motivo, sem consultar a SuperFrete', async () => {
    const c = await cenario({ centros: [centroOrigem()] })
    await c.t.run((ctx) => ctx.db.patch(c.produto as never, { peso_g: 0 } as never))
    const chamadas = internet({ ...geo, superfrete: superfrete(30) })
    const r = await cotar(c, '13010001')
    expect(r).toMatchObject({ modalidade: 'a_combinar', motivo: 'Produto sem peso ou medidas cadastradas' })
    expect(so(chamadas, 'superfrete')).toHaveLength(0)
  })

  it('dimensão faltando: "a combinar" com o motivo, sem consultar a SuperFrete', async () => {
    const c = await cenario({ centros: [centroOrigem()] })
    await c.t.run((ctx) => ctx.db.patch(c.produto as never, { altura_cm: undefined } as never))
    const chamadas = internet({ ...geo, superfrete: superfrete(30) })
    const r = await cotar(c, '13010001')
    expect(r).toMatchObject({ modalidade: 'a_combinar', motivo: 'Produto sem peso ou medidas cadastradas' })
    expect(so(chamadas, 'superfrete')).toHaveLength(0)
  })

  it('SuperFrete fora do ar: "a combinar", sem exceção', async () => {
    const c = await cenario({ centros: [centroOrigem()] })
    internet({ ...geo, superfrete: () => new Response('erro', { status: 500 }) })
    await expect(cotar(c, '13010001')).resolves.toMatchObject({ modalidade: 'a_combinar', motivo: 'Falha na cotação do Sedex' })
  })

  it('quantidade zero ou negativa equivale a carrinho vazio', async () => {
    const c = await cenario({ centros: [centroOrigem()] }); internet(geo)
    await expect(cotar(c, '13010001', 0)).resolves.toMatchObject({ erro: 'carrinho_vazio', status: 400 })
    await expect(cotar(c, '13010001', -2)).resolves.toMatchObject({ erro: 'carrinho_vazio', status: 400 })
  })
})
