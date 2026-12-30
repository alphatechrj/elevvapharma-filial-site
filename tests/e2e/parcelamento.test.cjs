// Teste de navegador (Playwright), modo demonstração: taxas de parcelamento no painel → linha do produto e checkout.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const E2E_BASE = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium } = require('playwright'); const B=E2E_BASE; const R=[]; const ok=(n,c,x='')=>R.push([c?'OK ':'FALHA',n,x]);
(async()=>{
 const br=await chromium.launch(); const ctx=await br.newContext({viewport:{width:390,height:900}}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 p.on('dialog', (d) => d.accept())
 await p.goto(B+'/painel'); await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.waitForSelector('text=Modo demonstração'); await p.click('button:has-text("Ana")'); await p.waitForTimeout(1000);

 // 0) antes de cadastrar taxas: o cliente continua podendo escolher crédito e parcelas (seletor simples)
 await p.goto(B+'/'); await p.waitForTimeout(800)
 ok('P12 sem taxas: o card não mostra parcela', await p.locator('text=/até \\d+x de R\\$/').count()===0)
 await p.getByRole('button',{name:/^Adicionar/}).first().click(); await p.waitForTimeout(500)
 await p.goto(B+'/checkout'); await p.waitForSelector('text=Pix à vista')
 await p.getByRole('radio',{name:'Crédito'}).click()
 ok('P13 sem taxas: crédito com 12 opções de parcelas', await p.locator('#ck-pagamento select option').count()===12)

 // 1) painel: sem taxas, avisa
 await p.goto(B+'/painel/config'); await p.waitForSelector('text=Taxas de parcelamento')
 ok('P01 sem taxas: a prévia avisa que o cartão fica sem o valor das parcelas', await p.locator('text=sem o valor das parcelas').count()===1)
 // 2) preenche: Infinity 1x 5%, 2x 6%, 3x 8%; Mercado Pago 3x 10%
 await p.getByLabel('Infinity 1x (%)').fill('5'); await p.getByLabel('Infinity 2x (%)').fill('6'); await p.getByLabel('Infinity 3x (%)').fill('8')
 await p.getByLabel('Mercado Pago 3x (%)').fill('10')
 ok('P14 Mercado Pago começa desligado e não entra na conta', /8%\s*Infinity/.test(await p.locator('tbody tr').nth(2).innerText()))
 await p.getByRole('switch',{name:'Inativo'}).click()
 const linha3 = await p.locator('tbody tr').nth(2).innerText()
 ok('P02 coluna "Taxa usada no site": 3x = 10% do Mercado Pago', /10%\s*Mercado Pago/.test(linha3), linha3.replace(/\s+/g,' '))
 const previa = await p.locator('text=Prévia').locator('..').innerText()
 // 3x a 10%: 100 / 0,9 / 3 = 37,037 → R$ 37,04
 ok('P03 prévia ao vivo (antes de salvar): 3x de R$ 37,04', /3x de R\$\s?37,04/.test(previa), previa.replace(/\s+/g,' ').slice(0,200))
 await p.screenshot({ path: E2E_OUT+'parcelamento-painel.png', fullPage: true })
 await p.getByRole('button',{name:'Salvar taxas de parcelamento'}).click(); await p.waitForSelector('text=Última atualização')
 ok('P04 salvou e mostra a data da última atualização', true)

 // 3) catálogo: linha "ou em até Nx"
 await p.goto(B+'/'); await p.waitForTimeout(1500)
 ok('P05 card do produto mostra "até Nx de R$ X"', await p.locator('text=/até \\d+x de R\\$/').count()>0)

 // 4) checkout: Pix + parcelas, e a conta bate com a prévia
 const id = await p.evaluate(()=>JSON.parse(localStorage.getItem('elevva-demo-v3')).products.find((x)=>x.estoque>0 && !x.oferta_progressiva).id)
 await p.evaluate((id)=>localStorage.setItem('nexus-cart', JSON.stringify({ state: { lines: [{ product_id: id, qtd: 1 }] }, version: 0 })), id)
 await p.goto(B+'/checkout'); await p.waitForSelector('text=Formas de pagamento')
 await p.waitForSelector('text=Pix à vista')
 ok('P15 checkout: o Pix usa o símbolo do Pix, não um QR Code', await p.getByRole('radio',{name:/Pix à vista/}).locator('svg[data-icone="pix"]').count()===1 && await p.locator('main svg[class*="qr-code"]').count()===0)
 ok('P06 checkout: sem o aviso de valores simulados', await p.locator('text=Valores simulados. O parcelamento é confirmado no momento do pagamento.').count()===0)
 await p.getByRole('button',{name:/Cartão de crédito/}).click()
 const opcoes = await p.getByRole('radiogroup',{name:'Parcelas no cartão'}).innerText()
 ok('P07 checkout: lista de parcelas com total', /1x de R\$/.test(opcoes) && /total R\$/.test(opcoes), opcoes.replace(/\s+/g,' ').slice(0,200))
 await p.screenshot({ path: E2E_OUT+'parcelamento-checkout.png', fullPage: true })

 // 5) resumo e barra do celular mostram o total da forma escolhida, não só o do produto
 const limpo = (s) => s.replace(/[\u00a0\u202f]/g, ' ')
 const opcao3 = p.getByRole('radiogroup',{name:'Parcelas no cartão'}).getByRole('radio',{name:/^3x/})
 const total3 = (limpo(await opcao3.innerText()).match(/total (R\$ [\d.,]+)/) || [])[1]
 await opcao3.click()
 await p.evaluate(()=>window.scrollTo(0,0)); await p.waitForSelector('div.fixed.bottom-0',{timeout:5000})   // a barra some quando o resumo está na tela
 const barra = limpo(await p.locator('div.fixed.bottom-0').innerText())
 ok('P09 barra do celular: total do cartão', !!total3 && barra.includes(total3) && /Total no cartão em 3x/.test(barra), barra.replace(/\s+/g,' '))
 const linhaTotal = p.locator('span:text-is("Total no cartão")').locator('..')
 await linhaTotal.scrollIntoViewIfNeeded()
 const textoTotal = limpo(await linhaTotal.innerText())
 ok('P10 resumo: total do cartão igual ao da opção', !!total3 && textoTotal.includes(total3), total3 + ' x ' + textoTotal.replace(/\s+/g,' '))
 await p.screenshot({ path: E2E_OUT+'parcelamento-resumo.png' })
 await p.getByRole('radio',{name:/Pix à vista/}).click(); await p.waitForTimeout(300)
 ok('P11 resumo: volta para o total no Pix', await p.locator('span:text-is("Total no Pix")').count()===1 && await p.locator('span:text-is("Total no cartão")').count()===0)

 ok('P08 sem erros de console', errs.length===0, errs.slice(0,3).join(' | '))
 await br.close(); console.log(R.map(r=>r.join(' | ')).join('\n')); console.log('TOTAL',R.length,'FALHAS',R.filter(r=>r[0]==='FALHA').length);
})().catch(e=>{console.log(R.map(r=>r.join(' | ')).join('\n')); console.error('ERRO',e.message.split('\n').slice(0,3).join(' | ')); process.exit(1)});
