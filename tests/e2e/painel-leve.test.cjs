// Teste de navegador (Playwright), modo demonstração. Veja tests/e2e/README.md.
// O painel não pode ter animação rodando parada (fundo, partículas, contornos): ela redesenha a tela inteira e o desfoque
// dos cartões o tempo todo e deixa o painel lento/travando no computador. O site público também usa fundo parado.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium } = require('playwright'); const R=[]; const ok=(n,c,x='')=>R.push([c?'OK ':'FALHA',n,x]);
const rodando = (p) => p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity)
  .map((a) => (a.animationName || 'js') + '@' + String(a.effect.target?.className?.baseVal ?? a.effect.target?.className ?? '').slice(0, 40) + (a.effect.pseudoElement || '')))
;(async()=>{
 const br=await chromium.launch(); const ctx=await br.newContext({viewport:{width:1366,height:850}}); const p=await ctx.newPage();
 await p.goto(B+'/'); await p.waitForTimeout(1500)
 // fundo parado (pedido do dono): sem véu animado nem partículas
 ok('site público: sem animação de fundo', !(await rodando(p)).some((a) => a.startsWith('veil') || a.startsWith('dust')))
 ok('site público: sem partículas', await p.locator('canvas[aria-hidden]').count() === 0)
 await p.goto(B+'/painel'); await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.waitForSelector('text=Modo demonstração'); await p.click('button:has-text("Ana")'); await p.waitForTimeout(800)
 for (const r of ['/painel/dashboard','/painel/pedidos','/painel/produtos','/painel/arremates','/painel/relatorios','/painel/rifinha','/painel/lista-misteriosa']) {
   await p.goto(B+r); await p.waitForTimeout(1800)
   const a = await rodando(p)
   ok(r+': nenhuma animação infinita rodando', a.length === 0, [...new Set(a)].slice(0,4).join(' | '))
   ok(r+': sem as partículas do fundo', await p.locator('canvas[aria-hidden]').count() === 0)
 }
 await br.close(); console.log(R.map(r=>r.join(' | ')).join('\n')); console.log('TOTAL',R.length,'FALHAS',R.filter(r=>r[0]==='FALHA').length);
})().catch(e=>{console.log(R.map(r=>r.join(' | ')).join('\n')); console.error('ERRO',e.message.split('\n').slice(0,3).join(' | ')); process.exit(1)});
