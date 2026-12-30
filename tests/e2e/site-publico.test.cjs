// Teste de navegador (Playwright), modo demonstração. Veja tests/e2e/README.md.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const E2E_BASE = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium } = require('playwright'); const fs=require('fs'); const AXE=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const B=E2E_BASE; const R=[]; const ok=(n,c,x='')=>R.push([c?'OK ':'FALHA',n,x]); const info=(n,x)=>R.push(['INFO',n,x]);
const RUIDO=/Failed to load resource|net::ERR|viacep|nominatim|photon|brasilapi|fonts\.g/i;
(async()=>{
 const br=await chromium.launch();
 const novoCtx=async(w=390)=>{ const c=await br.newContext({viewport:{width:w,height:900}}); const p=await c.newPage(); await p.route('**/viacep.com.br/**',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({cep:'01001-000',logradouro:'Praça da Sé',bairro:'Sé',localidade:'São Paulo',uf:'SP',ibge:'3550308'})})); await p.route('**/brasilapi.com.br/**',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({cep:'01001000',street:'Praça da Sé',neighborhood:'Sé',city:'São Paulo',state:'SP'})})); p.erros=[]; p.on('pageerror',e=>p.erros.push('PAGEERROR '+e.message.slice(0,140))); p.on('console',m=>{ if(m.type()==='error' && !RUIDO.test(m.text())) p.erros.push(m.text().slice(0,140)); }); return p; };
 const axe=async(p)=>{ await p.evaluate(AXE); return p.evaluate(async()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa']}})).violations.map(v=>v.impact+':'+v.id+'('+v.nodes.length+')')); };
 const larg=async(p)=>p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
 // ========== LOJA ==========
 const p=await novoCtx(); await p.goto(B+'/'); await p.waitForSelector('a[href^="/p/"]',{timeout:10000}).catch(()=>{});
 const cards=await p.locator('a[href^="/p/"]').count(); ok('L01 vitrine mostra produtos', cards>0, cards+' links de produto'); 
 const corpo=(await p.locator('body').innerText()).length; ok('L02 página inicial não está em branco', corpo>200, corpo+' caracteres');
 ok('L03 sem erros na vitrine', p.erros.length===0, p.erros.join(' | ')); 
 const sw=await larg(p); ok('L04 vitrine sem rolagem lateral (390px)', sw[0]<=sw[1], sw.join('/'));
 info('L05 acessibilidade vitrine', (await axe(p)).join(', ')||'sem violações');
 const catLinks=await p.locator('a[href^="/c/"]').count(); if(catLinks){ const href=await p.locator('a[href^="/c/"]').first().getAttribute('href'); await p.goto(B+href); await p.waitForTimeout(800); ok('L06 página de categoria abre', (await p.locator('body').innerText()).length>150, href); }
 await p.goto(B+'/'); await p.waitForSelector('a[href^="/p/"]'); const prodHref=await p.locator('a[href^="/p/"]').first().getAttribute('href'); await p.goto(B+prodHref); await p.waitForTimeout(1200);
 ok('L07 página do produto abre', (await p.locator('h1').count())>=1, prodHref); info('L08 acessibilidade produto',(await axe(p)).join(', ')||'sem violações');
 const btnAdd=p.getByRole('button',{name:/adicionar|carrinho|comprar/i}).first(); ok('L09 existe botão de adicionar ao carrinho', await btnAdd.count()>0);
 await btnAdd.click().catch(()=>{}); await p.waitForTimeout(600);
 await p.goto(B+'/carrinho'); await p.waitForTimeout(900); const tc=(await p.locator('body').innerText()); ok('L10 carrinho mostra o item e o total', /R\$\s?\d/.test(tc) && !/carrinho vazio|vazio/i.test(tc), tc.replace(/\s+/g,' ').slice(0,110)); info('L11 acessibilidade carrinho',(await axe(p)).join(', ')||'sem violações');
 await p.goto(B+'/checkout'); await p.waitForTimeout(1200); const campos=await p.locator('input').count(); ok('L12 checkout abre com formulário', campos>=3, campos+' campos'); ok('L13 sem erros no checkout', p.erros.length===0, p.erros.join(' | ')); info('L14 acessibilidade checkout',(await axe(p)).join(', ')||'sem violações');
 // preencher e enviar (demo)
 try {
  await p.getByLabel('Telefone (WhatsApp)').fill('11987654321'); await p.waitForTimeout(500);
  await p.getByLabel('Nome completo').fill('Cliente Teste QA');
  await p.getByLabel('CEP').fill('01001000'); await p.waitForTimeout(2500);
  await p.getByLabel('Número',{exact:true}).fill('100');
  const rua=p.getByLabel('Rua'); if(await rua.count() && !(await rua.first().inputValue())) { await rua.first().fill('Praça da Sé'); await p.getByLabel('Bairro').fill('Sé'); }
  await p.waitForTimeout(2500);
  const enviar=p.getByRole('button',{name:/finalizar|enviar pedido|confirmar|fazer pedido/i}).last(); info('L15 botão final', (await enviar.innerText().catch(()=> 'não achei')).replace(/\s+/g,' '));
  await enviar.click({timeout:4000}); await p.waitForTimeout(3500);
  ok('L16 pedido concluído leva à tela de sucesso (/pedido/…)', /\/pedido\//.test(p.url()), p.url().replace(B,''));
  if(/\/pedido\//.test(p.url())){ info('L17 acessibilidade sucesso',(await axe(p)).join(', ')||'sem violações'); }
 } catch(e){ info('L15-L17 checkout (demo, pode depender de CEP online)', 'parou em: '+e.message.split('\n')[0].slice(0,120)); }
 // rotas inexistentes e tokens inválidos
 for (const [rota,rot] of [['/p/produto-que-nao-existe','produto inexistente'],['/pedido/XXXX-0000','pedido inexistente'],['/f/token-invalido','link inválido'],['/c/categoria-x','categoria inexistente']]) { const q=await novoCtx(); await q.goto(B+rota); await q.waitForTimeout(1800); ok('L18 '+rot+' não quebra a página', q.erros.length===0 && (await q.locator('body').innerText()).length>20, q.url().replace(B,'')+' | '+q.erros.join('|')); await q.context().close(); }
 const q2=await novoCtx(); await q2.goto(B+'/rota-que-nao-existe'); await q2.waitForTimeout(1500); const t19=await q2.title(), r19=await q2.locator('meta[name=robots]').getAttribute('content').catch(()=>null); ok('L19 rota desconhecida mostra "Página não encontrada" (noindex) com link para o catálogo', q2.url()===B+'/rota-que-nao-existe' && /Página não encontrada/.test(t19) && /noindex/.test(r19||'') && await q2.locator('a:has-text("Ver o catálogo")').count()===1, q2.url()+' | '+t19+' | '+r19);
 // título da home com espaço entre as palavras e política de privacidade a partir do rodapé
 const pv=await novoCtx(); await pv.goto(B+'/'); await pv.waitForSelector('main h1'); const h1=await pv.locator('main h1').evaluate(e=>[e.textContent.trim(), e.querySelectorAll('span').length]);
 ok('L20 a home tem um título principal com o nome da loja', (await pv.locator('main h1').count())===1 && /Catálogo Elevva Pharma/.test(h1[0]), h1.join(' | '));
 await pv.locator('footer').getByRole('link',{name:'Política de privacidade'}).click(); await pv.waitForSelector('h1:has-text("Política de privacidade")'); const s21=await larg(pv), a21=await axe(pv);
 ok('L21 política de privacidade abre pelo rodapé, sem erro, rolagem lateral ou falha de acessibilidade', pv.url()===B+'/privacidade' && /Política de privacidade/.test(await pv.title()) && pv.erros.length===0 && s21[0]<=s21[1] && a21.length===0, [pv.url(),s21.join('/'),a21.join(','),pv.erros.join('|')].join(' '));
 for (const r of ['/rifinha','/lista-misteriosa']) { const d=await novoCtx(); await d.goto(B+r); const l=d.locator('form summary',{hasText:'Privacidade dos seus dados'}); await l.click({timeout:8000}).catch(()=>{}); const v=await d.locator('form details p').isVisible().catch(()=>false), a=await axe(d); ok('L22 '+r+' mostra o aviso de privacidade no formulário, sem falha de acessibilidade', v && a.length===0, a.join(',')); }
 // ========== PAINEL (ADM) ==========
 const a=await novoCtx(); await a.goto(B+'/painel'); await a.waitForSelector('text=Modo demonstração'); info('P00 acessibilidade login',(await axe(a)).join(', ')||'sem violações');
 await a.click('button:has-text("Ana")'); await a.waitForTimeout(1200); ok('P01 login do ADM leva ao dashboard', /\/painel\/dashboard/.test(a.url()), a.url().replace(B,''));
 const rotas=['dashboard','pedidos','novo','links','produtos','conteudo','relatorios','caixa','metas','categorias','equipe','historico','config','centros','erros-frete','arremates'];
 for (const r of rotas) { a.erros.length=0; await a.goto(B+'/painel/'+r); await a.waitForTimeout(1500); const txt=(await a.locator('main').innerText().catch(()=> '')).length; const s=await larg(a);
   ok('P02 /painel/'+r+' abre sem erro, com conteúdo e sem rolagem lateral', a.erros.length===0 && txt>30 && s[0]<=s[1] && a.url().includes('/painel/'+r), `texto=${txt} larg=${s.join('/')} ${a.erros.join('|')}`); }
 for (const [r,nome] of [['dashboard','dashboard'],['pedidos','pedidos'],['produtos','produtos'],['config','configurações'],['relatorios','relatórios']]) { await a.goto(B+'/painel/'+r); await a.waitForTimeout(1200); info('P03 acessibilidade '+nome, (await axe(a)).join(', ')||'sem violações'); }
 // desktop
 const d=await novoCtx(1440); await d.goto(B+'/painel'); await d.waitForSelector('text=Modo demonstração'); await d.click('button:has-text("Ana")'); await d.waitForTimeout(1000);
 for (const r of ['dashboard','pedidos','produtos','relatorios']) { await d.goto(B+'/painel/'+r); await d.waitForTimeout(1200); const s=await larg(d); ok('P04 /painel/'+r+' em tela grande (1440px) sem rolagem lateral', s[0]<=s[1] && d.erros.length===0, s.join('/')+' '+d.erros.join('|')); }
 // ========== VENDEDOR ==========
 const v=await novoCtx(); await v.goto(B+'/painel'); await v.waitForSelector('text=Modo demonstração'); await v.click('button:has-text("Bruno")'); await v.waitForTimeout(1000);
 ok('V01 login do vendedor leva aos pedidos', /\/painel\/pedidos/.test(v.url()), v.url().replace(B,''));
 for (const r of ['dashboard','produtos','config','equipe','caixa','metas','historico','centros','conteudo','categorias','erros-frete']) { await v.goto(B+'/painel/'+r); await v.waitForTimeout(700); ok('V02 vendedor NÃO acessa /painel/'+r, /\/painel\/pedidos/.test(v.url()), v.url().replace(B,'')); }
 for (const r of ['pedidos','novo','links','relatorios']) { v.erros.length=0; await v.goto(B+'/painel/'+r); await v.waitForTimeout(1000); ok('V03 vendedor acessa /painel/'+r, v.url().includes('/painel/'+r) && v.erros.length===0, v.erros.join('|')); }
 for (const rota of ['/painel/lista-misteriosa','/painel/rifinha']) { await v.goto(B+rota); await v.waitForTimeout(1200); ok('V04 vendedor não acessa '+rota, /\/painel\/pedidos/.test(v.url()), v.url().replace(B,'')); }
 // sem login
 const s0=await novoCtx(); for (const rota of ['/painel/pedidos','/painel/dashboard','/painel/lista-misteriosa','/painel/rifinha']) { await s0.goto(B+rota); await s0.waitForTimeout(1200); ok('A01 sem login '+rota+' mostra a entrada, sem nada do painel', await s0.getByRole('heading',{name:'Painel da equipe'}).count()===1 && await s0.locator('aside, nav.bottom-bar').count()===0, s0.url().replace(B,'')); }
 await br.close();
 console.log(R.map(r=>r.join(' | ')).join('\n')); console.log('TOTAL',R.filter(r=>r[0]!=='INFO').length,'FALHAS',R.filter(r=>r[0]==='FALHA').length);
})().catch(e=>{console.log(R.map(r=>r.join(' | ')).join('\n')); console.error('ERRO',e.message.split('\n').slice(0,3).join(' | ')); process.exit(1)});
