// Barra de baixo do painel: no mesmo lugar em todas as telas e ao rolar. Simula o iPhone com app instalado medindo a tela 47 px a menos.
const { chromium } = require('playwright')
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
let t = 0, f = 0
const ok = (n, c, x) => { t++; if (!c) f++; console.log((c ? 'OK ' : 'FALHA ') + n + (c || x === undefined ? '' : ' -> ' + x)) }
;(async () => {
  const br = await chromium.launch(); const errs = []
  const c = await br.newContext({ viewport: { width: 390, height: 797 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await c.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
  const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(B + '/painel'); await p.waitForSelector('text=Modo demonstração'); await p.click('button:has-text("Ana")'); await p.waitForTimeout(1500)
  ok('B01 usa a altura do aparelho', (await p.evaluate(() => document.documentElement.style.getPropertyValue('--app-h'))) === '844px')
  const barra = () => p.locator('.bottom-bar').evaluate((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.top)}-${Math.round(r.bottom)}` })
  const vistos = new Set(), curtas = []
  for (const nome of ['Pedidos', 'Novo', 'Links', 'Início']) {
    await p.locator('.bottom-bar').getByRole('link', { name: nome }).click(); await p.waitForTimeout(900); vistos.add(await barra())
    // em tela curta, o conteúdo precisa ter a altura do aparelho: é o que faz o iOS usar a tela inteira
    if (await p.evaluate(() => document.querySelector('.app-shell').getBoundingClientRect().height < 844)) curtas.push(nome)
  }
  ok('B02 barra no mesmo lugar em todas as telas', vistos.size === 1, [...vistos].join(' | ')); ok('B03 telas curtas ocupam o aparelho inteiro', curtas.length === 0, curtas.join())
  for (const y of [300, 900, 200, 5000]) { await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(350); vistos.add(await barra()) }
  ok('B04 não se esconde nem se move ao rolar', vistos.size === 1, [...vistos].join(' | '))
  ok('B05 o fim da página não fica atrás da barra', await p.evaluate(() => { scrollTo(0, 99999); const s = [...document.querySelectorAll('main section')].pop().getBoundingClientRect(); return s.bottom <= document.querySelector('.bottom-bar').getBoundingClientRect().top }))
  ok('B06 sem rolagem lateral e sem erros', (await p.evaluate(() => document.documentElement.scrollWidth)) <= 390 && errs.length === 0, errs.join(' | '))
  console.log(`TOTAL ${t - f}/${t}`); await br.close(); process.exit(f ? 1 : 0)
})().catch((e) => { console.log('ERRO', e.message); process.exit(1) })
