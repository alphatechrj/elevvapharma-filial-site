// Teste de navegador (Playwright), modo demonstração, iPhone: a janela do "Novo ciclo" abre por inteiro na tela. Veja tests/e2e/README.md.
// Obs.: o defeito original (janela presa dentro do quadro com efeito de vidro) só aparece no Safari; aqui o Chromium confere o resto.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium, devices } = require('playwright')
const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])

;(async () => {
  const br = await chromium.launch()
  try {
    const c = await br.newContext({ ...devices['iPhone 13'], locale: 'pt-BR' }); const p = await c.newPage()
    const erros = []; p.on('pageerror', (e) => erros.push(e.message.slice(0, 140)))
    await p.goto(B + '/painel'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('text=Modo demonstração')
    await p.click('button:has-text("Ana")'); await p.waitForTimeout(800)
    await p.goto(B + '/painel/config'); await p.getByRole('button', { name: 'Começar novo ciclo…' }).click()
    const dlg = p.getByRole('dialog', { name: 'Começar um novo ciclo?' })
    await dlg.waitFor(); await p.waitForTimeout(600)
    const caixa = await dlg.boundingBox(), vp = p.viewportSize()
    ok('janela ocupa a tela inteira', !!caixa && caixa.y <= 1 && caixa.height >= vp.height - 2, JSON.stringify(caixa))
    ok('lista do que será apagado aparece', await dlg.getByText('Pedidos do site').isVisible())
    const campo = dlg.getByLabel('Digite NOVO CICLO')
    await campo.scrollIntoViewIfNeeded()
    ok('campo da frase visível', await campo.isVisible())
    const botao = dlg.getByRole('button', { name: 'Apagar e zerar' })
    ok('botão desativado sem a frase', await botao.isDisabled())
    await campo.fill('novo ciclo')
    await botao.scrollIntoViewIfNeeded()
    const bb = await botao.boundingBox()
    ok('botão de confirmar dentro da tela', !!bb && bb.y >= 0 && bb.y + bb.height <= vp.height, JSON.stringify(bb))
    ok('botão ativa com a frase', await botao.isEnabled())
    await p.screenshot({ path: E2E_OUT + 'novo-ciclo-celular.png' })
    await botao.click(); await p.waitForTimeout(600)
    ok('demonstração não apaga e avisa', /Zerar demonstração/.test(await p.locator('body').innerText()))
    ok('nenhum erro de página', erros.length === 0, erros.join(' | '))
    await c.close()
  } catch (e) { console.log('ERRO', e.message) }
  await br.close()
  for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length
  console.log(`TOTAL ${R.length - f}/${R.length}`)
  process.exit(f ? 1 : 0)
})()
