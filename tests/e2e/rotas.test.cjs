// Teste de navegador (Playwright), modo demonstração: a entrada única em /painel e os endereços antigos. Veja tests/e2e/README.md.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium } = require('playwright')
const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])
;(async () => {
  const br = await chromium.launch()
  const nova = async () => { const c = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await c.newPage(); p.erros = []; p.on('pageerror', (e) => p.erros.push(e.message)); return p }
  const caminho = (p) => p.url().replace(B, '')
  const entrada = (p) => p.getByRole('heading', { name: 'Painel da equipe' })
  const entrar = async (p, quem) => { await p.getByRole('button', { name: quem, exact: true }).click(); await p.locator('nav.bottom-bar').waitFor() }
  try {
    const p = await nova()
    for (const r of ['/sorteio', '/sorteios', '/lista', '/listamisteriosa', '/Sorteio!', '/lista-misteriosa']) {
      await p.goto(B + r + '?origem=zap'); await p.getByRole('button', { name: /Participar/ }).waitFor({ timeout: 8000 })
      ok(r + ' abre a lista misteriosa, sem perder o que vem depois do "?"', caminho(p) === '/lista-misteriosa?origem=zap', caminho(p))
    }
    for (const [r, alvo] of [['/login', '/painel'], ['/admin', '/painel'], ['/admin/x', '/painel'], ['/sorteio-admin', '/painel/lista-misteriosa'], ['/rifinha-admin', '/painel/rifinha']]) {
      await p.goto(B + r); await entrada(p).waitFor({ timeout: 8000 })
      ok(r + ' leva para ' + alvo + ' e pede o login', caminho(p) === alvo, caminho(p))
    }
    ok('a entrada tem o título do painel', (await p.title()).includes('Painel'), await p.title())
    // quem abre uma tela sem estar logado entra e continua nela
    await entrar(p, 'Ana'); await p.getByText('Reservados').first().waitFor()
    ok('ADM continua na tela que abriu (Rifinha), com o menu do painel', caminho(p) === '/painel/rifinha')
    ok('Rifinha sem rolagem lateral no celular', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await p.screenshot({ path: E2E_OUT + 'rotas-rifinha.png' })
    await p.goto(B + '/painel/lista-misteriosa'); await p.getByRole('heading', { name: 'Lista misteriosa', exact: true }).waitFor()
    ok('Lista misteriosa dentro do painel, com o menu', await p.locator('nav.bottom-bar').isVisible())
    await p.goto(B + '/painel'); await p.waitForURL('**/painel/dashboard'); ok('ADM já logada vai direto ao Início', true)
    // sair mostra a entrada; outra pessoa entra no mesmo aparelho e não vê tela de ADM
    await p.getByRole('button', { name: 'Meu perfil' }).first().click(); await p.getByRole('button', { name: /Sair/ }).last().click(); await entrada(p).waitFor()
    ok('sair mostra a entrada, sem nada do painel', await p.locator('nav.bottom-bar').count() === 0)
    await entrar(p, 'Bruno'); await p.waitForURL('**/painel/pedidos'); ok('vendedor entra e vai para Pedidos', true)
    for (const r of ['/painel/lista-misteriosa', '/painel/rifinha', '/sorteio-admin', '/rifinha-admin']) { await p.goto(B + r); await p.waitForURL('**/painel/pedidos', { timeout: 8000 }); ok('vendedor não abre ' + r, true) }
    const q = await nova(); await q.goto(B + '/login'); await entrar(q, 'Ana'); await q.waitForURL('**/painel/dashboard'); ok('entrar por /login (endereço antigo) funciona', true)
    ok('sem erros de JavaScript', p.erros.length + q.erros.length === 0, [...p.erros, ...q.erros].join(' | '))
  } catch (e) { console.log('ERRO', e.message.split('\n').slice(0, 3).join(' ')) ; R.push(['FALHA', 'o teste parou', '']) }
  await br.close()
  for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length
  console.log(`TOTAL ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0)
})()
