// Teste de navegador (Playwright), modo demonstração: temporizador da dinâmica (Ações no grupo). Veja tests/e2e/README.md.
// Usa o relógio falso do Playwright para "passar" os minutos sem esperar.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium } = require('playwright')
const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])

;(async () => {
  const br = await chromium.launch()
  try {
    const c = await br.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' }); const p = await c.newPage()
    const erros = []; p.on('pageerror', (e) => erros.push(e.message.slice(0, 140)))
    await p.clock.install({ time: new Date('2026-12-04T19:00:00-03:00') })
    await p.goto(B + '/painel'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('text=Modo demonstração')
    await p.click('button:has-text("Ana")'); await p.waitForTimeout(800)
    await p.goto(B + '/painel/arremates?aba=dinamicas'); await p.waitForSelector('#t-din')

    // nova dinâmica com 10 minutos
    await p.getByRole('button', { name: 'Nova' }).click()
    await p.getByLabel('Nome').fill('Relâmpago QA')
    ok('formulário tem o temporizador', await p.getByLabel('Temporizador').isVisible())
    await p.getByLabel('Temporizador').selectOption('10')
    await p.getByRole('button', { name: 'Salvar', exact: true }).click(); await p.waitForTimeout(800)
    const timer = p.getByRole('timer')
    ok('contagem aparece no topo', await timer.isVisible().catch(() => false))
    ok('contagem começa em ~10 minutos', /^(10:00|9:5\d)$/.test((await timer.innerText()).trim()), await timer.innerText())
    ok('lista mostra "até 19:10"', /até\s*19:10/.test(await p.locator('main').innerText()))
    await p.screenshot({ path: E2E_OUT + 'acoes-temporizador-ativo.png' })

    // horário que já passou é recusado
    await p.getByRole('button', { name: 'Editar Relâmpago QA' }).click()
    ok('edição oferece manter o horário', /Manter: termina às 19:10/.test(await p.getByLabel('Temporizador').innerText()))
    await p.getByLabel('Temporizador').selectOption('hora'); await p.getByLabel('Termina às', { exact: true }).fill('18:00')
    await p.getByRole('button', { name: 'Salvar', exact: true }).click(); await p.waitForTimeout(500)
    ok('horário passado: avisa', await p.getByText('Esse horário já passou').first().isVisible().catch(() => false))
    await p.getByRole('button', { name: 'Cancelar' }).click()

    // passa o tempo
    await p.clock.fastForward('10:05'); await p.waitForTimeout(3000)
    ok('ao zerar, a dinâmica fica encerrada', await p.getByText('Encerrada', { exact: true }).first().isVisible().catch(() => false))
    ok('contagem some depois de encerrar', (await p.getByRole('timer').count()) === 0)
    await p.getByRole('tab', { name: 'Lançar' }).click(); await p.waitForTimeout(800)   // sem recarregar: no modo demonstração os dados ficam na memória
    ok('Lançar avisa que não aceita pedidos novos', /não aceita pedidos novos/.test(await p.locator('main').innerText()))
    await p.screenshot({ path: E2E_OUT + 'acoes-temporizador-fim.png' })
    ok('nenhum erro de página', erros.length === 0, erros.join(' | '))
    await c.close()
  } catch (e) { console.log('ERRO', e.message) }
  await br.close()
  for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length
  console.log(`TOTAL ${R.length - f}/${R.length}`)
  process.exit(f ? 1 : 0)
})()
