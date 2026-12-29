// Título da aba: o padrão da loja tem de ser o mesmo de index.html e do prerender, e o do produto é cortado igual ao prerender.
import { readFileSync } from 'node:fs'
import { TITULO_LOJA, NOME_LOJA, tituloDe } from '../../src/lib/usePagina'
let f = 0
const ok = (n: string, c: boolean, x = '') => { if (!c) f++; console.log(c ? 'OK ' : 'FALHA', n, c ? '' : x) }
const html = readFileSync('index.html', 'utf8')
ok('index.html usa o título padrão', html.includes(`<title>${TITULO_LOJA}</title>`), html.match(/<title>[^<]*<\/title>/)?.[0])
const pre = readFileSync('scripts/prerender.mjs', 'utf8')
ok('prerender usa o mesmo nome e a mesma frase na home', pre.includes(`'${NOME_LOJA}'`) && pre.includes('`${NOME} | Envio para todo o Brasil`'))
ok('nome curto fica inteiro', tituloDe('Tirzepatida 15 mg') === `Tirzepatida 15 mg | ${NOME_LOJA}`, tituloDe('Tirzepatida 15 mg'))
const longo = 'Produto com um nome muito comprido que passa de cinquenta e dois caracteres'
ok('nome longo corta em 52 com reticências', tituloDe(longo).split(' | ')[0].length === 52 && tituloDe(longo).includes('…'), tituloDe(longo))
console.log(f ? `titulos: ${f} FALHA(S)` : 'titulos: TUDO OK'); if (f) process.exit(1)
