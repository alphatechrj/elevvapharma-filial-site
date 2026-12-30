// Teste de navegador (Playwright), modo demonstração: saudação, dinâmicas sem contagem em dobro e aviso quando uma consulta falha. Veja tests/e2e/README.md.
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium, devices } = require('playwright'); const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])
;(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }); const p = await ctx.newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  const main = async () => (await p.locator('main').innerText()).replace(/\s+/g, ' ')
  const cartao = async (rotulo) => (await p.locator('main .glass', { hasText: rotulo }).first().innerText()).replace(/\s+/g, ' ')
  // troca de tela sem recarregar: a demonstração guarda as dinâmicas só na memória
  const ir = async (rota) => { await p.evaluate((r) => { history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')) }, rota); await p.waitForTimeout(900) }
  try {
    await p.goto(B + '/painel'); await p.waitForSelector('text=Modo demonstração'); await p.click('button:has-text("Ana")'); await p.waitForTimeout(900)
    await ir('/painel/dashboard'); await p.waitForSelector('text=Faturamento em 30 dias')
    ok('D01 título é a saudação com o primeiro nome', /^(Bom dia|Boa tarde|Boa noite), Ana!$/.test(await p.locator('main h1').innerText()), await p.locator('main h1').innerText())
    // a `api` da página, achada entre os arquivos já carregados da build
    ok('D00 api da página encontrada', await p.evaluate(async () => {
      for (const u of performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.startsWith(location.origin) && /\.js$/.test(n))) {
        for (const v of Object.values(await import(u))) if (v && typeof v === 'object' && v.arremates && v.reportSummary) { window.__api = v; return true }
      }
      return false
    }))
    const num = (t) => Number((t.match(/R\$\s?([\d.]+,\d\d)/) ?? [])[1]?.replace(/\./g, '').replace(',', '.') ?? NaN)
    ok('D13 sem filtro de datas no Dashboard', (await p.locator('main input[type=date]').count()) === 0 && (await p.getByRole('button', { name: '7 dias' }).count()) === 0)
    const antes = num(await cartao('Faturamento em 30 dias'))
    // vende R$ 160 numa dinâmica (2 × R$ 80)
    const total = await p.evaluate(async () => {
      const api = window.__api; const a = api.arremates; const d = (await a.listDinamicas())[0]
      const c = (await a.buscarClientes('Maria'))[0], prod = (await a.listProdutos())[0]
      return (await a.criarPedido({ dinamica_id: d.id, customer_id: c.id, itens: [{ produto_id: prod.id, qtd: 2 }] })).total
    })
    await ir('/painel/pedidos'); ok('D02 Pedidos também cumprimenta', /(Bom dia|Boa tarde|Boa noite), Ana!/.test(await main()) && (await p.locator('main h1').innerText()) === 'Pedidos')
    await ir('/painel/dashboard'); await p.waitForTimeout(800)
    const c = await cartao('Faturamento em 30 dias')
    ok('D03 dinâmica entra UMA vez no faturamento', Math.abs(num(c) - antes - total) < 0.01, `antes ${antes}, venda ${total}, depois ${num(c)}`)
    await p.locator('main').getByRole('button', { name: /^Dinâmicas/ }).click() // a seção começa fechada no celular
    ok('D04 total geral igual ao faturamento', num(await cartao('Total geral em 30 dias')) === num(c), await cartao('Total geral em 30 dias'))
    ok('D05 origem separada', c.includes('Dinâmicas R$ 160,00'), c)
    // uma consulta falha
    await p.evaluate(async () => { const api = window.__api; window.__r = api.reportSummary; api.reportSummary = () => Promise.reject(new Error('Falha de teste')) })
    await ir('/painel/pedidos'); await ir('/painel/dashboard')
    ok('D06 falha aparece, com a parte e o motivo', /Não foi possível atualizar: faturamento em 30 dias\. Falha de teste/.test(await main()))
    ok('D07 sem dado mostra "—", nunca R$ 0,00', /—/.test(await cartao('Faturamento em 30 dias')) && !/0,00/.test(await cartao('Faturamento em 30 dias')), await cartao('Faturamento em 30 dias'))
    await p.evaluate(async () => { const api = window.__api; api.reportSummary = window.__r })
    await p.getByRole('button', { name: 'Tentar de novo' }).click(); await p.waitForTimeout(700)
    ok('D08 "Tentar de novo" recupera e o aviso some', num(await cartao('Faturamento em 30 dias')) === num(c) && !/Não foi possível atualizar/.test(await main()))
    // consulta principal sem resposta (sem internet): antes ficava carregando para sempre
    await p.evaluate(async () => { const api = window.__api; window.__d = api.dashboard; api.dashboard = () => new Promise(() => {}) })
    await ir('/painel/pedidos'); await ir('/painel/dashboard'); await p.waitForTimeout(15000)
    ok('D09 servidor sem resposta: avisa depois de 15 s', /vendas de hoje.*Sem resposta do servidor/.test(await main()), (await main()).slice(0, 160))
    await p.evaluate(async () => { const api = window.__api; api.dashboard = window.__d })
    await p.getByRole('button', { name: 'Tentar de novo' }).click(); await p.waitForSelector('text=Vendas do dia', { timeout: 5000 }); ok('D10 volta ao normal', true)
    ok('D11 sem rolagem lateral no celular', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO })
    ok('D12 nenhum erro de página', errs.length === 0, errs.join(' | '))
  } catch (e) { ok('execução', false, e.message.slice(0, 300)) }
  await br.close(); for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length; console.log(`TOTAL ${R.length - f}/${R.length}`); process.exit(f || !R.length ? 1 : 0)
})()
