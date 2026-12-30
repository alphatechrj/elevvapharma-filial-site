/** A6 e A7: ponto do mapa em outra cidade não vale; mapas lentos não travam o checkout. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { internal } from '../../convex/_generated/api'
import { BH, RJ, VIACEP, cenario, centro, geoOk, internet } from './frete-base'

const CAMPOS = { logradouro: 'Rua Treze de Maio', bairro: 'Centro', localidade: 'Campos dos Goytacazes', uf: 'RJ', estado: 'Rio de Janeiro' }
const ponto = (p: { lat: number; lng: number }, properties: Record<string, unknown>) => ({ features: [{ geometry: { coordinates: [p.lng, p.lat] }, properties }] })
const PERTO_RJ = { lat: -22.905, lng: -43.18 }, PONTO_CAMPOS = { lat: -21.7545, lng: -41.3244 }
const sf = () => [{ id: 2, name: 'SEDEX', price: '30.00', delivery_time: 3 }]
const cotar = (c: Awaited<ReturnType<typeof cenario>>, cep: string) => c.t.action(internal.frete.cotar, { cep, items: [{ product_id: c.produto, qtd: 1 }] }) as Promise<any>
const cache = (c: Awaited<ReturnType<typeof cenario>>) => c.t.run((ctx) => ctx.db.query('cep_geocache').collect())
const base = () => cenario({ testePreco: true, centros: [centro('Rio de Janeiro', '20040020', RJ)] })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('A6: cidade e estado do ponto', () => {
  it('Photon devolve outra cidade do mesmo estado: não vira motoboy nem fica guardado', async () => {
    const c = await base()
    internet({ viacep: () => CAMPOS, photon: () => ponto(PERTO_RJ, { type: 'street', city: 'Rio de Janeiro', state: 'Rio de Janeiro' }), superfrete: sf })
    expect((await cotar(c, '28010000')).modalidade).toBe('a_combinar')
    expect(await cache(c)).toHaveLength(0)
  })
  it('Nominatim em outro estado também é descartado', async () => {
    const c = await base()
    internet({ viacep: geoOk.viacep, nominatim: () => [{ lat: '-22.905', lon: '-43.18', address: { city: 'Rio de Janeiro', state: 'Rio de Janeiro', 'ISO3166-2-lvl4': 'BR-RJ' } }], superfrete: sf })
    expect((await cotar(c, '30130010')).modalidade).toBe('a_combinar')
    expect(await cache(c)).toHaveLength(0)
  })
  it('fonte errada não impede a próxima de acertar', async () => {
    const c = await base()
    internet({ viacep: () => CAMPOS, photon: () => ponto(PERTO_RJ, { city: 'Rio de Janeiro', state: 'Rio de Janeiro' }), superfrete: sf,
      nominatim: () => [{ lat: String(PONTO_CAMPOS.lat), lon: String(PONTO_CAMPOS.lng), address: { municipality: 'Campos dos Goytacazes', state: 'Rio de Janeiro', 'ISO3166-2-lvl4': 'BR-RJ' } }] })
    expect((await cotar(c, '28010000')).modalidade).toBe('sedex')
  })
  it('acento, maiúscula e hífen não reprovam a cidade certa', async () => {
    const c = await base()
    internet({ viacep: () => ({ ...CAMPOS, localidade: 'Rio de Janeiro' }), photon: () => ponto(PERTO_RJ, { city: 'RIO-DE  Janeiro', state: 'Rio de Janeiro' }) })
    expect((await cotar(c, '20230010')).modalidade).toBe('motoboy')
  })
  it('Mato Grosso não é confundido com Mato Grosso do Sul', async () => {
    const c = await base()
    internet({ viacep: () => ({ logradouro: 'Rua A', bairro: 'Centro', localidade: 'Bom Jesus', uf: 'MT', estado: 'Mato Grosso' }), photon: () => ponto(PERTO_RJ, { city: 'Bom Jesus', state: 'Mato Grosso do Sul' }), superfrete: sf })
    expect((await cotar(c, '78000000')).modalidade).toBe('a_combinar')
  })
  it('BrasilAPI falando de outra cidade é descartada', async () => {
    const c = await base()
    internet({ viacep: () => CAMPOS, brasilapi: () => ({ city: 'Rio de Janeiro', state: 'RJ', location: { coordinates: { latitude: '-22.905', longitude: '-43.18' } } }) })
    expect((await cotar(c, '28010000')).modalidade).toBe('a_combinar')
    expect(await cache(c)).toHaveLength(0)
  })
  // a BrasilAPI real devolve o centro da cidade para qualquer CEP dela (no Rio, até 47 km do endereço)
  const centroDoRio = () => ({ city: 'Rio de Janeiro', state: 'RJ', location: { coordinates: { latitude: '-22.90642', longitude: '-43.18223' } } })
  it('ponto da BrasilAPI é só o centro da cidade: não fica guardado, e o mapa vale assim que volta', async () => {
    const c = await base()
    internet({ ...geoOk, photon: () => new Response('', { status: 503 }), brasilapi: centroDoRio })
    expect((await cotar(c, '20230010')).modalidade).toBe('motoboy')
    expect(await cache(c)).toHaveLength(0)
  })
  it('ponto da BrasilAPI guardado antes da correção é localizado de novo', async () => {
    const c = await base()
    await c.t.run((ctx) => ctx.db.insert('cep_geocache', { cep: '30130010', ...PERTO_RJ, fonte: 'brasilapi', conferido: true, created_at: new Date().toISOString() }))
    internet({ ...geoOk, superfrete: sf })
    expect((await cotar(c, '30130010')).modalidade).toBe('sedex')
    expect(await cache(c)).toMatchObject([{ fonte: 'osm' }])
  })
  it('ponto aproximado não vira preço: a Uber recebe só o endereço, e sem ela o valor fica a combinar', async () => {
    Object.assign(process.env, { UBER_CUSTOMER_ID: 'c', UBER_CLIENT_ID: 'i', UBER_CLIENT_SECRET: 's' })
    try {
      const c = await base(); let foraDaArea = false
      const ch = internet({ viacep: geoOk.viacep, brasilapi: centroDoRio, uber: (u) => u.host.startsWith('auth') ? { access_token: 't', expires_in: 9999999 }
        : foraDaArea ? new Response(JSON.stringify({ code: 'address_undeliverable', message: 'x' }), { status: 400 }) : { fee: 1890, duration: 40 } })
      expect((await cotar(c, '20230010')).motoboy.valor).toBeGreaterThan(0)
      const pedido = ch.filter((x) => x.fonte === 'uber').at(-1)!.corpo
      expect(pedido.dropoff_address).toContain('Lavradio'); expect(pedido.dropoff_latitude).toBeUndefined()
      foraDaArea = true
      const outro = await c.t.action(internal.frete.cotar, { cep: '20230010', items: [{ product_id: c.produto, qtd: 2 }] }) as any
      expect(outro).toMatchObject({ modalidade: 'motoboy', motoboy: null })
    } finally { for (const k of ['UBER_CUSTOMER_ID', 'UBER_CLIENT_ID', 'UBER_CLIENT_SECRET']) delete process.env[k] }
  })
  it('ponto antigo guardado sem conferência é localizado de novo', async () => {
    const c = await base()
    await c.t.run((ctx) => ctx.db.insert('cep_geocache', { cep: '30130010', ...PERTO_RJ, fonte: 'osm', created_at: new Date().toISOString() }))
    internet({ ...geoOk, superfrete: sf })
    expect((await cotar(c, '30130010')).modalidade).toBe('sedex')
    const g = await cache(c); expect(g).toHaveLength(1); expect(g[0].lat).toBeCloseTo(BH.lat)
  })
})

describe('A7: prazo para localizar o CEP', () => {
  const pendurar = (lentas: string[]) => vi.stubGlobal('fetch', vi.fn((u: string) => {
    const url = new URL(u)
    if (lentas.some((x) => url.host.includes(x))) return new Promise(() => {})
    const j = (o: unknown) => Promise.resolve(new Response(JSON.stringify(o)))
    if (url.host.includes('viacep')) return j(VIACEP[url.pathname.split('/')[2]])
    if (url.host.includes('brasilapi')) return j({ location: { coordinates: { latitude: String(BH.lat), longitude: String(BH.lng) } } })
    return j(sf())
  }))
  async function medir(lentas: string[], cep = '30130010', preparar = () => pendurar(lentas)) {
    const c = await base(); vi.useFakeTimers(); preparar()
    const t0 = Date.now(); let fim = 0, r: any
    const p = cotar(c, cep).then((x) => { r = x; fim = Date.now() })
    for (let i = 0; i < 700 && !fim; i++) await vi.advanceTimersByTimeAsync(100)
    await p; return { s: (fim - t0) / 1000, r, c }
  }
  it('tudo pendurado: responde em até 10 s, como "a combinar" e sem guardar a falha', async () => {
    const { s, r, c } = await medir(['photon', 'nominatim', 'brasilapi'])
    expect(s).toBeLessThanOrEqual(10.5); expect(r.modalidade).toBe('a_combinar')
    vi.useRealTimers(); internet({ ...geoOk, superfrete: sf })
    expect((await cotar(c, '30130010')).modalidade).toBe('sedex')
  }, 20000)
  it('ViaCEP também pendurado: até 10 s', async () => {
    expect((await medir(['viacep', 'photon', 'nominatim', 'brasilapi'])).s).toBeLessThanOrEqual(10.5)
  }, 20000)
  it('dois mapas pendurados: a última fonte ainda é consultada e o Sedex sai', async () => {
    const { s, r } = await medir(['photon', 'nominatim'])
    expect(r.modalidade).toBe('sedex'); expect(s).toBeLessThanOrEqual(10.5)
  }, 20000)
  it('mapa que responde mas trava no meio da resposta também conta no prazo', async () => {
    const { s, r } = await medir([], '30130010', () => vi.stubGlobal('fetch', vi.fn((u: string) => {
      const url = new URL(u)
      if (url.host.includes('viacep')) return Promise.resolve(new Response(JSON.stringify(VIACEP['30130010'])))
      return Promise.resolve({ ok: true, status: 200, json: () => new Promise(() => {}), text: () => new Promise(() => {}) })
    })))
    expect(s).toBeLessThanOrEqual(10.5); expect(r.modalidade).toBe('a_combinar')
  }, 20000)
  it('ViaCEP pendurado não impede a Uber de cotar um CEP já localizado', async () => {
    Object.assign(process.env, { UBER_CUSTOMER_ID: 'c', UBER_CLIENT_ID: 'i', UBER_CLIENT_SECRET: 's' })
    try {
      const c = await base()
      await c.t.run((ctx) => ctx.db.insert('cep_geocache', { cep: '20230010', ...PERTO_RJ, fonte: 'osm', conferido: true, created_at: new Date().toISOString() }))
      vi.useFakeTimers()
      vi.stubGlobal('fetch', vi.fn((u: string) => u.includes('viacep') ? new Promise(() => {}) : new Promise((ok) => setTimeout(() => ok(new Response(JSON.stringify(u.includes('auth') ? { access_token: 't', expires_in: 9999999 } : { fee: 1890, duration: 40 }))), 300))))
      let r: any; const p = cotar(c, '20230010').then((x) => { r = x })
      for (let i = 0; i < 200 && !r; i++) await vi.advanceTimersByTimeAsync(100)
      await p; expect(r.motoboy?.valor).toBeGreaterThan(0)
    } finally { for (const k of ['UBER_CUSTOMER_ID', 'UBER_CLIENT_ID', 'UBER_CLIENT_SECRET']) delete process.env[k] }
  }, 20000)
  it('Uber lenta: o motoboy sai com o valor estimado em até 8 s, sem somar ViaCEP, acesso e cotação', async () => {
    Object.assign(process.env, { UBER_CUSTOMER_ID: 'c', UBER_CLIENT_ID: 'i', UBER_CLIENT_SECRET: 's' })
    try {
      const { s, r } = await medir([], '20230010', () => {
        let consultas = 0
        vi.stubGlobal('fetch', vi.fn((u: string) => {
          const url = new URL(u), j = (o: unknown, ms = 0) => new Promise((ok) => setTimeout(() => ok(new Response(JSON.stringify(o))), ms))
          if (url.host.includes('viacep')) return j(VIACEP['20230010'], consultas++ ? 7000 : 0)
          if (url.host.includes('photon')) return j(ponto(PERTO_RJ, { city: 'Rio de Janeiro', state: 'Rio de Janeiro' }))
          if (url.host.startsWith('auth')) return j({ access_token: 't', expires_in: 9999999 }, 7000)
          return new Promise(() => {})
        }))
      })
      expect(r).toMatchObject({ modalidade: 'motoboy', motoboy: { provedor: 'estimado' } }); expect(s).toBeLessThanOrEqual(8.5)
    } finally { for (const k of ['UBER_CUSTOMER_ID', 'UBER_CLIENT_ID', 'UBER_CLIENT_SECRET']) delete process.env[k] }
  }, 20000)
})
