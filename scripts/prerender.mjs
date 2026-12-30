/**
 * Pré-renderização leve (roda depois do `vite build`): gera uma página HTML por produto (/p/slug) e por categoria (/c/slug)
 * com título, descrição, canonical, Open Graph e o conteúdo básico já no HTML, para buscadores, redes sociais e leitores
 * que não executam JavaScript. Também reescreve a home com a lista de produtos (links rastreáveis) e o sitemap.xml.
 * O React continua assumindo a página normalmente (o conteúdo do #root é substituído quando o JS carrega).
 * Lê só as consultas públicas do Convex (loja:produtos e loja:categorias). Se o Convex não responder, avisa e mantém as páginas genéricas.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pagina as esqueleto } from '../src/lib/esqueleto.mjs'

const SITE = (process.env.SITE ?? 'https://elevvapharma.site').replace(/\/$/, '')
const DIST = 'dist'
const NOME = 'Elevva Pharma Rio'

function convexUrl() {
  if (process.env.VITE_CONVEX_URL) return process.env.VITE_CONVEX_URL
  for (const f of ['.env.production', '.env.local']) {
    if (!existsSync(f)) continue
    const m = readFileSync(f, 'utf8').match(/^VITE_CONVEX_URL=(.+)$/m)
    if (m) return m[1].trim()
  }
  return null
}

async function consulta(base, path) {
  const r = await fetch(base.replace(/\/$/, '') + '/api/query', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, args: {}, format: 'json' }),
  })
  const j = await r.json()
  if (j.status && j.status !== 'success') throw new Error(`${path}: ${j.errorMessage ?? j.status}`)
  return j.value
}

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const brl = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const corta = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t }
// o Cloudflare serve /p/slug/ (com barra final); /p/slug redireciona para ele, então tudo aponta direto para a versão com barra
const so = (slug) => encodeURIComponent(slug)

/** Troca título, descrição, canonical, Open Graph e Twitter do modelo e põe o conteúdo estático dentro de #root. */
function pagina(modelo, { titulo, descricao, caminho, imagem, corpo, ogTitulo, ogDescricao, imagemAlt, dados, desenho }) {
  const url = SITE + caminho
  let h = modelo
  const troca = (re, novo) => { if (!re.test(h)) throw new Error('modelo sem ' + re); h = h.replace(re, () => novo) }
  troca(/<title>[^<]*<\/title>/, `<title>${esc(titulo)}</title>`)
  troca(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(descricao)}" />\n    <link rel="canonical" href="${esc(url)}" />`)
  troca(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(ogTitulo ?? titulo)}" />`)
  troca(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(ogDescricao ?? descricao)}" />`)
  troca(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${esc(url)}" />`)
  troca(/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(ogTitulo ?? titulo)}" />`)
  troca(/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${esc(ogDescricao ?? descricao)}" />`)
  if (dados) h = h.replace('</head>', () => `  <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...dados }).replace(/</g, '\\u003c')}</script>\n  </head>`)
  if (imagemAlt && imagem) {
    // a foto do produto não tem 1200x630: sem a medida errada, a prévia do link não sai cortada
    h = h.replace(/\s*<meta property="og:image:(width|height)"[^>]*>/g, '')
    h = h.replace(/(<meta property="og:image:alt" content=")[^"]*/, (_, a) => a + esc(imagemAlt))
  }
  if (imagem) {
    h = h.replace(/(<meta property="og:image" content=")[^"]*(" \/>)/, (_, a, b) => a + esc(imagem) + b)
    h = h.replace(/(<meta name="twitter:image" content=")[^"]*(" \/>)/, (_, a, b) => a + esc(imagem) + b)
  }
  troca(/<div id="root"><\/div>/, `<div id="root" style="min-height:100vh"><div style="position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0">${corpo}</div>${desenho ? esqueleto(desenho === 'vitrine') : ''}</div>`)
  // a cópia da vitrine (worker/catalogo.ts) desce junto com o JavaScript; o mesmo pedido é feito por `catalogoRapido` (src/lib/api/convexApi.ts)
  if (desenho) troca(/<\/head>/, '<link rel="preload" href="/api/catalogo" as="fetch" crossorigin="anonymous"></head>')
  return h
}

const lista = (produtos) => produtos.length
  ? `<ul>${produtos.map((p) => `<li><a href="/p/${so(p.slug)}/">${esc(p.nome)}</a> — ${esc(brl(p.preco_venda))}</li>`).join('')}</ul>` : ''

// dados estruturados (schema.org): trilha "loja > categoria > produto" e lista de produtos, na ordem da loja
const trilha = (itens) => ({ '@type': 'BreadcrumbList', itemListElement: itens.map(([name, caminho], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + caminho })) })
const colecao = (name, caminho, itens) => ({ '@type': 'CollectionPage', name, url: SITE + caminho, inLanguage: 'pt-BR',
  mainEntity: { '@type': 'ItemList', numberOfItems: itens.length, itemListElement: itens.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.nome, url: `${SITE}/p/${so(p.slug)}/` })) } })

// app.html: a loja para os endereços que só existem no React (carrinho, pedido…; lista em vercel.json > rewrites).
// 404.html: a Vercel entrega com status 404 em qualquer outro endereço, e o React mostra "Página não encontrada".
// Gravados antes de falar com o Convex: sem eles, essas páginas não abririam.
for (const f of ['app.html', '404.html']) writeFileSync(join(DIST, f), readFileSync(join(DIST, 'index.html'), 'utf8'))

const base = convexUrl()
// PRERENDER_OBRIGATORIO=1 (deploy automático): se faltar dado, o build FALHA em vez de publicar páginas genéricas por cima das boas
const falhou = (msg) => { console.warn('prerender: ' + msg + (process.env.PRERENDER_OBRIGATORIO ? '' : '; mantendo as páginas genéricas.')); process.exit(process.env.PRERENDER_OBRIGATORIO ? 1 : 0) }
if (!base) falhou('VITE_CONVEX_URL não encontrado')

let produtos, categorias, configuracoes
try {
  produtos = (await consulta(base, 'loja:produtos')).filter((p) => p.ativo && p.slug)
  categorias = (await consulta(base, 'loja:categorias')).filter((c) => c.ativo && c.slug)
  configuracoes = await consulta(base, 'loja:configuracoes').catch(() => null)
} catch (e) {
  falhou('não foi possível ler os dados do Convex (' + e.message + ')')
}
if (process.env.PRERENDER_OBRIGATORIO && !produtos.length) falhou('o Convex devolveu 0 produtos')

// o modelo das páginas é a home ORIGINAL do build (lida antes de a home ser sobrescrita)
const modelo = readFileSync(join(DIST, 'index.html'), 'utf8')
const grava = (caminho, html) => {
  const dir = join(DIST, caminho)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'index.html'), html)
}

// a 1ª foto da vitrine é o que mais demora a aparecer na home: este aviso faz o navegador buscá-la junto com o HTML, sem esperar o
// JavaScript e o Convex. Tamanhos iguais aos de srcSetFoto (src/lib/imagem.ts) e `sizes` igual ao de ProductVisual; a ordem é a da
// vitrine (HomePage: ordemDaLoja, com estoque). Se a ordem mudar depois, só se perde o adiantamento.
const primeiro = [...produtos].sort((a, b) => a.ordem - b.ordem || Number(b.destaque) - Number(a.destaque) || a.nome.localeCompare(b.nome, 'pt-BR')).find((p) => p.estoque > 0)
const foto = primeiro?.images?.[0]?.url
const avisoFoto = foto?.startsWith(base.replace(/\/$/, '') + '/api/storage/')
  ? `<link rel="preload" as="image" fetchpriority="high" imagesizes="(max-width: 640px) 50vw, 320px" imagesrcset="${[256, 384, 640, 828, 1080, 1200]
    .map((w) => `/_vercel/image?url=${encodeURIComponent(foto)}&amp;w=${w}&amp;q=88 ${w}w`).join(', ')}" />` : ''

// home (sobrescreve dist/index.html)
writeFileSync(join(DIST, 'index.html'), pagina(modelo, {
  titulo: `${NOME} | Envio para todo o Brasil`,
  descricao: 'Catálogo Elevva Pharma Rio. Pedido online, Pix ou cartão e envio para todo o Brasil.',
  caminho: '/',  ogTitulo: 'Elevva Pharma',  ogDescricao: 'Compre ou só faça uma cotação: veja preços e calcule o frete sem compromisso.',
  corpo: `<main><h1>${esc(NOME)}</h1><p>Catálogo e pedidos online, com atendimento pelo WhatsApp.</p>`
    + (categorias.length ? `<nav><ul>${categorias.map((c) => `<li><a href="/c/${so(c.slug)}/">${esc(c.nome)}</a></li>`).join('')}</ul></nav>` : '')
    + lista(produtos) + '</main>',
  dados: colecao(NOME, '/', produtos), desenho: 'vitrine',
}).replace('</title>', () => `</title>\n    ${avisoFoto}`))

// dinâmicas (rifinha e lista misteriosa): cada uma com o próprio cartão de prévia no WhatsApp/redes, separado da loja
const dinamicas = [
  { caminho: 'rifinha', titulo: `Rifinha | ${NOME}`, descricao: 'Escolha seus números, reserve o seu e participe da Rifinha Elevva.', imagem: '/og-rifinha.jpg', h1: 'Rifinha' },
  { caminho: 'lista-misteriosa', titulo: `Lista misteriosa | ${NOME}`, descricao: 'Entre na lista misteriosa da Elevva e concorra. É só informar nome e telefone.', imagem: '/og-lista-misteriosa.jpg', h1: 'Lista misteriosa' },
]
// política de privacidade: o texto completo vem do React (src/features/catalog/PrivacidadePage.tsx)
const institucionais = [
  { caminho: 'privacidade', titulo: `Política de privacidade | ${NOME}`, descricao: 'Saiba quais dados pessoais a Elevva Pharma Rio recebe pelo site, para que usa, com quem compartilha e como exercer os seus direitos pela LGPD.', imagem: '/og-image.jpg', h1: 'Política de privacidade' },
]
for (const d of [...dinamicas, ...institucionais]) {
  grava(d.caminho, pagina(modelo, {
    titulo: d.titulo, descricao: d.descricao, caminho: `/${d.caminho}/`, imagem: SITE + d.imagem,
    corpo: `<main><h1>${esc(d.h1)}</h1><p>${esc(d.descricao)}</p></main>`,
  }))
}

for (const p of produtos) {
  const cat = categorias.find((c) => c.id === p.category_id)
  const img = p.images?.slice().sort((a, b) => a.ordem - b.ordem)[0]?.url
  const desc = `${p.nome} por ${brl(p.preco_venda)}. ${corta(p.descricao, 110)} Pix ou cartão e envio para todo o Brasil.`
  grava(join('p', p.slug), pagina(modelo, {
    titulo: `${corta(p.nome, 52)} | ${NOME}`,
    descricao: corta(desc, 158),
    caminho: `/p/${so(p.slug)}/`,
    imagem: img && /^https:\/\//.test(img) ? img : null,
    imagemAlt: p.nome, desenho: 'topo',
    dados: trilha([[NOME, '/'], ...(cat ? [[cat.nome, `/c/${so(cat.slug)}/`]] : []), [p.nome, `/p/${so(p.slug)}/`]]),
    corpo: `<main><nav><a href="/">${esc(NOME)}</a>${cat ? ` › <a href="/c/${so(cat.slug)}/">${esc(cat.nome)}</a>` : ''}</nav>`
      + `<h1>${esc(p.nome)}</h1><p>${esc(brl(p.preco_venda))}</p>${p.descricao ? `<p>${esc(p.descricao)}</p>` : ''}</main>`,
  }))
}

for (const c of categorias) {
  const doGrupo = produtos.filter((p) => p.category_id === c.id)
  grava(join('c', c.slug), pagina(modelo, {
    titulo: `${corta(c.nome, 50)} | ${NOME}`,
    descricao: corta(`${c.nome} na Elevva Pharma Rio: veja preços, peça online e receba em todo o Brasil.`, 158),
    caminho: `/c/${so(c.slug)}/`,
    corpo: `<main><nav><a href="/">${esc(NOME)}</a></nav><h1>${esc(c.nome)}</h1>${lista(doGrupo)}</main>`, desenho: 'vitrine',
    dados: { '@graph': [trilha([[NOME, '/'], [c.nome, `/c/${so(c.slug)}/`]]), colecao(c.nome, `/c/${so(c.slug)}/`, doGrupo)] },
  }))
}

// sitemap com tudo o que é público e indexável
// a rifinha e a lista misteriosa pedem "noindex" (usePagina), então ficam fora do sitemap
const urls = ['/', '/privacidade/', ...categorias.map((c) => `/c/${so(c.slug)}/`), ...produtos.map((p) => `/p/${so(p.slug)}/`)]
writeFileSync(join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
  + urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join('\n') + '\n</urlset>\n')

console.log(`prerender: home + ${produtos.length} produtos + ${categorias.length} categorias + sitemap (${urls.length} URLs)`)
