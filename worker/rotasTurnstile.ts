/** Rotas públicas (sem /api) que exigem o token do Turnstile quando a Vercel tem TURNSTILE_SECRET. Usado pelo site e por api/[...path].ts. */
export const ROTAS_TURNSTILE: ReadonlySet<string> = new Set(['/loja/pedido', '/rifinha/reservar', '/sorteio/inscrever'])
