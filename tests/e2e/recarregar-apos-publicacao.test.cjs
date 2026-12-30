// Teste de navegador (Playwright), modo demonstração. Veja tests/e2e/README.md.
// Simula uma publicação nova com o painel aberto: o arquivo da próxima tela some (404), como acontece quando a
// versão antiga sai do ar. Esperado: a página recarrega sozinha uma vez e a tela abre, sem "Algo deu errado".
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium } = require('playwright')
const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])
;(async () => {
  const br = await chromium.launch(); const c = await br.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' /* sem o cache do app (1ª visita ou cache limpo) */ }); const p = await c.newPage()
  const baixados = new Set(); p.on('response', (r) => { if (/\/assets\/.*\.js$/.test(r.url())) baixados.add(r.url()) })
  await p.goto(B + '/painel'); await p.waitForSelector('text=Modo demonstração'); await p.click('button:has-text("Ana")'); await p.waitForTimeout(1500)
  await p.goto(B + '/painel/pedidos'); await p.waitForTimeout(2000)
  // a partir daqui, o primeiro arquivo .js ainda não baixado falha (é o da próxima tela)
  let derrubado = null, cargas = 0
  await c.route('**/assets/*.js', (r) => {
    const u = r.request().url()
    if (!derrubado && !baixados.has(u)) { derrubado = u; return r.fulfill({ status: 404, body: 'não existe mais' }) }
    return r.continue()
  })
  p.on('load', () => cargas++)
  await p.locator('a[href="/painel/relatorios"]').first().click()
  await p.waitForTimeout(5000)
  const texto = (await p.locator('body').innerText()).replace(/\s+/g, ' ')
  ok('R01 o arquivo da tela nova falhou (simulação)', !!derrubado, (derrubado || '').split('/').pop())
  ok('R02 a página recarregou sozinha', cargas >= 1, `${cargas} recarga(s)`)
  ok('R03 a tela de relatórios abriu (sem "Algo deu errado")', !/Algo deu errado/.test(texto) && /Relat/i.test(texto) && /\/painel\/relatorios/.test(p.url()), texto.slice(0, 90))
  await br.close()
  for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length
  console.log(`TOTAL ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0)
})()
