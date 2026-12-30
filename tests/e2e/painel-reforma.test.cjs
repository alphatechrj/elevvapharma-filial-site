// Reforma do painel: menu por grupos no celular, seções do Dashboard, busca de produtos, atalhos das Configurações e falha em Pedidos
const { chromium } = require('playwright')
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
let t = 0, f = 0
const ok = (n, c, x) => { t++; if (!c) f++; console.log((c ? 'ok ' : 'FALHA ') + n + (c || x === undefined ? '' : ' -> ' + x)) }
;(async () => {
  const br = await chromium.launch(); const errs = []
  const nova = async (w, h, quem) => {
    const c = await br.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message))
    await p.goto(B + '/painel'); await p.waitForSelector('text=Modo demonstração'); await p.click(`button:has-text("${quem}")`); await p.waitForTimeout(900); return p
  }
  const ir = async (p, r) => { await p.goto(B + r); await p.waitForTimeout(1200) }
  let p = await nova(390, 780, 'Ana')
  await ir(p, '/painel/dashboard')
  const alt = await p.evaluate(() => document.documentElement.scrollHeight)
  ok('R01 celular: Dashboard cabe em até 3 telas', alt <= 780 * 3, alt)
  const est = p.getByRole('button', { name: /^Estoque/ })
  ok('R02 seções começam fechadas no celular', (await est.getAttribute('aria-expanded')) === 'false' && (await p.getByText('Estoque atual').count()) === 0)
  await est.click(); ok('R03 tocar abre a seção', await p.getByText('Estoque atual').isVisible())
  await p.reload(); await p.waitForTimeout(1200); ok('R04 lembra a seção aberta', await p.getByText('Estoque atual').isVisible())
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(500)
  const destinos = await p.getByRole('dialog').locator('a').evaluateAll((l) => l.map((a) => a.getAttribute('href')))
  let ruins = []
  for (const d of destinos) { await ir(p, d); const r = await p.evaluate(() => ({ h: !!document.querySelector('h1'), w: document.documentElement.scrollWidth })); if (!r.h || r.w > 390) ruins.push(d + ' ' + JSON.stringify(r)) }
  ok('R05 menu leva a todas as telas, sem rolagem lateral', destinos.length >= 17 && ruins.length === 0, destinos.length + ' ' + ruins.join(' | '))
  await ir(p, '/painel/produtos')
  const cartoes = p.locator('button:has-text("Custo R$")'), todos = await cartoes.count()
  await p.getByLabel('Buscar produto').fill('colageno'); await p.waitForTimeout(200)
  ok('R06 busca sem acento acha "Colágeno"', (await cartoes.count()) >= 1 && (await cartoes.count()) < todos && /Colágeno/.test(await cartoes.first().innerText()))
  await p.getByLabel('Buscar produto').fill('zzz'); await p.getByRole('button', { name: 'Limpar busca' }).click(); ok('R07 limpar busca volta tudo', (await cartoes.count()) === todos)
  await ir(p, '/painel/config')
  ok('R08 sem mudança, sem aviso', (await p.getByText('Há mudanças não salvas').count()) === 0)
  await p.locator('#cfg-loja input').first().fill('Loja Teste'); await p.waitForTimeout(200)
  ok('R09 salvar fica à vista ao mudar', await p.getByRole('button', { name: 'Salvar configurações' }).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e }))
  await p.getByRole('button', { name: 'Salvar configurações' }).click(); await p.waitForTimeout(600)
  await p.reload(); await p.waitForTimeout(1200)
  ok('R10 salvou e o aviso sumiu', (await p.locator('#cfg-loja input').first().inputValue()) === 'Loja Teste' && (await p.getByText('Há mudanças não salvas').count()) === 0)
  await p.getByRole('navigation', { name: 'Ir para' }).getByRole('button', { name: 'Frete' }).click(); await p.waitForTimeout(1000)
  ok('R11 atalho leva ao Frete', await p.locator('#cfg-frete').evaluate((e) => Math.abs(e.getBoundingClientRect().top) < 60))
  // pedidos: falha não pode parecer lista vazia
  await ir(p, '/painel/dashboard')
  const spa = async (r) => { await p.evaluate((x) => { history.pushState({}, '', x); dispatchEvent(new PopStateEvent('popstate')) }, r); await p.waitForTimeout(900) }
  await p.evaluate(async () => {
    for (const u of performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.startsWith(location.origin) && /\.js$/.test(n)))
      for (const v of Object.values(await import(u))) if (v && typeof v === 'object' && v.arremates && v.listOrders) { window.__api = v; window.__l = v.listOrders; v.listOrders = () => Promise.reject(new Error('x')); return }
  })
  await spa('/painel/pedidos')
  ok('R15 pedidos: falha avisa em vez de mostrar lista vazia', (await p.getByText('Não foi possível carregar os pedidos.').count()) === 1 && (await p.getByText('Nenhum pedido').count()) === 0)
  await p.evaluate(() => { window.__api.listOrders = window.__l }); await p.getByRole('button', { name: 'Tentar de novo' }).click(); await p.waitForTimeout(700)
  ok('R16 "Tentar de novo" traz os pedidos', (await p.getByRole('heading', { name: 'Pedidos' }).count()) === 1 && (await p.getByText('Não foi possível').count()) === 0)
  await p.context().close()
  p = await nova(390, 780, 'Bruno'); await ir(p, '/painel/pedidos')
  ok('R12 vendedora: Dinâmicas na barra, sem Menu', (await p.locator('.bottom-bar a[href="/painel/arremates"]').count()) === 1 && (await p.getByRole('button', { name: 'Menu', exact: true }).count()) === 0)
  await p.context().close()
  p = await nova(1280, 850, 'Ana'); await ir(p, '/painel/dashboard')
  ok('R13 computador: seções abertas', await p.getByText('Estoque atual').isVisible())
  ok('R14 computador: grupos no menu lateral', (await p.locator('aside [role=group]').count()) === 4)
  ok('sem erros de página', errs.length === 0, errs.join(' | '))
  console.log(`TOTAL ${t - f}/${t}`); await br.close(); process.exit(f ? 1 : 0)
})().catch((e) => { console.log('ERRO', e.message); process.exit(1) })
