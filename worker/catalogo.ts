/**
 * GET /api/catalogo: produtos, categorias, configurações públicas e reservas numa resposta só (uns 5 KB), guardada por 1 minuto na Vercel.
 * O HTML da loja manda o navegador buscá-la já no começo, junto com o JavaScript: a vitrine aparece sem esperar a conexão com o Convex.
 * São as mesmas consultas públicas que qualquer visitante faz, sem login. Logo depois o site relê tudo direto do Convex, e o pedido
 * sempre usa o preço e o estoque do banco. Se algo falhar aqui, responde 503 e o site segue só com o Convex, como antes.
 */
export const VALE_SEG = 60
const PRAZO_MS = 4000

export async function lerCatalogo(base: string, agora = Date.now()): Promise<string | null> {
  const consulta = async (path: string, args: Record<string, unknown> = {}) => {
    const r = await fetch(base.replace(/\/$/, '') + '/api/query', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, args, format: 'json' }), signal: AbortSignal.timeout(PRAZO_MS),
    })
    const j = (await r.json()) as { status?: string; value?: unknown }
    if (!r.ok || j.status !== 'success') throw new Error(path)
    return j.value
  }
  try {
    const [products, categories, settings, reservations] = await Promise.all([
      consulta('loja:produtos'), consulta('loja:categorias'), consulta('loja:configuracoes'), consulta('loja:reservas', { agora: Math.floor(agora / 60_000) * 60_000 }),
    ])
    // vitrine vazia nunca é guardada: seria mostrada a todo mundo por 1 minuto
    if (!Array.isArray(products) || !products.length || !Array.isArray(categories) || !settings || !Array.isArray(reservations)) return null
    return JSON.stringify({ products, categories, settings, reservations })
  } catch { return null }
}

export async function responderCatalogo(convexSite: string): Promise<Response> {
  const tipo = { 'content-type': 'application/json', 'x-content-type-options': 'nosniff' }
  const corpo = await lerCatalogo(convexSite.replace(/\/$/, '').replace(/\.convex\.site$/, '.convex.cloud'))
  if (!corpo) return new Response('{}', { status: 503, headers: { ...tipo, 'cache-control': 'no-store' } })
  // quem guarda é a Vercel, por 1 minuto; o aparelho do cliente sempre pergunta de novo na próxima visita
  return new Response(corpo, { headers: { ...tipo, 'cache-control': 'public, max-age=0, must-revalidate', 'vercel-cdn-cache-control': `max-age=${VALE_SEG}` } })
}
