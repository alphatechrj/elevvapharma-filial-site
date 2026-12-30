// Teste de navegador (Playwright), modo demonstração: o checkout pula sozinho só nos campos de tamanho certo. Veja tests/e2e/README.md.
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium, devices } = require('playwright'); const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])
const json = (o) => (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) })
;(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); const p = await ctx.newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  await ctx.route('**/viacep.com.br/**', (r) => json(/99999999/.test(r.request().url()) ? { erro: true } : { cep: '20040-020', logradouro: 'Rua da Assembleia', bairro: 'Centro', localidade: 'Rio de Janeiro', uf: 'RJ' })(r))
  await ctx.route('**/brasilapi.com.br/**', json({})); await ctx.route('**/nominatim.openstreetmap.org/**', json([]))
  const campo = () => p.evaluate(() => document.activeElement?.dataset?.ck ?? null)
  const abrir = async () => {
    await p.goto(B + '/checkout'); await p.locator('[data-ck="telefone"]').click(); await p.waitForTimeout(350)
  }
  const teclar = (t) => p.keyboard.type(t, { delay: 25 })
  try {
    await p.goto(B + '/'); await p.waitForSelector('a[href^="/p/"]')
    await p.getByRole('button', { name: /^Adicionar/ }).first().click(); await p.waitForTimeout(500)
    await abrir()
    await teclar('2198765432'); ok('A01 telefone com 10 números (falta 1): não pula', (await campo()) === 'telefone')
    await teclar('1'); ok('A02 celular completo: pula para o nome na hora', (await campo()) === 'nome')
    await teclar('Maria Teste da Silva'); await p.waitForTimeout(700)
    ok('A03 nome: nunca pula sozinho, e nada se perde', (await campo()) === 'nome' && (await p.locator('[data-ck="nome"]').inputValue()) === 'Maria Teste da Silva')
    await p.getByRole('button', { name: 'Próximo' }).click(); ok('A04 "Próximo" leva ao CEP', (await campo()) === 'cep')
    await teclar('2004002'); await p.waitForTimeout(400); ok('A05 CEP com 7 números: não pula', (await campo()) === 'cep')
    await teclar('0'); await p.waitForTimeout(700); ok('A06 CEP completo e encontrado: pula para o número', (await campo()) === 'numero')
    await teclar('100'); await p.waitForTimeout(300); ok('A07 número da casa: não pula sozinho', (await campo()) === 'numero')
    await p.keyboard.press('Enter'); ok('A08 depois do número, passa direto pela rua e pelo bairro que o CEP preencheu', (await campo()) === 'complemento', await campo())
    await teclar('Apto 12'); await p.waitForTimeout(300); ok('A09 complemento: não pula sozinho', (await campo()) === 'complemento')
    await p.keyboard.press('Enter'); await teclar('Em frente à praça'); ok('A10 referência: não pula sozinha', (await campo()) === 'referencia')
    // corrigir o telefone com o nome já preenchido
    await p.locator('[data-ck="telefone"]').click(); await p.keyboard.press('End'); await p.keyboard.press('Backspace'); await teclar('2'); await p.waitForTimeout(300)
    ok('A11 corrigir o telefone não tira a pessoa do campo', (await campo()) === 'telefone' && /4322$/.test(await p.locator('[data-ck="telefone"]').inputValue()))
    // CEP inexistente
    await abrir(); await teclar('21987654321'); await p.locator('[data-ck="cep"]').click(); await teclar('99999999'); await p.waitForTimeout(700)
    ok('A12 CEP que não existe: fica no campo para corrigir', (await campo()) === 'cep')
    // +55 digitado antes do DDD (91 começa com 9) e telefone fixo
    await abrir(); await teclar('55919876543'); ok('A13 com 55 na frente: espera o número inteiro', (await campo()) === 'telefone')
    await teclar('21'); ok('A14 e pula quando termina', (await campo()) === 'nome' && (await p.locator('[data-ck="telefone"]').inputValue()) === '(91) 98765-4321', await p.locator('[data-ck="telefone"]').inputValue())
    await abrir(); await teclar('2133334444'); await p.waitForTimeout(600); ok('A15 telefone fixo: não pula, e "Próximo" funciona', (await campo()) === 'telefone')
    await p.getByRole('button', { name: 'Próximo' }).click(); ok('A16 fixo + "Próximo": nome', (await campo()) === 'nome')
    // cliente reconhecido pelo telefone
    await p.evaluate(() => { const k = 'elevva-demo-v3', d = JSON.parse(localStorage.getItem(k))
      d.customers.push({ id: 'c-teste', nome: 'Joana Teste', telefone: '21912345678', cep: '20040020', logradouro: 'Rua da Assembleia', numero: '100', bairro: 'Centro', cidade: 'Rio de Janeiro', uf: 'RJ' }); localStorage.setItem(k, JSON.stringify(d)) })
    await abrir(); await teclar('21912345678'); await p.getByText('Olá de novo').waitFor({ timeout: 5000 }); await p.waitForTimeout(400)
    ok('A17 cliente reconhecido: os campos somem e a tela volta ao normal', (await p.locator('[data-ck="nome"]').count()) === 0 && (await p.evaluate(() => document.documentElement.dataset.kb ?? null)) === null)
    ok('A18 nenhum erro de página', errs.length === 0, errs.join(' | '))
  } catch (e) { console.log('ERRO', e.message) }
  await br.close(); for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length; console.log(`TOTAL ${R.length - f}/${R.length}`); process.exit(f || !R.length ? 1 : 0)
})()
