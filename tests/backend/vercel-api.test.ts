import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

  describe('proteção contra robôs (Turnstile)', () => {
    const ligar = (segredo: string, sucesso: boolean | 'fora') => {
      vi.stubEnv('CONVEX_SITE', 'https://exemplo.convex.site'); vi.stubEnv('PROXY_SECRET', 'segredo-do-teste'); vi.stubEnv('TURNSTILE_SECRET', segredo)
      const urls: string[] = []
      vi.stubGlobal('fetch', vi.fn(async (url: string) => {
        urls.push(url)
        if (!url.includes('siteverify')) return new Response('{"ok":true}')
        if (sucesso === 'fora') throw new Error('rede')
        return new Response(JSON.stringify({ success: sucesso }))
      }))
      return urls
    }
    const rotas = ['/loja/pedido', '/rifinha/reservar', '/sorteio/inscrever']
    it('sem a chave cadastrada, nada muda para o cliente', async () => {
      const urls = ligar('', false)
      for (const c of rotas) expect((await handler(post('{}', {}, '/api' + c))).status).toBe(200)
      expect(urls.some((u) => u.includes('siteverify'))).toBe(false)
    })
    it('com a chave, envio sem token não chega ao Convex; frete e consulta de cliente seguem livres', async () => {
      const urls = ligar('s', true)
      for (const c of rotas) expect((await handler(post('{}', {}, '/api' + c))).status).toBe(403)
      expect((await handler(post('{}', {}, '/api/proxy?__caminho=/loja/pedido'))).status).toBe(403)
      expect(urls).toHaveLength(0)
      expect((await handler(post('{}', {}, '/api/loja/frete'))).status).toBe(200)
    })
    it('token bom passa, ruim é recusado, e Cloudflare fora do ar não trava a venda', async () => {
      const com = () => handler(post('{}', { 'x-turnstile': 'tok' }, '/api/loja/pedido'))
      ligar('s', true); expect((await com()).status).toBe(200)
      ligar('s', false); expect((await com()).status).toBe(403)
      ligar('s', 'fora'); expect((await com()).status).toBe(200)
    })
  })
})

describe('vercel.json', () => {
  const v = JSON.parse(readFileSync('vercel.json', 'utf8')) as { rewrites: { source: string; destination: string }[]; headers: { source: string; headers: { key: string; value: string }[] }[] }
  it('o navegador só pode falar com o Convex desta loja', () => {
    const csp = v.headers[0].headers.find((h) => h.key === 'Content-Security-Policy')!.value.match(/connect-src ([^;]+)/)![1]
    expect(csp).not.toContain('*.convex')
    expect(csp.match(/[a-z]+-[a-z]+-\d+(?=\.convex)/g)).toEqual(['confident-peccary-119', 'confident-peccary-119'])
  })
  it('endereços antigos levam para os novos, e o destino existe', () => {
    const r = JSON.parse(readFileSync('vercel.json', 'utf8')).redirects as { source: string; destination: string; permanent: boolean }[]
    const destino = (c: string) => r.find((x) => !('has' in x) && new RegExp('^' + x.source.replace(/:path\*/, '.*') + '$').test(c))?.destination
    for (const [de, para] of [['/admin', '/painel'], ['/admin/x', '/painel'], ['/login', '/painel'], ['/rifinha-admin', '/painel/rifinha'], ['/sorteio-admin', '/painel/lista-misteriosa'], ['/sorteio', '/lista-misteriosa']]) { expect(destino(de), de).toBe(para); expect(destino(de + '/'), de + '/').toBe(para) }   // com barra também: é como sai ao copiar do navegador
    for (const c of ['/painel', '/painel/rifinha', '/lista-misteriosa', '/rifinha', '/']) expect(destino(c), c).toBeUndefined()   // sem voltas infinitas
    expect(readFileSync('scripts/prerender.mjs', 'utf8')).toContain("caminho: 'lista-misteriosa'")
  })
  it('toda rota do App abre, e endereço que não existe não vira a loja com 200', () => {
    const regras = v.rewrites.map((r) => new RegExp('^' + r.source.replace(/:\w+/g, '[^/]+') + '$'))
    const abre = (c: string) => regras.some((r) => r.test(c))
    const app = readFileSync('src/App.tsx', 'utf8'), pre = readFileSync('scripts/prerender.mjs', 'utf8')
    const rotas = [...app.matchAll(/path="([^"*]+)"/g)].map((m) => m[1]).slice(0, [...app.matchAll(/path="([^"*]+)"/g)].findIndex((m) => m[1] === 'painel') + 1)
    expect(rotas).toContain('carrinho')
    for (const r of rotas) if (!pre.includes(`caminho: '${r}'`)) expect(abre('/' + r.replace(/:\w+/, 'x')), r).toBe(true)
    for (const c of ['/nao-existe', '/.env', '/.git/config', '/assets/antigo-123.js', '/wp-admin/x']) expect(abre(c), c).toBe(false)
  })

  describe('cópia rápida da vitrine (GET /api/catalogo)', () => {
    let banco: Record<string, unknown>
    const pedidos: { url: string; corpo: any; headers: Headers }[] = []
    const abrir = (caminho = '/api/proxy?__caminho=/catalogo') => handler(new Request('https://elevvapharma.site' + caminho, { headers: { authorization: 'Bearer x', cookie: 'a=b' } }))
    beforeEach(() => {
      pedidos.length = 0
      banco = { 'loja:produtos': [{ id: 'p1', preco_venda: 10 }], 'loja:categorias': [{ id: 'c1' }], 'loja:configuracoes': { whatsapp_loja: '1' }, 'loja:reservas': [] }
      vi.stubEnv('CONVEX_SITE', 'https://exemplo.convex.site'); vi.stubEnv('PROXY_SECRET', 'segredo-do-teste')
      vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
        const corpo = JSON.parse(String(init.body)); pedidos.push({ url, corpo, headers: new Headers(init.headers) })
        return corpo.path in banco ? Response.json({ status: 'success', value: banco[corpo.path] }) : Response.json({ status: 'error', errorMessage: 'interno' })
      }))
    })
    it('junta as quatro consultas públicas desta loja, sem login nem segredo, guardadas por 1 minuto', async () => {
      for (const c of ['/api/proxy?__caminho=/catalogo', '/api/catalogo']) {
        pedidos.length = 0
        const r = await abrir(c)
        expect(r.status).toBe(200)
        expect(await r.json()).toEqual({ products: [{ id: 'p1', preco_venda: 10 }], categories: [{ id: 'c1' }], settings: { whatsapp_loja: '1' }, reservations: [] })
        expect(r.headers.get('vercel-cdn-cache-control')).toBe('max-age=60')
        expect(r.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate')
        expect(pedidos).toHaveLength(4)
        for (const p of pedidos) { expect(p.url).toBe('https://exemplo.convex.cloud/api/query'); expect([...p.headers.keys()]).toEqual(['content-type']) }
        expect(pedidos.find((p) => p.corpo.path === 'loja:produtos')!.corpo.args).toEqual({})   // nunca pede os inativos
      }
    })
    it.each([['consulta com erro', () => { delete banco['loja:reservas'] }], ['vitrine vazia', () => { banco['loja:produtos'] = [] }]])('%s: 503 sem detalhe e nada guardado', async (_n, estraga) => {
      estraga()
      const r = await abrir()
      expect(r.status).toBe(503)
      expect(await r.text()).toBe('{}')
      expect(r.headers.get('cache-control')).toBe('no-store')
      expect(r.headers.get('vercel-cdn-cache-control')).toBeNull()
    })
    it('GET em outro caminho continua recusado e não consulta nada', async () => {
      for (const c of ['/api/proxy?__caminho=/loja/pedido', '/api/proxy?__caminho=@outro.site/catalogo', '/api/catalogo/x']) expect((await abrir(c)).status, c).toBe(405)
      expect(pedidos).toHaveLength(0)
    })
    it('a página pede a cópia no mesmo endereço que o site usa; carrinho e pedido abrem sem o desenho da vitrine', () => {
      const pre = readFileSync('scripts/prerender.mjs', 'utf8')
      expect(pre).toContain('href="/api/catalogo"')
      expect(readFileSync('src/lib/api/convexApi.ts', 'utf8')).toContain("+ '/catalogo')")
      expect(pre.indexOf("'app.html'")).toBeLessThan(pre.indexOf('// home (sobrescreve'))   // app.html é gravado antes do desenho
    })
  })
})
