/**
 * Proxy público na Vercel (Edge Function em /api/*).
 * Repassa as rotas públicas da loja (/api/loja/*, /api/rifinha/*, /api/sorteio/*) para o Convex
 * acrescentando o IP real de quem acessa e o segredo compartilhado (PROXY_SECRET).
 */
import { responderCatalogo } from '../worker/catalogo'
import { chaveDeIp } from '../worker/ip'
import { ROTAS_TURNSTILE } from '../worker/rotasTurnstile'
import { conferirTurnstile } from '../worker/turnstile'

export const config = { runtime: 'edge' }

const LIMITE_CORPO = 64 * 1024 // 64 KB: pedidos reais são bem menores

/** As únicas rotas HTTP públicas do Convex (convex/http.ts). Rota nova lá precisa entrar aqui também. */
const ROTAS_PUBLICAS = new Set(['/loja/pedido', '/loja/cliente', '/loja/frete', '/rifinha/reservar', '/sorteio/inscrever'])

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url)
  // cópia rápida da vitrine: só dados públicos, sem segredo e sem repassar nada de quem acessa
  if (req.method === 'GET' && (url.searchParams.get('__caminho') ?? url.pathname.replace(/^\/api/, '')) === '/catalogo' && process.env.CONVEX_SITE) return responderCatalogo(process.env.CONVEX_SITE)
  if (req.method !== 'POST') return new Response('Método não permitido', { status: 405 })

  const convexSite = process.env.CONVEX_SITE
  const secret = process.env.PROXY_SECRET
  if (!secret || !convexSite) return new Response('Servidor mal configurado', { status: 500 })

  const tamanho = Number(req.headers.get('content-length') ?? 0)
  if (tamanho > LIMITE_CORPO) return new Response('Pedido grande demais', { status: 413 })
  const corpo = await req.arrayBuffer()
  if (corpo.byteLength > LIMITE_CORPO) return new Response('Pedido grande demais', { status: 413 })

  // Na Vercel, x-real-ip / x-forwarded-for trazem o IP real visto pela borda
  const rawIp =
    req.headers.get('x-real-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0] ??
    ''
  const ip = chaveDeIp(rawIp)

  const headers = new Headers()
  const tipo = req.headers.get('content-type')
  if (tipo) headers.set('content-type', tipo)
  const auth = req.headers.get('authorization')
  if (auth) headers.set('authorization', auth)
  headers.set('x-elevva-ip', ip)
  headers.set('x-elevva-secret', secret)

  // O caminho vem do rewrite (/api/x → /api/proxy?__caminho=/x) ou do próprio endereço. Só as rotas públicas conhecidas
  // passam: um __caminho forjado como "@outro-site/x" mudaria o servidor de destino e entregaria o PROXY_SECRET a terceiros.
  const caminhoQ = url.searchParams.get('__caminho')
  url.searchParams.delete('__caminho')
  const path = caminhoQ ?? (url.pathname.startsWith('/api') ? url.pathname.slice('/api'.length) : url.pathname)
  if (!ROTAS_PUBLICAS.has(path)) return new Response('Não encontrado', { status: 404 })
  // proteção contra robôs: só vale depois que a chave TURNSTILE_SECRET desta loja for cadastrada na Vercel
  if (ROTAS_TURNSTILE.has(path)) {
    const t = await conferirTurnstile(req.headers.get('x-turnstile'), process.env.TURNSTILE_SECRET, rawIp.trim())
    if (!t.ok) return new Response(JSON.stringify({ error: t.erro }), { status: 403, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  }
  const destino = convexSite.replace(/\/$/, '') + path + url.search
  const r = await fetch(destino, { method: 'POST', headers, body: corpo })
  const saida = new Headers({
    'content-type': r.headers.get('content-type') ?? 'application/json',
    'cache-control': 'no-store',
  })
  return new Response(r.body, { status: r.status, headers: saida })
}
