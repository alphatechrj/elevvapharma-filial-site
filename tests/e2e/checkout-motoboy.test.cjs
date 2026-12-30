// Teste de navegador (Playwright), modo demonstração: valor do motoboy do checkout até a tela final e o painel. Veja tests/e2e/README.md.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium } = require('playwright'); const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])
const json = (o, status = 200) => (r) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) })
const limpo = (s) => s.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ')
const num = (s) => Number(s.replace(/\./g, '').replace(',', '.'))
const reais = (s, re) => { const m = limpo(s).match(re); return m ? num(m[1]) : NaN }
const igual = (a, b) => Math.abs(a - b) < 0.011
;(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); const p = await ctx.newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|net::ERR/.test(m.text())) errs.push(m.text()) })
  p.on('dialog', (d) => d.accept())
  await ctx.route('**/viacep.com.br/**', json({ cep: '20040-020', logradouro: 'Rua da Assembleia', bairro: 'Centro', localidade: 'Rio de Janeiro', uf: 'RJ' }))
  await ctx.route('**/brasilapi.com.br/**', json({ cep: '20040020', city: 'Rio de Janeiro', state: 'RJ', location: { coordinates: { latitude: -22.9035, longitude: -43.1729 } } }))
  await ctx.route('**/nominatim.openstreetmap.org/**', json([]))
  try {
    // taxas de parcelamento, para conferir a simulação com a entrega dentro
    await p.goto(B + '/painel'); await p.waitForSelector('text=Modo demonstração'); await p.click('button:has-text("Ana")'); await p.waitForTimeout(800)
    await p.goto(B + '/painel/config'); await p.getByLabel('Infinity 1x (%)').fill('5'); await p.getByLabel('Infinity 2x (%)').fill('6'); await p.getByLabel('Infinity 3x (%)').fill('8')
    await p.getByRole('button', { name: 'Salvar taxas de parcelamento' }).click(); await p.waitForSelector('text=Última atualização')
    const prod = await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('elevva-demo-v3')).products.find((y) => y.estoque > 0 && !y.oferta_progressiva); return { id: x.id, preco: x.preco_venda } })
    await p.evaluate((id) => localStorage.setItem('nexus-cart', JSON.stringify({ state: { lines: [{ product_id: id, qtd: 1 }] }, version: 0 })), prod.id)

    await p.goto(B + '/checkout'); await p.getByLabel('Telefone (WhatsApp)').fill('21987654321'); await p.waitForTimeout(600)
    await p.getByLabel('Nome completo').fill('Cliente Teste QA'); await p.getByLabel('CEP').fill('20040020')
    await p.getByText('Motoboy disponível na sua região').waitFor({ timeout: 15000 })
    await p.locator('label:has-text("Número") input').fill('100'); await p.waitForTimeout(2500)
    for (let i = 0; i < 8; i++) { const b = p.getByRole('button', { name: /^(Próximo|Pular|Pronto)/ }).first(); if (await b.count() && await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await p.waitForTimeout(400) } else break }
    const linhaMoto = p.locator('span:text-is("Entrega por motoboy")').locator('..')
    const moto = reais(await linhaMoto.innerText(), /R\$ ([\d.,]+)/)
    ok('M01 checkout: motoboy com valor, a partir de R$ 10,00', moto >= 10 && moto < 15, String(moto))
    ok('M02 checkout: não fala em valor estimado', !/estimad/i.test(await p.locator('main').innerText()))
    const tela = async () => limpo(await p.locator('main').innerText())
    const pix = reais(await tela(), /Total no Pix R\$ ([\d.,]+)/)
    ok('M03 total no Pix = produto + motoboy', igual(pix, prod.preco + moto), `${pix} x ${prod.preco} + ${moto}`)
    await p.getByRole('button', { name: /Cartão de crédito/ }).click()
    const op3 = p.getByRole('radiogroup', { name: 'Parcelas no cartão' }).getByRole('radio', { name: /^3x/ }); await op3.click(); await p.waitForTimeout(300)
    const total3 = reais(await op3.innerText(), /total R\$ ([\d.,]+)/)
    ok('M04 simulação em 3x inclui o motoboy e a taxa', Math.abs(total3 - (prod.preco + moto) / 0.92) < 0.05, `${total3} x ${((prod.preco + moto) / 0.92).toFixed(2)}`)
    ok('M05 resumo: total do cartão com a entrega', igual(reais(await tela(), /Total no cartão R\$ ([\d.,]+)/), total3) && /a entrega/.test(await tela()) && !/estimad/i.test(await tela()))
    await linhaMoto.scrollIntoViewIfNeeded(); await p.screenshot({ path: E2E_OUT + 'checkout-motoboy.png', fullPage: true })

    await p.getByRole('button', { name: /Finalizar pedido/ }).last().click(); await p.waitForURL(/\/pedido\//, { timeout: 15000 }); await p.waitForTimeout(1200)
    const detalhes = p.getByRole('button', { name: /itens?.*R\$/ }).first(); if (await detalhes.count()) { await detalhes.click(); await p.waitForTimeout(500) }
    ok('M06 tela final: total com a entrega', igual(reais(await p.locator('body').innerText(), /Total com a entrega R\$ ([\d.,]+)/), prod.preco + moto), limpo(await p.locator('body').innerText()).slice(0, 400))
    ok('M06b tela final: não fala em valor estimado', !/estimad/i.test(await p.locator('body').innerText()))
    await p.screenshot({ path: E2E_OUT + 'motoboy-tela-final.png', fullPage: true })

    // painel: o pedido guarda a cotação e o total do servidor continua só com os produtos
    const ped = await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('elevva-demo-v3')).orders[0]; return { id: o.id, total: o.total, entrega: o.entrega } })
    ok('M07 o total gravado no pedido não muda (motoboy fica fora do caixa)', ped.entrega === 'motoboy' && igual(ped.total, prod.preco), JSON.stringify(ped))
    ok('M08 nenhum erro no console', errs.length === 0, errs.join(' | '))
  } catch (e) { console.log('ERRO', e.message); await p.screenshot({ path: E2E_OUT + 'checkout-motoboy-erro.png', fullPage: true }).catch(() => {}) }
  await br.close(); for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length; console.log(`TOTAL ${R.length - f}/${R.length}`); process.exit(f || !R.length ? 1 : 0)
})()
