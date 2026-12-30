// Teste de navegador (Playwright), modo demonstração: tela Links do painel (clientes, equipe e link de pedido). Veja tests/e2e/README.md.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium } = require('playwright'); const AXE = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])
;(async () => {
  const br = await chromium.launch()
  const entrar = async (quem) => { const c = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] }); const p = await c.newPage(); p.erros = []; p.on('pageerror', (e) => p.erros.push(e.message)); await p.goto(B + '/painel'); await p.getByRole('button', { name: quem, exact: true }).click(); await p.locator('nav.bottom-bar').waitFor(); await p.goto(B + '/painel/links'); await p.getByRole('heading', { name: 'Links', exact: true }).waitFor(); return p }
  const confere = async (p, nome) => {
    ok(nome + ': sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await p.evaluate(AXE); const v = await p.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } })).violations.map((x) => x.id + '(' + x.nodes.length + ') ' + x.nodes[0].target))
    ok(nome + ': acessibilidade', v.length === 0, v.join(', '))
  }
  const copiado = async (p, nome) => { await p.getByRole('button', { name: 'Copiar link: ' + nome, exact: true }).click(); await p.waitForTimeout(150); return p.evaluate(() => navigator.clipboard.readText()) }
  try {
    const p = await entrar('Ana'); await p.getByRole('heading', { name: /^Produtos \(\d+\)$/ }).waitFor()
    for (const [n, c] of [['Loja', '/'], ['Rifinha', '/rifinha'], ['Lista misteriosa', '/lista-misteriosa']]) ok('copiar ' + n, await copiado(p, n) === B + c)
    ok('sem botão de WhatsApp, só copiar', await p.locator('main a[href*="wa.me"], main a[href*="whatsapp"]').count() === 0)
    await confere(p, 'clientes'); await p.screenshot({ path: E2E_OUT + 'links-clientes.png' })
    // todo link de cliente abre uma página que existe, sem nada do painel
    const urls = await p.locator('main li div.truncate').evaluateAll((l) => l.map((e) => location.protocol + '//' + e.textContent))
    ok('nenhum link da equipe na aba de clientes', urls.length > 5 && !urls.some((u) => /painel|admin|login/.test(u)), String(urls.length))
    const v = await (await br.newContext()).newPage()
    for (const u of [...urls.slice(0, 5), urls.at(-1)]) { await v.goto(u); await v.waitForTimeout(900); ok('abre ' + u.replace(B, ''), v.url() === u && !/não encontrad/i.test(await v.locator('body').innerText()), v.url()) }
    const total = await p.locator('main li').count(); const alvo = await p.locator('main li', { hasText: '/p/' }).first().getByRole('button').getAttribute('aria-label'); await p.getByLabel('Buscar produto').fill(alvo.replace('Copiar link: ', '').toUpperCase()); await p.waitForTimeout(200); const achou = await p.locator('main li', { hasText: '/p/' }).count()
    ok('busca filtra só os produtos', achou > 0 && await p.locator('main li').count() < total, String(achou))
    await p.getByLabel('Buscar produto').fill('zzzz'); ok('busca sem resultado avisa', await p.getByText('Nenhum produto encontrado').isVisible())
    await p.getByRole('tab', { name: 'Da equipe' }).click(); await p.getByText('não envie para clientes').waitFor({ timeout: 5000 }); ok('aba da equipe avisa para não enviar a clientes', true)
    ok('copiar a entrada do painel', await copiado(p, 'Entrada do painel') === B + '/painel')
    ok('ADM vê as telas de ADM', await p.getByRole('heading', { name: 'Só ADM' }).isVisible() && await p.getByRole('link', { name: 'Abrir: Lista misteriosa' }).count() === 1); await confere(p, 'equipe')
    const telas = await p.locator('a[aria-label^="Abrir:"]').evaluateAll((l) => l.map((a) => a.pathname))
    for (const t of telas.slice(1)) { await p.goto(B + t); await p.waitForTimeout(500); if (!p.url().startsWith(B + t)) ok('abre ' + t, false, p.url()) }
    ok('todas as telas da equipe abrem', telas.length > 10, String(telas.length))
    await p.goto(B + '/painel/links?aba=pedido'); await p.getByRole('button', { name: /Gerar e compartilhar link/ }).waitFor(); ok('link de pedido continua na aba dele', true); await confere(p, 'pedido')
    const s = await entrar('Bruno'); ok('vendedor vê os links de clientes', await s.getByRole('button', { name: 'Copiar link: Loja' }).isVisible())
    await s.getByRole('tab', { name: 'Da equipe' }).click(); await s.getByText('não envie para clientes').waitFor({ timeout: 5000 }); const dele = await s.locator('a[aria-label^="Abrir:"]').evaluateAll((l) => l.map((a) => a.pathname))
    ok('vendedor não vê telas de ADM', dele.join() === '/painel,/painel/pedidos,/painel/novo,/painel/relatorios,/painel/arremates' && await s.getByRole('heading', { name: 'Só ADM' }).count() === 0, dele.join())
    ok('sem erros de JavaScript', p.erros.length + s.erros.length === 0, [...p.erros, ...s.erros].join(' | '))
  } catch (e) { R.push(['FALHA', 'o teste parou', e.message.split('\n').slice(0, 3).join(' ')]) }
  await br.close()
  for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length
  console.log(`TOTAL ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0)
})()
