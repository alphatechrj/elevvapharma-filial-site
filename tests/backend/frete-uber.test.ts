import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from '../../convex/_generated/api'
import { brPhone } from '../../convex/lib/regras'
import { equipe } from './base'
import { cenario, centro, erros, geoOk, internet, RJ, so } from './frete-base'

// Valor do motoboy em tempo real pela Uber Direct (convex/uberDirect.ts). Nada aqui chama a Uber de verdade.
const ENV: Record<string, string> = { UBER_CLIENT_ID: 'cid', UBER_CLIENT_SECRET: 'segredo', UBER_CUSTOMER_ID: 'cliente-1' }
beforeEach(() => { vi.useFakeTimers(); Object.assign(process.env, ENV) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); for (const k of [...Object.keys(ENV), 'UBER_API_BASE']) delete process.env[k] })

type Cenario = Awaited<ReturnType<typeof cenario>>
const cotar = (c: Cenario) => c.t.action(internal.frete.cotar, { cep: '20230010', items: [{ product_id: c.produto, qtd: 1 }] }) as Promise<Record<string, any>>
const motoboyRJ = () => cenario({ testePreco: true, centros: [centro('Centro RJ', '20040020', RJ)] })
const estimado = (km: number) => ({ valor: Math.round((15 + 2 * km) * 100) / 100, prazo_min: null, provedor: 'estimado' })
const uberOk = (fee = 1890, duration = 42) => (u: URL) =>
  u.host === 'auth.uber.com' ? { access_token: 'tk-1', expires_in: 2592000 } : { kind: 'delivery_quote', id: 'dqt_1', fee, currency: 'brl', duration }

describe('motoboy com Uber Direct', () => {
  it('mostra o valor da Uber + R$ 5,00 e o prazo, sem expor a taxa pura', async () => {
    const c = await motoboyRJ(); const chamadas = internet({ ...geoOk, uber: uberOk() })
    const r = await cotar(c)
    expect(r.modalidade).toBe('motoboy')
    expect(r.motoboy).toEqual({ valor: 23.9, prazo_min: 42, provedor: 'uber' })
    expect(JSON.stringify(r)).not.toContain('18.9')
    const q = so(chamadas, 'uber').find((x) => x.url.pathname.includes('delivery_quotes'))!
    expect(q.url.pathname).toBe('/v1/customers/cliente-1/delivery_quotes')
    expect(JSON.parse(q.corpo.dropoff_address)).toMatchObject({ zip_code: '20230-010', city: 'Rio de Janeiro', state: 'RJ', country: 'BR' })
    // a coleta é o centro de envio que atende o CEP (Centro RJ), não a loja fixa de Taboão; sem coordenadas
    expect(JSON.parse(q.corpo.pickup_address)).toMatchObject({ zip_code: '20040-020', street_address: ['Rua A, 1 - Centro'], state: 'RJ' })
    expect(q.corpo.pickup_latitude).toBeUndefined()
  })
  it('aceita UBER_API_BASE com /v1 e barra no fim', async () => {
    process.env.UBER_API_BASE = 'https://api.uber.com/v1/'
    const c = await motoboyRJ(); const chamadas = internet({ ...geoOk, uber: uberOk() })
    expect((await cotar(c)).motoboy?.valor).toBe(23.9)
    expect(so(chamadas, 'uber').some((x) => x.url.href === 'https://api.uber.com/v1/customers/cliente-1/delivery_quotes')).toBe(true)
  })
  it('guarda o token: a segunda cotação não pede outro', async () => {
    const c = await motoboyRJ(); const chamadas = internet({ ...geoOk, uber: uberOk() })
    await cotar(c)
    await c.t.action(internal.frete.cotar, { cep: '20230010', items: [{ product_id: c.produto, qtd: 2 }] })
    expect(so(chamadas, 'uber').filter((x) => x.url.host === 'auth.uber.com')).toHaveLength(1)
  })
  it('fora da área da Uber: mostra o preço estimado por km e guarda no cache (não é erro)', async () => {
    const c = await motoboyRJ()
    internet({ ...geoOk, uber: (u) => u.host === 'auth.uber.com' ? { access_token: 'tk', expires_in: 100000 }
      : new Response(JSON.stringify({ code: 'address_undeliverable', message: 'fora da área' }), { status: 400 }) })
    const r = await cotar(c)
    expect(r.modalidade).toBe('motoboy')
    expect(r.motoboy).toEqual(estimado(r.distancia_km))
    expect((await cotar(c)).cache).toBe(true)
    expect(await erros(c.t)).toHaveLength(0)
  })
  it('endereço salvo (só telefone): o preço estimado não sai, porque dele se calcula a distância', async () => {
    const c = await motoboyRJ()
    internet({ ...geoOk, uber: (u) => u.host === 'auth.uber.com' ? { access_token: 'tk', expires_in: 100000 }
      : new Response(JSON.stringify({ code: 'address_undeliverable', message: 'fora da área' }), { status: 400 }) })
    await c.t.run(async (ctx) => { await ctx.db.insert('customers', { nome: 'Cliente Teste', telefone: brPhone('21999990000'), cep: '20230010', documento: null, created_at: '', updated_at: '' } as any) })
    process.env.PROXY_SECRET = 'segredo-do-teste'
    try {
      const pedir = async (corpo: object) => (await c.t.fetch('/loja/frete', { method: 'POST', headers: { 'content-type': 'application/json', 'x-elevva-ip': '1.2.3.4', 'x-elevva-secret': 'segredo-do-teste' },
        body: JSON.stringify({ ...corpo, items: [{ product_id: c.produto, qtd: 1 }] }) })).json() as Promise<Record<string, any>>
      const r = await pedir({ telefone: '21999990000' })
      expect(r).toMatchObject({ modalidade: 'motoboy', motoboy: null, distancia_km: null, centro: null })
      expect((await pedir({ cep: '20230010' })).motoboy).toMatchObject({ provedor: 'estimado' })
    } finally { delete process.env.PROXY_SECRET }
  })
  it('se a Uber falhar: mostra o estimado, registra o erro e não guarda no cache (a consulta seguinte tenta de novo)', async () => {
    const c = await motoboyRJ()
    let falha = true
    internet({ ...geoOk, uber: (u) => u.host === 'auth.uber.com' ? { access_token: 'tk', expires_in: 100000 }
      : falha ? new Response('{}', { status: 500 }) : uberOk()(u) })
    const antes = await cotar(c)
    expect(antes.motoboy).toEqual(estimado(antes.distancia_km))
    expect((await erros(c.t)).map((e) => e.etapa)).toContain('motoboy_uber')
    falha = false
    const r = await cotar(c)
    expect(r.cache).toBeUndefined()
    expect(r.motoboy?.valor).toBe(23.9)
  })
  it('sem credenciais: preço estimado por km, sem chamar a Uber nem registrar erro', async () => {
    for (const k of Object.keys(ENV)) delete process.env[k]
    const c = await motoboyRJ(); const chamadas = internet({ ...geoOk, uber: uberOk() })
    const r = await cotar(c)
    expect(r.motoboy).toEqual(estimado(r.distancia_km))
    expect(await erros(c.t)).toHaveLength(0)
    expect((await cotar(c)).cache).toBe(true)
    expect(so(chamadas, 'uber')).toHaveLength(0)
  })
})

describe('motoboy com Uber Direct no painel (opcoes)', () => {
  it('o painel mostra o mesmo valor da Uber + margem', async () => {
    const c = await motoboyRJ(); internet({ ...geoOk, uber: uberOk() })
    const adm = await equipe(c.t, 'admin')
    const r = await adm.como.action(api.frete.opcoes, { cep: '20230010', items: [{ product_id: c.produto, qtd: 1 }] }) as Record<string, any>
    expect(r.motoboy).toMatchObject({ distancia_km: expect.any(Number), valor: 23.9, prazo_min: 42, provedor: 'uber' })
  })
  it('no painel, fora da área da Uber: valor estimado e o motivo para a equipe', async () => {
    const c = await motoboyRJ()
    internet({ ...geoOk, uber: (u) => u.host === 'auth.uber.com' ? { access_token: 'tk', expires_in: 100000 }
      : new Response(JSON.stringify({ code: 'address_undeliverable', message: 'fora da área' }), { status: 400 }) })
    const adm = await equipe(c.t, 'admin')
    const r = await adm.como.action(api.frete.opcoes, { cep: '20230010', items: [{ product_id: c.produto, qtd: 1 }] }) as Record<string, any>
    expect(r.motoboy).toMatchObject({ valor: Math.round((15 + 2 * r.motoboy.distancia_km) * 100) / 100, provedor: 'estimado' })
    expect(JSON.stringify(r.erros)).toContain('address_undeliverable')
  })
  it('no painel, se a Uber falhar, o motoboy sai com o valor estimado', async () => {
    const c = await motoboyRJ()
    internet({ ...geoOk, uber: () => new Response('{}', { status: 500 }) })
    const adm = await equipe(c.t, 'admin')
    const r = await adm.como.action(api.frete.opcoes, { cep: '20230010', items: [{ product_id: c.produto, qtd: 1 }] }) as Record<string, any>
    expect(r.motoboy).toMatchObject(estimado(r.motoboy.distancia_km))
  })
  it('no painel, mostra à equipe por que a Uber não cotou', async () => {
    const c = await motoboyRJ()
    internet({ ...geoOk, uber: (u) => u.host === 'auth.uber.com' ? { access_token: 'tk', expires_in: 100000 }
      : new Response(JSON.stringify({ code: 'unauthorized', message: 'conta sem acesso' }), { status: 401 }) })
    const adm = await equipe(c.t, 'admin')
    const r = await adm.como.action(api.frete.opcoes, { cep: '20230010', items: [{ product_id: c.produto, qtd: 1 }] }) as Record<string, any>
    expect(r.erros).toContainEqual({ centro: 'Motoboy Uber', erro: expect.stringContaining('Uber Direct 401: unauthorized conta sem acesso') })
  })
})
