// Centros de envio: recalcular o ponto do mapa pelo CEP com um toque (salvar com o mesmo CEP mantinha o ponto antigo).
const { chromium } = require('playwright')
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
let t = 0, f = 0
const ok = (n, c, x) => { t++; if (!c) f++; console.log((c ? 'OK ' : 'FALHA ') + n + (c || x === undefined ? '' : ' -> ' + x)) }
;(async () => {
  const br = await chromium.launch(); const errs = []
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(B + '/painel'); await p.waitForSelector('text=Modo demonstração'); await p.click('button:has-text("Ana")'); await p.waitForTimeout(1200)
  await p.goto(B + '/painel/centros'); const botoes = p.getByRole('button', { name: 'Recalcular ponto pelo CEP' }); await botoes.first().waitFor()
  ok('C01 cada centro tem o botão', (await botoes.count()) >= 1)
  const mapa = p.getByRole('link', { name: 'Conferir o ponto no mapa' }).first()
  ok('C02 link abre o ponto guardado', /google\.com\/maps\?q=-?\d+\.\d+,-?\d+\.\d+/.test(await mapa.getAttribute('href')), await mapa.getAttribute('href'))
  await botoes.first().tap()
  ok('C03 avisa que recalculou', await p.getByText(/Ponto de .+ recalculado pelo CEP/).waitFor({ timeout: 4000 }).then(() => true, () => false))
  ok('C04 sem rolagem lateral e sem erros', (await p.evaluate(() => document.documentElement.scrollWidth)) <= 390 && !errs.length, errs.join(' | '))
  if (process.env.E2E_OUT) await p.screenshot({ path: process.env.E2E_OUT + '/centros.png' })
  console.log(`TOTAL ${t - f}/${t}`); await br.close(); process.exit(f ? 1 : 0)
})().catch((e) => { console.log('ERRO', e.message); process.exit(1) })
