# QA-REPORT: Elevva Pharma (filial), elevvapharma.site

Branch `qa/auditoria-producao`, publicada na `main` com autorização do dono. Base da auditoria: `main` em `1cb4a9a`, 08/12/2026.
Convex da filial e Vercel (`elevvapharmarj`, time alpha-tech7) não foram alterados. Nada da matriz foi tocado.

## Veredito: ✅ Pronta para produção, com 1 conferência na Vercel

O código está sólido. Todos os testes passam (275 backend, 7 unidade, 28 arquivos de navegador). Não há segredos no código nem no histórico, nem referência à matriz.
Falta só conferir na Vercel a variável `VITE_SUPABASE_URL` (sem ela as fotos saem sem otimização) e medir o desempenho no site real.

## Antes x depois

| Item | Antes | Depois |
|---|---|---|
| Typecheck (site + convex) | 0 erros | 0 erros |
| Lint | não configurado | não configurado (decisão: só registrar) |
| Build | ok, ~7 s | ok, ~7 s |
| Tamanho dist / JS | 4,3 MB / 1,9 MB | 4,4 MB / 1,9 MB (+ logo de 31 KB) |
| Testes backend (vitest) | 267/267 | **275/275** (+12 frete, +2 centro; −6 do Worker antigo removido) |
| Testes de unidade | ❌ quebrados na compilação | ✅ 7/7 (+ mensagem do WhatsApp) |
| Testes de navegador | 28 arquivos, 1 quebrava sem aparecer | ✅ 28/28 (+ jornada de compra, + recarga após publicação) |
| Referências à matriz (.shop) | 4 | **0** |
| npm audit | 14 (1 crítico, 9 altos, 4 moderados) | 4 moderados (só ferramenta de build) |
| npm audit só produção | 5 altos (ws via convex) | **0** |
| Segredos (gitleaks, 75 commits + arquivos) | 0 | 0 |
| Lighthouse mobile, início: Perf / A11y / SEO / BP | 59 / 98 / 100 / 100 | 65–78* / **100** / 100 / 100 |
| Lighthouse mobile, produto: Perf / A11y / SEO / BP | 57 / 100 / 100 / 100 | **91** / 100 / 100 / 100 |

\* Medido aqui no contêiner, onde a nota de desempenho varia muito (46 a 82 na mesma página). As fontes do Google estão bloqueadas nesse ambiente, o que soma cerca de 1 s. Medir no site real: https://pagespeed.web.dev/

## Problemas por gravidade

| # | Gravidade | Onde | Problema | Status |
|---|---|---|---|---|
| 1 | CRÍTICO | `supabase/functions/notify-admins/index.ts:19` | Padrão `https://elevvapharma.shop` (matriz) | ✅ pasta `supabase/` removida (`1970443`) |
| 2 | CRÍTICO | `tests/backend/worker.test.ts:42,50,55` | Endereços da matriz nos testes | ✅ trocados por `.site` (`60925a2`) |
| 3 | ALTO | Vercel › env (Production) | `VITE_SUPABASE_URL` não está na lista; sem ela `src/lib/imagem.ts:12` não otimiza as fotos (originais ~420 KB direto do Supabase, o que já derrubou o site) | ⏳ **conferir/adicionar na Vercel** (ver checklist) |
| 4 | ALTO | `wrangler.jsonc` | Configuração do Cloudflare com `CONVEX_SITE` provisório; `npm run deploy` publicaria no lugar errado | ✅ removido, scripts ajustados (`7d6fe5e`) |
| 5 | ALTO | `tests/unit/valores-e-whatsapp.test.ts:1` | Importava arquivo apagado; suíte de unidade não compilava | ✅ (`b7e3816`) |
| 6 | ALTO | `tests/e2e/acessibilidade-painel.test.cjs:6` + `tests/e2e/rodar.sh` | Teste quebrava na 1ª linha e o rodar.sh mostrava "0 falha(s)" | ✅ (`af63d07`, `616126a`) |
| 7 | ALTO | `package-lock.json` | cross-spawn crítico + terser, convex e convex-helpers desatualizados | ✅ `npm audit fix` sem versão maior (`89baa9b`) |
| 8 | MÉDIO | Painel: `ContentPage.tsx:17`, `SellersPage.tsx:16`, `CentersPage.tsx:22`, `NewOrderPage.tsx:20`, `ReportsPage.tsx:21,28`, `GoalsPage.tsx:16,17` | Carga sem `.catch`: tela presa no "carregando" se falhar | ✅ aviso de erro (`31ede1a`) |
| 9 | MÉDIO | `public/_headers` | Formato do Cloudflare, a Vercel ignora; `noindex` de pedido/link/carrinho/checkout não valia | ✅ `noindex` copiado para `vercel.json` (`ed0f93c`) |
| 10 | MÉDIO | `vercel.json` (headers) | CSP só parcial (sem `script-src`, `connect-src`…) | ✅ CSP completa, testada sem violações na loja, checkout, rifinha, sorteio e painel (`b967072`) |
| 11 | MÉDIO | `src/features/catalog/PublicLayout.tsx` (`<main>`) | Enquanto os dados carregam o `<main>` é baixo; quando chegam, empurra o rodapé (CLS de até 0,9 medido no celular) | ✅ altura mínima: CLS ~0,05 (`513d066`) |
| 12 | MÉDIO | `index.html:33` | Fontes do Google bloqueiam a primeira pintura (~0,8–1,1 s) | ✅ fontes no próprio site (`e1c6205`) |
| 13 | MÉDIO | Nome da loja | "Elevva Pharma Rio" só aparecia no texto da logo | ✅ nome em título, descrições, redes, app, páginas e mensagens (`ab4cb4b`); o nome salvo no painel continua valendo |
| 14 | BAIXO | `src/features/catalog/HomePage.tsx:109,296`, `PublicLayout.tsx:18` | Ordem de títulos e nomes acessíveis diferentes do texto visível | ✅ (`fe0b1e7`) |
| 15 | BAIXO | `PublicLayout.tsx:22,123` | Logo de 512 px / 95 KB exibida com 40 e 80 px | ✅ versão de 256 px / 31 KB (`1e15acd`) |
| 16 | BAIXO | `convex/ia.ts:19-21`, `convex/lib/iaPrepara.ts:8-9`, `convex/lib/iaPrompt.ts:4`, `src/features/arremates/comum.ts:28`, `src/lib/api/convexApi.ts:314` | Imports e funções sem uso | ✅ (`3bbae6c`, `ef48b03`) |
| 17 | BAIXO | `.env.example` | Faltavam variáveis (Supabase, deploy key, todas as do Convex) | ✅ (`63c0963`) |
| 18 | BAIXO | `convex/admin.ts:430` | Ao apagar um centro, lê todos os pedidos (sem índice) | ✅ índice `orders.por_centro` + teste (`fb38a07`) |
| 19 | BAIXO | `src/features/staff/LinksPage.tsx:19` | Erro ao carregar links é ignorado (lista vazia) | ✅ aviso de erro |
| 20 | BAIXO | Após cada publicação | Painel aberto mostrava "Algo deu errado" ao trocar de tela (arquivo antigo) | ✅ recarrega sozinho uma vez; teste falha 3/3 sem a correção e passa 3/3 com ela (`c4e9fdb`) |
| 21 | BAIXO | `ws` (dentro do `convex`) | DoS no WebSocket do Node; não vai para o navegador | ✅ forçado 8.23.1 (`b995af4`) |
| 22 | BAIXO | `sharp` / `vite-plugin-pwa` | Vulnerabilidades só na geração de ícones (dev) | ✅ plugin 2.0; mesmo manifest e mesmo cache do app (`b995af4`). Restam 4 moderadas só na ferramenta de build (glob/minimatch) |
| 23 | INFO | `public/_headers`, `public/_redirects`, `worker/index.ts` | Sobras do Cloudflare | ✅ removidas; `worker/ip.ts` e seus testes ficam (`e7b933b`) |
| 24 | INFO | Margem de R$ 5,00 no frete | Não existe no código | Teste retirado (decisão 1b) |

## O que foi verificado e está OK

- **Frete** (`convex/frete.ts`), com origem 06784-298 e raio de 40 km:
  - motoboy dentro do raio, sem chamar a SuperFrete;
  - só SuperFrete fora do raio;
  - limite inclusivo;
  - CEP malformado, peso zero, dimensão faltando, SuperFrete fora do ar e quantidade inválida viram erro tratado.
- **Jornada de compra, no celular (iPhone 13) e no computador:** início → categoria → produto → carrinho → frete → checkout, parando antes de finalizar.
  - Imagens 200, console sem erros, 26 links internos sem 404.
  - Nenhuma chamada a SuperFrete, Uber/99 ou pagamento.
- **Convex:** 110 funções públicas, todas com validador.
  - As do painel exigem login de equipe ou ADM (`exigirEquipe`, `exigirAdmin`, `gerenciavel`, `escopo`, `quemSou`).
  - As públicas não expõem dados sensíveis.
  - As rotas HTTP passam pelo proxy com `PROXY_SECRET`.
- **Tela de erro global:** `src/components/ErrorBoundary.tsx` envolve todas as rotas.
- **Segredos e variáveis:**
  - nenhuma variável `VITE_` é secreta;
  - `.env*` está no `.gitignore` (só `.env.example` versionado);
  - nada de token no build.
- **Pagamento:** não há gateway nem webhook. O pagamento é confirmado pela equipe (Pix/cartão pelo WhatsApp), então não há chave de pagamento a conferir.
- **SEO:**
  - título, descrição, canonical e og por produto e categoria (gerados no build por `scripts/prerender.mjs`);
  - `og-image.jpg` em 1200×630, favicon, apple-touch-icon e `robots.txt`;
  - `sitemap.xml` com elevvapharma.site;
  - redirecionamento www → raiz no `vercel.json`.

## Aplicado depois da auditoria (pedido do dono)

- Todas as decisões pendentes (CSP, altura mínima, fontes locais, nome "Elevva Pharma Rio", pacotes) e os itens anotados.
- **Elevva IA:** o antigo "PK Assistente" mudou de nome (menu, tela, mensagens, instruções); endereço `/painel/ia`, com `/painel/pk` redirecionando. Feito também na matriz.
- **Mensagem do botão "Chamar no WhatsApp":** pede para conferir os dados, avisa que os dados do pagamento vêm a seguir e pede o comprovante na mesma conversa. Se as Configurações tinham o texto padrão antigo salvo, passa a valer o novo; texto editado pela equipe continua valendo.

## Ainda depende de você

1. **Vercel:** conferir/adicionar `VITE_SUPABASE_URL` (item 3; ver checklist).
2. **Lint:** o projeto não tem eslint (decisão: só registrar).

## Comandos para repetir

```bash
npm ci
npm run typecheck                 # site + convex
npm run build                     # vite build + pré-renderização
npm test                          # vitest (backend, 279 testes)
npm run test:unit                 # funções puras
npm run e2e                       # navegador, modo demonstração (~11 min)
npm run e2e -- jornada-compra     # só a jornada de compra (celular + computador)
npm audit && npm audit --omit=dev
npx gitleaks git --log-opts="--all" .   # segredos no histórico (gitleaks instalado à parte)
npx lighthouse https://elevvapharma.site/ --form-factor=mobile --only-categories=performance,seo,accessibility,best-practices
```

## Checklist manual pós-deploy

- [ ] **Vercel › elevvapharmarj › Settings › Environment Variables (Production):** existe `VITE_SUPABASE_URL` = `https://zhbjwllazdfnxwotaafz.supabase.co`?
  - Se não existir, adicione e faça Redeploy.
  - Depois, numa foto de produto, botão direito › "Abrir imagem em nova guia": o endereço deve começar com `/_vercel/image?url=`.
- [ ] **Convex da filial › Settings › Environment Variables (produção):**
  - `SUPERFRETE_TOKEN` preenchido;
  - `SUPERFRETE_SANDBOX` vazio ou `false`;
  - `ELEVVA_DEV` **não** existe;
  - `PROXY_SECRET` igual ao da Vercel;
  - `VAPID_SUBJECT` sem `.shop`.
- [ ] **Painel › Centros de envio:** o centro ativo tem CEP 06784-298, coordenadas preenchidas e raio de 40 km.
- [ ] **Compra real de valor baixo:**
  - feche um pedido no site com um produto barato e confira a chegada no painel e a notificação;
  - confira o frete (motoboy para CEP perto, Sedex para longe);
  - cancele o pedido no painel e devolva o estoque.
- [ ] **SSL:** `https://elevvapharma.site` mostra o cadeado, sem aviso; `http://` redireciona para `https://`.
- [ ] **www:** `https://www.elevvapharma.site/qualquer-coisa` redireciona para `https://elevvapharma.site/qualquer-coisa`.
- [ ] **Lighthouse ou PageSpeed (celular)** no início e numa página de produto. Meta: Perf ≥ 80, SEO ≥ 90, A11y ≥ 90.
- [ ] **Compartilhar o link no WhatsApp:** aparece imagem, título e descrição corretos, sem nada da matriz.
- [ ] **Abrir uma página de pedido (`/pedido/…`)** e conferir na aba Rede, na resposta, o cabeçalho `X-Robots-Tag: noindex, nofollow`.
