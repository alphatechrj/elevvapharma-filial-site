// Fotos servidas otimizadas pela Vercel (menos tráfego no Convex). Larguras precisam bater com vercel.json.
import { fotoOtimizada, srcSetFoto, ehFotoDoStorage, LARGURAS } from '../../src/lib/imagem'
import { readFileSync } from 'node:fs'
let f = 0
const ok = (n: string, c: boolean, x = '') => { if (!c) f++; console.log(c ? 'OK ' : 'FALHA', n, c ? '' : x) }
const CX = 'https://confident-peccary-119.convex.cloud'
const foto = CX + '/api/storage/0f0e-1234_abcd'
const u = fotoOtimizada(foto, 300, CX)
ok('foto do Storage vira /_vercel/image com largura arredondada para cima (300 → 384)', u === `/_vercel/image?url=${encodeURIComponent(foto)}&w=384&q=70`, u)
ok('largura maior que o máximo usa 1080', fotoOtimizada(foto, 5000, CX).includes('&w=1080&'))
ok('foto que não é do Storage (logo, demonstração) fica como está', fotoOtimizada('/elevva-512.webp', 640, CX) === '/elevva-512.webp')
ok('sem endereço do Convex (modo demonstração): foto original', fotoOtimizada(foto, 640, '') === foto)
ok('outro site com caminho parecido não é otimizado', !ehFotoDoStorage('https://outro.convex.cloud/api/storage/x', CX))
const ss = srcSetFoto(foto, 640, CX) ?? ''
ok('srcSet só com larguras de 256 até o máximo', ss.split(', ').length === 3 && /w=256.* 256w/.test(ss) && /w=640.* 640w/.test(ss) && !/w=828/.test(ss), ss)
const cfg = JSON.parse(readFileSync('vercel.json', 'utf8')).images
ok('vercel.json permite todas as larguras usadas', LARGURAS.every((w) => cfg.sizes.includes(w)), JSON.stringify(cfg.sizes))
ok('vercel.json permite a qualidade usada (70)', cfg.qualities.includes(70))
ok('vercel.json só aceita fotos do Convex desta loja', cfg.remotePatterns.length === 1 && cfg.remotePatterns[0].hostname === new URL(CX).hostname && new RegExp(cfg.remotePatterns[0].pathname).test('/api/storage/0f0e-1234_abcd') && !new RegExp(cfg.remotePatterns[0].pathname).test('/api/query'))
ok('cache da Vercel de 31 dias', cfg.minimumCacheTTL >= 2_592_000)
console.log(f ? `foto-otimizada: ${f} FALHA(S)` : 'foto-otimizada: TUDO OK'); if (f) process.exit(1)
