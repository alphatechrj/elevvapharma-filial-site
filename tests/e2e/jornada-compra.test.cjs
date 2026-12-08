// Teste de navegador (Playwright), modo demonstração. Veja tests/e2e/README.md.
// Jornada de compra no celular e no computador: início → catálogo → produto → carrinho → frete → checkout, parando ANTES do pagamento.
// Também confere: imagens com resposta 200, nenhum erro no console e nenhum link interno quebrado.
// Nada de API real: CEP é simulado e qualquer chamada a transportadora, Uber/99 ou pagamento é bloqueada e conta como falha.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium, devices } = require('playwright')
const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])
const RUIDO = /fonts\.g/i
const PROIBIDO = /superfrete|melhorenvio|uber|99app|99pop|mercadopago|pagar\.me|pagseguro|stripe|asaas|efipay|gerencianet|openpix|woovi/i

async function jornada(br, rotulo, opcoesCtx) {
  const c = await br.newContext(opcoesCtx); const p = await c.newPage()
  const erros = [], imagens = [], proibidas = []
  p.on('pageerror', (e) => erros.push('PAGEERROR ' + e.message.slice(0, 140)))
  p.on('console', (m) => { if (m.type() === 'error' && !RUIDO.test(m.text())) erros.push(m.text().slice(0, 140)) })
  p.on('response', (r) => { if (r.request().resourceType() === 'image') imagens.push([r.status(), r.url()]) })
  p.on('requestfailed', (q) => { if (q.resourceType() === 'image') imagens.push([0, q.url() + ' (' + (q.failure()?.errorText || '') + ')']) })
  await p.route(PROIBIDO, (r) => { proibidas.push(r.request().url()); return r.abort() })
  await p.route('**/viacep.com.br/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ cep: '01001-000', logradouro: 'Praça da Sé', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP', ibge: '3550308' }) }))
  await p.route('**/nominatim.openstreetmap.org/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ lat: '-23.5505', lon: '-46.6333', display_name: 'Sé, São Paulo, SP' }]) }))
  await p.route('**/photon.komoot.io/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ features: [{ geometry: { coordinates: [-46.6333, -23.5505] }, properties: { state: 'São Paulo' } }] }) }))
  await p.route('**/brasilapi.com.br/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ cep: '01001000', street: 'Praça da Sé', neighborhood: 'Sé', city: 'São Paulo', state: 'SP' }) }))
  const links = new Set()
  const juntarLinks = async () => { for (const h of await p.$$eval('a[href^="/"]', (as) => as.map((a) => a.getAttribute('href')))) links.add(h.split('#')[0]) }

  // 1) início
  await p.goto(B + '/'); await p.waitForSelector('a[href^="/p/"]', { timeout: 10000 }).catch(() => {})
  ok(`${rotulo} 01 início mostra produtos`, (await p.locator('a[href^="/p/"]').count()) > 0)
  await juntarLinks()
  // 2) catálogo (categoria)
  const cat = await p.locator('a[href^="/c/"]').first().getAttribute('href').catch(() => null)
  if (cat) { await p.goto(B + cat); await p.waitForTimeout(700); ok(`${rotulo} 02 catálogo da categoria abre`, new URL(p.url()).pathname === cat && (await p.locator('a[href^="/p/"]').count()) > 0, cat); await juntarLinks() }
  else ok(`${rotulo} 02 existe link de categoria`, false)
  // 3) produto
  const prod = await p.locator('a[href^="/p/"]').first().getAttribute('href')
  await p.goto(B + prod); await p.waitForTimeout(1200)
  ok(`${rotulo} 03 produto abre`, (await p.locator('h1').count()) >= 1 && !/Produto não encontrado/.test(await p.locator('body').innerText()), prod)
  const quebradas = await p.$$eval('img', (is) => is.filter((i) => i.complete && i.currentSrc && i.naturalWidth === 0).map((i) => i.currentSrc))
  ok(`${rotulo} 04 imagens do produto carregaram`, quebradas.length === 0, quebradas.join(' '))
  await juntarLinks()
  // 4) carrinho
  await p.getByRole('button', { name: /adicionar|carrinho|comprar/i }).first().click(); await p.waitForTimeout(500)
  await p.goto(B + '/carrinho'); await p.waitForTimeout(900)
  const tc = await p.locator('body').innerText()
  ok(`${rotulo} 05 carrinho tem o item e o total`, /R\$\s?\d/.test(tc) && !/carrinho (está )?vazio/i.test(tc))
  await juntarLinks()
  // 5) checkout + frete (para antes do pagamento)
  await p.goto(B + '/checkout'); await p.waitForTimeout(1200)
  await p.getByLabel('Telefone (WhatsApp)').fill('11987654321'); await p.waitForTimeout(600)
  await p.getByLabel('Nome completo').fill('Cliente Teste QA'); await p.getByLabel('CEP').fill('01001000'); await p.waitForTimeout(2500)
  await p.locator('label:has-text("Número") input').fill('100'); await p.waitForTimeout(2500)
  for (let i = 0; i < 8; i++) { const b = p.getByRole('button', { name: /^(Próximo|Pular|Pronto)/ }).first(); if (await b.count() && await b.isVisible().catch(() => false)) { await b.click().catch(() => {}); await p.waitForTimeout(400) } else break }
  ok(`${rotulo} 06 endereço preenchido pelo CEP`, (await p.getByLabel('Cidade / UF').inputValue()).includes('São Paulo'))
  const entregas = await p.locator('[role=radiogroup][aria-label="Opções de entrega"] [role=radio]').count()
  const textoEntrega = (await p.locator('main').innerText()).replace(/\s+/g, ' ')
  const motoboy = /Motoboy disponível/i.test(textoEntrega)
  ok(`${rotulo} 07 frete calculado (motoboy ou opções de entrega)`, motoboy || entregas > 0, motoboy ? 'motoboy' : entregas + ' opção(ões)')
  const fim = p.getByRole('button', { name: /Finalizar pedido/ }).last()
  ok(`${rotulo} 08 chegou ao botão de finalizar (não clicado)`, await fim.isVisible().catch(() => false))
  await p.screenshot({ path: E2E_OUT + `jornada-${rotulo}.png`, fullPage: true })

  // 6) links internos: cada um abre a própria página (rota desconhecida volta para o início) e não mostra "não encontrado"
  const ruins = []
  for (const h of links) {
    if (h.startsWith('/painel') || h.startsWith('/api')) continue
    const q = await c.newPage(); await q.goto(B + h); await q.waitForTimeout(500)
    const fim = new URL(q.url()).pathname, t = await q.locator('body').innerText()
    if ((h !== '/' && fim === '/' ) || /não encontrad/i.test(t)) ruins.push(h + ' → ' + fim)
    await q.close()
  }
  ok(`${rotulo} 09 links internos sem 404`, ruins.length === 0, `${links.size} links; ${ruins.join(', ')}`)
  const imgRuins = imagens.filter(([s]) => s !== 200 && s !== 304)
  ok(`${rotulo} 10 todas as imagens com resposta 200`, imgRuins.length === 0, `${imagens.length} imagens; ${imgRuins.map((x) => x.join(' ')).join(' | ')}`)
  ok(`${rotulo} 11 nenhuma chamada a frete/Uber/99/pagamento real`, proibidas.length === 0, proibidas.join(' '))
  ok(`${rotulo} 12 nenhum erro no console`, erros.length === 0, erros.join(' | '))
  await c.close()
}

;(async () => {
  const br = await chromium.launch()
  try {
    await jornada(br, 'celular', { ...devices['iPhone 13'], defaultBrowserType: undefined })
    await jornada(br, 'computador', { viewport: { width: 1366, height: 900 } })
  } catch (e) { console.log('ERRO', e.message) }
  await br.close()
  for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length
  console.log(`TOTAL ${R.length - f}/${R.length}`)
  process.exit(f ? 1 : 0)
})()
