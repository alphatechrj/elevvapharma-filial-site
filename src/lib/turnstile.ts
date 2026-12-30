/**
 * Turnstile (Cloudflare): confirma que quem envia pedido, reserva da Rifinha ou inscrição na lista é uma pessoa.
 * Quase sempre é invisível; só aparece uma caixinha no rodapé quando o Cloudflare desconfia.
 * Sem VITE_TURNSTILE_SITE_KEY no build, não faz nada (api/[...path].ts só exige o token quando existe TURNSTILE_SECRET).
 */
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

interface Turnstile {
  render(el: HTMLElement, o: Record<string, unknown>): string
  remove(id: string): void
}

let carregando: Promise<Turnstile> | null = null
function carregar(): Promise<Turnstile> {
  const w = window as unknown as { turnstile?: Turnstile }
  if (w.turnstile) return Promise.resolve(w.turnstile)
  carregando ??= new Promise<Turnstile>((ok, falha) => {
    const s = document.createElement('script')
    s.src = SCRIPT; s.async = true
    s.onload = () => (w.turnstile ? ok(w.turnstile) : falha(new Error('turnstile')))
    s.onerror = () => { carregando = null; falha(new Error('turnstile')) }
    document.head.appendChild(s)
  })
  return carregando
}

/** Já começa a baixar o script (ex.: ao abrir o checkout), para o envio não esperar. */
export function prepararTurnstile() { if (SITE_KEY && typeof window !== 'undefined') carregar().catch(() => undefined) }

/** Token de uso único para mandar no cabeçalho x-turnstile. null = sem Turnstile configurado ou não deu para obter. */
export async function tokenTurnstile(acao: string): Promise<string | null> {
  if (!SITE_KEY || typeof window === 'undefined') return null
  let t: Turnstile
  try { t = await carregar() } catch { return null }
  return new Promise((ok) => {
    const caixa = document.createElement('div')
    caixa.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:2147483647'
    document.body.appendChild(caixa)
    let id: string | undefined
    let feito = false
    const fim = (v: string | null) => {
      if (feito) return
      feito = true
      clearTimeout(limite)
      if (id) try { t.remove(id) } catch { /* já removido */ }
      caixa.remove()
      ok(v)
    }
    const limite = setTimeout(() => fim(null), 60_000)
    try {
      id = t.render(caixa, {
        sitekey: SITE_KEY, action: acao, appearance: 'interaction-only', language: 'pt-br',
        callback: (tok: string) => fim(tok), 'error-callback': () => fim(null), 'expired-callback': () => fim(null), 'timeout-callback': () => fim(null),
      })
    } catch { fim(null) }
  })
}
