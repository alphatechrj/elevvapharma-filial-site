// Teste de navegador (Playwright), modo demonstração: salto 3D dos três primeiros produtos da vitrine.
// Dá aos primeiros produtos da demonstração fotos com recorte (src/lib/recortes.ts) e entrega uma foto de mentira no lugar delas.
// FOTOS=pasta (opcional): usa os arquivos <id> dessa pasta, para conferir com as fotos reais. Veja tests/e2e/README.md.
const fs = require('fs'), path = require('path')
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; fs.mkdirSync(E2E_OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium } = require('playwright')
const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])
const IDS = Object.fromEntries([...fs.readFileSync(path.join(__dirname, '../../src/lib/recortes.ts'), 'utf8').matchAll(/'([0-9a-f-]{36})': '([\w-]+)'/g)].map((m) => [m[2], m[1]]))
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#3a105e"/><rect x="485" y="174" width="233" height="544" rx="30" fill="#fff"/></svg>'

const KEY = 'elevva-demo-v3'; let dados, ordem
/** Pega uma vez os dados da demonstração (gravados ao zerar a demonstração no painel) e a ordem da vitrine. */
async function preparar(br) {
  const p = await (await br.newContext({ locale: 'pt-BR' })).newPage()
  await p.goto(B + '/'); await p.waitForSelector('#catalogo article')
  ordem = await p.evaluate(() => [...document.querySelectorAll('#catalogo article')].map((a) => a.querySelector('a[href^="/p/"]').getAttribute('href').slice(3)))
  await p.goto(B + '/painel'); await p.waitForSelector('text=Modo demonstração'); await p.click('button:has-text("Ana")'); await p.waitForTimeout(800)
  await p.goto(B + '/painel/config'); p.on('dialog', (d) => d.accept()); await p.getByRole('button', { name: 'Zerar demonstração' }).click()
  await p.waitForFunction((k) => localStorage.getItem(k), KEY, { timeout: 8000 }); await p.waitForLoadState(); dados = await p.evaluate((k) => localStorage.getItem(k), KEY); await p.context().close()
}
const comFotos = (urls) => { const d = JSON.parse(dados); urls.forEach((u, i) => { d.products.find((x) => x.slug === ordem[i]).images = u ? [{ id: 'f' + i, url: u, ordem: 0 }] : [] }); return d }

async function abrir(br, { w = 390, h = 844, fotos = ['tg-15', 'lipoless-15', 'gluconex-15'], reduzir = false } = {}) {
  const c = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: process.env.FOTOS ? 2 : 1, isMobile: w < 700, hasTouch: w < 700, locale: 'pt-BR', reducedMotion: reduzir ? 'reduce' : 'no-preference', serviceWorkers: 'block' })
  const p = await c.newPage(); p.erros = []; p.on('pageerror', (e) => p.erros.push(e.message))
  await p.route('**/api/storage/*', (r) => { const id = r.request().url().split('/').pop(); const f = process.env.FOTOS && path.join(process.env.FOTOS, id); return f && fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'image/jpeg' }) : r.fulfill({ body: SVG, contentType: 'image/svg+xml' }) })
  await p.addInitScript(([k, d]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, d) }, [KEY, JSON.stringify(comFotos(fotos.map((f) => f && 'https://foto.teste/api/storage/' + (IDS[f] || f))))])
  await p.goto(B + '/'); await p.waitForSelector('#catalogo article')
  return p
}
const medir = (p) => p.evaluate(() => [...document.querySelectorAll('#catalogo article')].slice(0, 3).map((a) => { const i = a.querySelector('[data-frasco] img'); const c = a.getBoundingClientRect(), f = i?.getBoundingClientRect(); return { topo: Math.round(c.top), base: Math.round(c.bottom), esq: Math.round(c.left), visto: !!f?.width, sai: f?.width ? Math.round(c.top - f.top) : null, frascoTopo: f?.width ? f.top : null, saltou: !!a.querySelector('.saltou'), anim: i ? getComputedStyle(i).animationName : null } }))

;(async () => {
  const br = await chromium.launch()
  try {
    ok('S00 lista de recortes tem os arquivos', Object.keys(IDS).length === 10 && Object.keys(IDS).every((n) => fs.existsSync(path.join(__dirname, '../../public/recortes', n + '.webp'))))
    await preparar(br)
    await Promise.all([
      (async () => {
        const p = await abrir(br); await p.waitForSelector('.saltou img')
        // começo do salto: o recorte fica exatamente em cima do frasco da foto (x 460–740 e base em y 718, na foto de 1200×900)
        const ini = await p.evaluate(() => { const i = document.querySelector('[data-frasco] img'), f = i.closest('[data-frasco]').getBoundingClientRect(); const a = i.getAnimations()[0]; a.pause(); a.currentTime = 0; const r = i.getBoundingClientRect(); const s = { l: (r.left - f.left) / f.width * 1200, w: r.width / f.width * 1200, t: (r.top - f.top) / f.height * 900 }; a.play(); return s })
        ok('S01 começa em cima do frasco da foto', Math.abs(ini.l - 460) < 6 && Math.abs(ini.w - 280) < 6 && Math.abs(ini.t - 150) < 6, JSON.stringify(ini))
        await p.waitForTimeout(2600); const m = await medir(p); await p.screenshot({ path: E2E_OUT + 'salto-celular.png' })
        ok('S02 os três primeiros saltam para fora do card', m.every((x) => x.saltou && x.sai >= 10), JSON.stringify(m))
        ok('S03 o 2º e o 3º continuam alinhados', m[1].topo === m[2].topo && m[1].base === m[2].base, JSON.stringify(m))
        ok('S04 a tampa do 1º não cobre as categorias', m[0].frascoTopo >= await p.evaluate(() => document.querySelector('#categorias').getBoundingClientRect().bottom), String(m[0].frascoTopo))
        ok('S05 os cards não se sobrepõem', m[1].topo > m[0].base)
        ok('S05b o nome começa abaixo da foto', await p.evaluate(() => [...document.querySelectorAll('#catalogo article')].slice(1, 5).every((a) => a.querySelector('button').getBoundingClientRect().bottom <= a.querySelector('a[href^="/p/"]').getBoundingClientRect().top + 1)))
        ok('S06 sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        ok('S07 só três frascos na loja', await p.locator('[data-frasco]').count() === 3)
        ok('S08 enfeite fora do leitor de tela', await p.locator('[data-frasco][aria-hidden=true]').count() === 3)
        const caixa = await p.locator('[data-frasco]').first().boundingBox(); await p.mouse.click(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2); await p.waitForTimeout(500)
        ok('S09 tocar no frasco abre os detalhes', await p.locator('[role=dialog]').isVisible()); await p.keyboard.press('Escape'); await p.waitForTimeout(500)
        await p.locator('#catalogo article button[aria-label^="Adicionar"]').first().click(); await p.waitForTimeout(1400)
        ok('S10 adicionar à sacola continua funcionando', /1 item/.test(await p.locator('header [role=status]').textContent()))
        await p.locator('main input[type=search]').fill('a'); await p.waitForTimeout(400)
        ok('S11 na busca não há salto', await p.locator('[data-frasco]').count() === 0); ok('S12 sem erro na página', p.erros.length === 0, p.erros.join(' | ')); await p.context().close()
      })(),
      (async () => { const p = await abrir(br, { reduzir: true }); await p.waitForSelector('.saltou img'); await p.waitForTimeout(500); const m = await medir(p)
        ok('S13 com "reduzir movimento", já aparece fora do card e sem animação', m.every((x) => x.sai >= 10 && x.anim === 'none'), JSON.stringify(m)); await p.context().close() })(),
      (async () => { const p = await abrir(br, { fotos: ['11111111-2222-3333-4444-555555555555', 'lipoless-15', null] }); await p.waitForTimeout(2200); const m = await medir(p)
        ok('S14 foto sem recorte (trocada no painel): card normal; o vizinho salta e a linha continua alinhada', !m[0].visto && m[1].sai >= 10 && !m[2].visto && m[1].topo === m[2].topo, JSON.stringify(m)); await p.context().close() })(),
      ...[[320, 640], [768, 1024], [1280, 900]].map(async ([w, h]) => { const p = await abrir(br, { w, h }); await p.waitForTimeout(2800); await p.screenshot({ path: `${E2E_OUT}salto-${w}.png` }); const m = await medir(p)
        const linhas = Object.values(Object.groupBy(m, (x) => String(Math.round(x.topo / 60))))
        ok(`S15 ${w}px: alinhado, sem rolagem lateral e saltando`, m[0].sai >= 8 && linhas.every((l) => l.every((x) => x.topo === l[0].topo)) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), JSON.stringify(m)); await p.context().close() }),
    ])
  } catch (e) { ok('execução', false, e.message.slice(0, 300)) }
  await br.close()
  R.sort((a, b) => a[1].localeCompare(b[1])).forEach((r) => console.log(...r)); const f = R.filter((r) => r[0] === 'FALHA').length
  console.log(`TOTAL ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0)
})()
