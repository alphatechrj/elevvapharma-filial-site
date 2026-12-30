/**
 * Confere o token do Turnstile (cabeçalho x-turnstile) antes de repassar pedido, reserva da Rifinha e inscrição na lista.
 * Só exige quando a Vercel tem a variável TURNSTILE_SECRET (chave própria desta loja, nunca a da matriz).
 * Se o próprio Cloudflare não responder, deixa passar: os limites por IP do Convex continuam valendo e a venda não trava.
 */
const VERIFICAR = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export type Resultado = { ok: true } | { ok: false; erro: string }

export async function conferirTurnstile(token: string | null, segredo: string | undefined, ip: string): Promise<Resultado> {
  if (!segredo) return { ok: true }
  if (!token || token.length > 2048) return { ok: false, erro: 'Não foi possível confirmar que você não é um robô. Recarregue a página e tente de novo.' }
  let r: Response
  try {
    const corpo = new FormData()
    corpo.append('secret', segredo)
    corpo.append('response', token)
    if (ip) corpo.append('remoteip', ip)
    r = await fetch(VERIFICAR, { method: 'POST', body: corpo })
  } catch {
    return { ok: true }
  }
  if (!r.ok) return { ok: true }
  const j = (await r.json().catch(() => null)) as { success?: boolean } | null
  if (j?.success) return { ok: true }
  return { ok: false, erro: 'Não foi possível confirmar que você não é um robô. Recarregue a página e tente de novo.' }
}
