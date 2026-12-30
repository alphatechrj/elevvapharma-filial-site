// Teste de navegador (Playwright), modo demonstração: organizar o menu do painel e trocar o próprio nome. Veja tests/e2e/README.md.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium } = require('playwright'); const AXE = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])
;(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await ctx.newPage(); const erros = []; p.on('pageerror', (e) => erros.push(e.message))
  const abrirMenu = async () => { await p.locator('nav.bottom-bar').getByRole('button', { name: 'Menu' }).click(); await p.getByRole('dialog').waitFor(); await p.waitForTimeout(500) }
  const organizar = async () => { await p.getByRole('button', { name: 'Organizar', exact: true }).click(); await p.locator('[data-tela]').first().waitFor(); await p.waitForTimeout(300) }
  const pronto = async () => { await p.getByRole('button', { name: 'Pronto' }).click(); await p.getByRole('navigation', { name: 'Todas as telas' }).waitFor(); await p.waitForTimeout(500) }
  const org = () => p.locator('[data-grupo]').evaluateAll((l) => Object.fromEntries(l.map((g) => [g.dataset.grupo, [...g.querySelectorAll('[data-tela]')].map((t) => t.dataset.tela)])))
  const menu = () => p.getByRole('navigation', { name: 'Todas as telas' }).evaluate((n) => [...n.querySelectorAll(':scope > div')].map((g) => [g.querySelector('p').textContent, [...g.querySelectorAll('a')].map((a) => a.pathname.split('/')[2])]))
  const cdp = await ctx.newCDPSession(p); const tq = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const centro = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
  const arrastar = async (de, alvo, dx = 0, segura = 320) => {   // toque de verdade, como no celular
    const [x, y] = await centro(p.locator(`[data-tela="${de}"]`)); await tq('touchStart', x, y); await p.waitForTimeout(segura)
    const [fx, fy] = await centro(alvo); for (let i = 1; i <= 20; i++) { await tq('touchMove', x + ((fx + dx - x) * i) / 20, y + ((fy - y) * i) / 20); await p.waitForTimeout(20) }
    await p.waitForTimeout(350); await p.screenshot({ path: E2E_OUT + 'organizar-arrastando.png' }); await tq('touchEnd'); await p.waitForTimeout(350)
  }
  const tela = (t) => p.locator(`[data-tela="${t}"]`)
  try {
    await p.goto(B + '/painel'); await p.getByRole('button', { name: 'Ana', exact: true }).click(); await p.locator('nav.bottom-bar').waitFor(); await abrirMenu()
    const original = await menu(); await organizar()
    await arrastar('pedidos', tela('dashboard')); let o = await org(); ok('arrastar Pedidos para o primeiro lugar', o.Vendas.slice(0, 2).join() === 'pedidos,dashboard', o.Vendas.join())
    await arrastar('rifinha', tela('links')); o = await org(); ok('arrastar a Rifinha para outro grupo (Vendas)', o.Vendas.includes('rifinha') && !o['Grupo do WhatsApp'].includes('rifinha'), JSON.stringify(o))
    ok('nenhuma tela some nem se repete', Object.values(o).flat().sort().join() === original.flatMap((g) => g[1]).sort().join())
    await p.getByRole('button', { name: 'Subir o grupo Grupo do WhatsApp' }).click(); ok('subir um grupo', Object.keys(await org())[0] === 'Grupo do WhatsApp')
    // deslizar rápido rola a lista, não arrasta
    const antes = JSON.stringify(await org()); await arrastar('arremates', tela('pedidos'), 0, 0); ok('deslizar sem segurar não muda a ordem', JSON.stringify(await org()) === antes)
    await p.waitForTimeout(300); await p.evaluate(AXE); const vio = await p.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } })).violations.map((x) => x.id + ' ' + x.nodes.map((n) => n.html.slice(0, 120)).join(' ; '))); ok('acessibilidade', vio.length === 0, vio.join(', '))
    const esperado = JSON.stringify(Object.entries(await org())); await pronto(); ok('o menu fica na ordem escolhida', JSON.stringify(await menu()) === esperado, JSON.stringify(await menu()))
    await p.reload(); await p.locator('nav.bottom-bar').waitFor(); await abrirMenu(); ok('continua assim depois de recarregar', JSON.stringify(await menu()) === esperado)
    ok('a barra de baixo não muda', (await p.locator('nav.bottom-bar').innerText()).replace(/\s+/g, ' ').trim() === 'Início Pedidos Novo Links Menu')
    // teclado e fechar no X também salva
    await organizar(); await tela('produtos').focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown'); o = await org(); ok('teclado: setas mudam a posição e o grupo', o['Gestão'].at(-1) === 'produtos' && await tela('produtos').evaluate((e) => e === document.activeElement), JSON.stringify(o))
    await p.getByRole('button', { name: 'Fechar', exact: true }).click(); await p.getByText('Menu organizado').last().waitFor(); await p.waitForTimeout(500); await abrirMenu(); ok('fechar no X também salva', (await menu()).find((g) => g[0] === 'Gestão')[1].at(-1) === 'produtos')
    await organizar(); await p.getByRole('button', { name: 'Ordem original' }).click(); await pronto(); ok('voltar à ordem original', JSON.stringify(await menu()) === JSON.stringify(original))
    await p.getByRole('navigation', { name: 'Todas as telas' }).getByRole('link', { name: 'Rifinha' }).click(); await p.waitForURL('**/painel/rifinha'); ok('tocar numa tela continua abrindo', true)
    await p.waitForTimeout(500)
    // meu nome: o ADM troca no próprio perfil; o vendedor não vê o lápis
    await p.getByRole('button', { name: 'Meu perfil' }).first().click(); await p.getByRole('button', { name: 'Alterar meu nome' }).click(); await p.waitForTimeout(400)
    await p.getByLabel('Meu nome').fill('  Ana  Maria '); await p.getByRole('button', { name: 'Salvar', exact: true }).click(); await p.getByText('Nome atualizado').waitFor()
    await p.reload(); await p.getByRole('button', { name: 'Meu perfil' }).first().click(); ok('nome novo salvo no perfil', await p.getByRole('dialog').getByText('Ana Maria', { exact: true }).isVisible())
    // computador: mouse, pela barra lateral
    const d = await (await br.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); d.on('pageerror', (e) => erros.push(e.message)); await d.goto(B + '/painel'); await d.getByRole('button', { name: 'Ana', exact: true }).click(); await d.locator('aside').waitFor()
    await d.getByRole('button', { name: 'Organizar o menu' }).click(); await d.waitForTimeout(600); await d.locator('[data-tela="config"]').scrollIntoViewIfNeeded(); await d.waitForTimeout(200); const [ax, ay] = await centro(d.locator('[data-tela="equipe"]')), [bx, by] = await centro(d.locator('[data-tela="config"]'))
    await d.mouse.move(ax, ay); await d.mouse.down(); await d.mouse.move(bx, by, { steps: 15 }); await d.waitForTimeout(400); await d.mouse.up(); await d.waitForTimeout(300); await d.getByRole('button', { name: 'Fechar', exact: true }).click(); await d.getByText('Menu organizado').waitFor(); await d.waitForTimeout(400)
    const lado = await d.locator('aside [role=group][aria-label="Gestão"] a').evaluateAll((l) => l.map((a) => a.pathname.split('/')[2])); ok('computador: arrastar com o mouse muda a barra lateral', lado.at(-1) === 'equipe', lado.join())
    const v = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await v.goto(B + '/painel'); await v.getByRole('button', { name: 'Bruno', exact: true }).click(); await v.locator('nav.bottom-bar').waitFor(); ok('vendedor: a barra dele não muda', await v.locator('nav.bottom-bar').getByRole('button', { name: 'Menu' }).count() === 0)
    await v.getByRole('button', { name: 'Meu perfil' }).first().click(); await v.getByText('Sair da conta').waitFor(); ok('vendedor não troca o nome', await v.getByRole('button', { name: 'Alterar meu nome' }).count() === 0)
    ok('sem erros de JavaScript', erros.length === 0, erros.join(' | '))
  } catch (e) { R.push(['FALHA', 'o teste parou', e.message.split('\n').slice(0, 3).join(' ')]) }
  await br.close()
  for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length
  console.log(`TOTAL ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0)
})()
