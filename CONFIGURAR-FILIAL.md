# Guia de Publicação — Filial Elevva Pharma (`elevvapharma.site`)

Este repositório já está adaptado para rodar na **Vercel** (hospedagem + proxy `/api/*` em `api/[...path].ts`), ligado ao domínio **`elevvapharma.site`** na **Hostinger**, com um banco **Convex** separado da matriz.

---

## 1. Criar o novo banco na Convex (separado da matriz)

1. Acesse [dashboard.convex.dev](https://dashboard.convex.dev) e crie um **novo projeto** (ex.: `elevva-pharma-filial`).
2. Dentro da pasta deste projeto, faça o deploy do backend para o novo projeto:
   ```bash
   npx convex deploy --yes
   ```
   *(Se ainda não estiver vinculado ao novo projeto, o comando pedirá para escolher/criar o projeto na sua conta.)*
3. No painel do **novo projeto no Convex** (`Settings > URL & Deploy Key`), anote:
   * **Deployment URL** (`https://xxxxx.convex.cloud`)
   * **HTTP Actions URL** (`https://xxxxx.convex.site`)
   * **Production Deploy Key** (gere uma nova chave para usar no GitHub Actions, se desejar)
4. No painel do **novo projeto no Convex** (`Settings > Environment Variables`), cadastre:
   * `PROXY_SECRET`: crie uma senha forte aleatória (ex.: 32+ caracteres). **Guarde esse mesmo valor para colocar na Vercel.**
   * `SUPERFRETE_TOKEN` (ou `MELHOR_ENVIO_TOKEN`): token para cálculo de frete/etiquetas.
   * *(Opcionais)* `UBER_CUSTOMER_ID`, `UBER_CLIENT_ID` e `UBER_CLIENT_SECRET`: valor do motoboy em tempo real (ver seção 5).
   * *(Opcionais)* `GEMINI_API_KEY` (para o PK Assistente) e `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` (para notificações push do painel).
5. Crie o **primeiro usuário ADM** pelo terminal (a senha deve ter no mínimo **10 caracteres**):
   ```bash
   npx convex run --prod equipe:criarPrimeiroAdm '{"email":"adm@elevvapharma.site","senha":"SuaSenhaForte123","nome":"Admin Filial"}'
   ```

---

## 2. Subir para o GitHub e publicar na Vercel

1. Crie um **novo repositório** no GitHub e envie os arquivos desta pasta.
2. Acesse [vercel.com](https://vercel.com), clique em **Add New > Project** e importe o novo repositório.
   * O `Framework Preset` (`Vite`), `Build Command` (`npm run build`) e `Output Directory` (`dist`) já estão configurados em `vercel.json`.
3. Em **Settings > Environment Variables** do projeto na Vercel, adicione:
   * `VITE_CONVEX_URL` = `https://xxxxx.convex.cloud`
   * `VITE_CONVEX_SITE_URL` = `/api`
   * `CONVEX_SITE` = `https://xxxxx.convex.site`
   * `PROXY_SECRET` = *(mesma senha cadastrada no Convex no passo 1.4)*
   * `VITE_VAPID_PUBLIC_KEY` = *(opcional, igual à do Convex se usar push)*
4. Faça um **Redeploy** após salvar as variáveis para o build já incluir `VITE_CONVEX_URL`.

### Secrets opcionais no GitHub Actions (automação)
* `CONVEX_DEPLOY_KEY`: para deploy automático de alterações em `convex/` (`.github/workflows/deploy-convex.yml`) e backup diário (`.github/workflows/backup.yml`).
* `VERCEL_DEPLOY_HOOK_URL`: crie em **Vercel > Project Settings > Git > Deploy Hooks** (branch `main`) para o workflow `.github/workflows/publicar-site.yml` atualizar diariamente o SEO pré-renderizado dos produtos.

---

## 3. Ligar o domínio `elevvapharma.site` na Hostinger -> Vercel

1. Na **Vercel**: vá em **Project Settings > Domains** e adicione:
   * `elevvapharma.site`
   * `www.elevvapharma.site`
2. A Vercel exibirá os registros DNS exatos (normalmente um registro **A** para `@` e um **CNAME** para `www`).
3. No painel da **Hostinger** (`Domínios > elevvapharma.site > DNS / Nameservers > Registros DNS`):
   * Remova registros `A` ou `CNAME` antigos conflitantes em `@` e `www`.
   * Adicione o registro **A** (`@`) e o **CNAME** (`www`) exatamente com os valores mostrados pela Vercel.
4. Aguarde a propagação e a emissão automática do SSL/HTTPS na Vercel.

---

## 4. Conferência final (depois de colocar produtos no painel)

1. Acesse `https://elevvapharma.site/login`, entre com o ADM criado no passo 1.5 e configure:
   * WhatsApp da loja, CEP/centros de envio, equipe de vendedores, categorias e produtos.
2. Rode o teste de fumaça apontando para o novo site e Convex:
   ```bash
   SITE=https://elevvapharma.site CONVEX_SITE=https://xxxxx.convex.site npm run smoke
   ```

---

## 5. Valor do motoboy (Uber Direct e estimativa por km)

O site mostra o valor do motoboy para CEPs dentro do raio de um centro de envio:

| Situação | O que o cliente vê |
|---|---|
| Uber configurada e atende o endereço | valor da Uber + R$ 5,00 (a margem não aparece) |
| Uber não configurada, fora do ar ou não atende o endereço | R$ 15,00 + R$ 2,00 por km, marcado como **valor estimado** |
| CEP localizado só pelo centro da cidade, sem valor da Uber | sem valor: combinado no WhatsApp |

O site só **cota**; a corrida continua sendo pedida pela equipe. Os valores ficam em `convex/lib/motoboy.ts`.
A fórmula por km é a mesma da matriz, conferida só com corridas de até cerca de 6 km: compare com o preço local antes de publicar.

1. No painel da loja, preencha **CEP, rua, número, bairro, cidade e UF** de cada centro: é o endereço de coleta enviado à Uber.
2. Em `direct.uber.com` › Desenvolvedor › Chaves de API, use as credenciais de **produção** de uma conta com esse mesmo endereço de coleta.
3. Cadastre no Convex **desta filial**: `UBER_CUSTOMER_ID` (ID do usuário), `UBER_CLIENT_ID` e `UBER_CLIENT_SECRET`. Nunca coloque esses valores no código nem na Vercel.
4. Publique o **Convex primeiro** (`npx convex deploy`) e o site depois.
5. Em **Novo pedido**, digite um CEP do raio: se a Uber recusar, o motivo aparece em "Não cotado: Motoboy Uber".

---

## Rotas públicas do proxy `/api` (segurança)

O proxy da Vercel (`api/[...path].ts`) só repassa ao Convex as rotas listadas em `ROTAS_PUBLICAS`:
`/loja/pedido`, `/loja/cliente`, `/loja/frete`, `/rifinha/reservar` e `/sorteio/inscrever`. Qualquer outro caminho
responde 404 e **não** é enviado com o `PROXY_SECRET`. Ao criar uma rota nova em `convex/http.ts`, inclua-a também
nessa lista (e no teste `tests/backend/vercel-api.test.ts`).

`/admin` e `/admin/*` redirecionam no servidor (`vercel.json`) para `/painel/dashboard`, para que "Adicionar à Tela de Início"
crie o app **Elevva Painel** (manifest do painel) e não o app da loja.
