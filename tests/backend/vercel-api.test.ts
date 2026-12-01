import { afterEach, describe, expect, it, vi } from 'vitest'
import handler from '../../api/[...path]'

describe('Vercel Edge Proxy /api/*', () => {
  const chamadas: Request[] = []

  const post = (corpo: BodyInit = '{}', headers: Record<string, string> = {}, caminho = '/api/loja/cliente') =>
    new Request('https://elevvapharma.site' + caminho, { method: 'POST', body: corpo, headers })

  const falsoConvex = (resposta = new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } })) =>
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { chamadas.push(new Request(url, init)); return resposta }))

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    chamadas.length = 0
  })

  it('só aceita POST em /api/', async () => {
    vi.stubEnv('CONVEX_SITE', 'https://exemplo.convex.site')
    vi.stubEnv('PROXY_SECRET', 'segredo-do-teste')
    const r = await handler(new Request('https://elevvapharma.site/api/loja/cliente'))
    expect(r.status).toBe(405)
  })

  it('sem segredo configurado devolve 500 e não chama o Convex', async () => {
    falsoConvex()
    vi.stubEnv('CONVEX_SITE', 'https://exemplo.convex.site')
    vi.stubEnv('PROXY_SECRET', '')
    const r = await handler(post())
    expect(r.status).toBe(500)
    expect(chamadas).toHaveLength(0)
  })

  it('corpo acima de 64 KB devolve 413', async () => {
    falsoConvex()
    vi.stubEnv('CONVEX_SITE', 'https://exemplo.convex.site')
    vi.stubEnv('PROXY_SECRET', 'segredo-do-teste')
    const r = await handler(post('x'.repeat(64 * 1024 + 1)))
    expect(r.status).toBe(413)
    expect(chamadas).toHaveLength(0)
  })

  it('repassa IP normalizado da Vercel e segredo; ignora headers forjados do cliente', async () => {
    falsoConvex()
    vi.stubEnv('CONVEX_SITE', 'https://exemplo.convex.site')
    vi.stubEnv('PROXY_SECRET', 'segredo-do-teste')
    await handler(post('{"telefone":"1"}', {
      'x-real-ip': '2804:14d:5c80:1234:aaaa:bbbb:cccc:dddd',
      'x-elevva-ip': '9.9.9.9',
      'x-elevva-secret': 'forjado',
      'content-type': 'application/json',
      authorization: 'Bearer token-da-equipe',
      cookie: 'a=b',
    }))
    expect(chamadas).toHaveLength(1)
    const h = chamadas[0].headers
    expect(chamadas[0].url).toBe('https://exemplo.convex.site/loja/cliente')
    expect(h.get('x-elevva-ip')).toBe('2804:014d:5c80:1234::/64')
    expect(h.get('x-elevva-secret')).toBe('segredo-do-teste')
    expect(h.get('authorization')).toBe('Bearer token-da-equipe')
    expect(h.get('cookie')).toBeNull()
  })

  it('a resposta do Convex volta sem cache', async () => {
    falsoConvex(new Response('{"found":false}', { status: 200, headers: { 'content-type': 'application/json' } }))
    vi.stubEnv('CONVEX_SITE', 'https://exemplo.convex.site')
    vi.stubEnv('PROXY_SECRET', 'segredo-do-teste')
    const r = await handler(post())
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(await r.json()).toEqual({ found: false })
  })

  it('só repassa para as rotas públicas conhecidas; caminho forjado não muda o servidor de destino nem vaza o segredo', async () => {
    vi.stubEnv('CONVEX_SITE', 'https://exemplo.convex.site')
    vi.stubEnv('PROXY_SECRET', 'segredo-do-teste')
    for (const caminho of [
      '/api/proxy?__caminho=@atacante.example/x',          // viraria https://exemplo.convex.site@atacante.example/x
      '/api/proxy?__caminho=.atacante.example/loja/pedido', // viraria outro host
      '/api/proxy?__caminho=/loja/../admin',
      '/api/proxy?__caminho=/qualquer/coisa',
    ]) {
      falsoConvex()
      const r = await handler(post('{}', {}, caminho))
      expect(r.status, caminho).toBe(404)
      expect(chamadas, caminho).toHaveLength(0)
    }
  })

  it('rotas públicas continuam funcionando pelo rewrite (__caminho) e pelo caminho direto', async () => {
    vi.stubEnv('CONVEX_SITE', 'https://exemplo.convex.site/')
    vi.stubEnv('PROXY_SECRET', 'segredo-do-teste')
    falsoConvex()
    for (const rota of ['/loja/pedido', '/loja/cliente', '/loja/frete', '/rifinha/reservar', '/sorteio/inscrever']) {
      await handler(post('{}', {}, '/api/proxy?__caminho=' + rota))
      await handler(post('{}', {}, '/api' + rota))
    }
    expect(chamadas.map((c) => new URL(c.url).host)).toEqual(Array(10).fill('exemplo.convex.site'))
    expect(chamadas.map((c) => new URL(c.url).pathname)).toEqual(
      ['/loja/pedido', '/loja/pedido', '/loja/cliente', '/loja/cliente', '/loja/frete', '/loja/frete',
        '/rifinha/reservar', '/rifinha/reservar', '/sorteio/inscrever', '/sorteio/inscrever'])
  })
})
