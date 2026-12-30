/**
 * Uber Direct: só a COTAÇÃO do motoboy, em tempo real. O site nunca pede a corrida.
 *
 * Variáveis de ambiente (painel do Convex da FILIAL › Settings › Environment Variables), copiadas de
 * direct.uber.com › Desenvolvedor › Chaves de API (credenciais de PRODUÇÃO):
 *   UBER_CUSTOMER_ID     = "ID do usuário"
 *   UBER_CLIENT_ID       = "ID de cliente do desenvolvedor"
 *   UBER_CLIENT_SECRET   = "Client Secret"
 *   UBER_API_BASE (opcional) = endereço da API; padrão https://api.uber.com
 * A COLETA é sempre o centro de envio que atende o CEP (o mesmo endereço cadastrado na conta do Uber Direct).
 * Sem as três primeiras, a Uber não é chamada e o motoboy sai com o preço estimado por km (convex/lib/motoboy.ts).
 *
 * O cliente vê o valor da Uber + MARGEM_MOTOBOY (não exibida). A taxa pura da Uber só vai para o log do Convex.
 */
import { v } from 'convex/values'
import { internalMutation, internalQuery, type ActionCtx } from './_generated/server'
import { internal } from './_generated/api'
import { cent } from './lib/regras'
import { MARGEM_MOTOBOY } from './lib/motoboy'

/** A Uber funciona, mas não entrega nesse endereço (diferente de falha passageira, credencial errada etc.). */
export const foraDaAreaUber = (msg: string) => /\baddress_undeliverable\b/.test(msg)
const TIMEOUT_MS = 8000
const NOME_TOKEN = 'uber_direct'

const env = (nome: 'CLIENT_ID' | 'CLIENT_SECRET' | 'CUSTOMER_ID') =>
  (process.env[`UBER_${nome}`] || '').trim()
/** Base da API sem barra final e sem /v1 (aceita os dois jeitos de cadastrar). */
const apiBase = () => (process.env.UBER_API_BASE || 'https://api.uber.com').trim().replace(/\/+$/, '').replace(/\/v1$/, '')

export const uberLigado = () => !!(env('CLIENT_ID') && env('CLIENT_SECRET') && env('CUSTOMER_ID'))

function comTempo<T>(p: Promise<T>, ms = TIMEOUT_MS): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined
  const limite = new Promise<T>((_, rej) => { t = setTimeout(() => rej(new Error(`Uber Direct: tempo esgotado (${ms / 1000}s)`)), ms) })
  return Promise.race([p, limite]).finally(() => clearTimeout(t))
}

// ───────────── token (vale ~30 dias; a Uber limita quantos se pedem por hora, então fica guardado) ─────────────

export const tokenGuardado = internalQuery({
  args: {},
  handler: async (ctx) => {
    const t = await ctx.db.query('integracao_tokens').withIndex('por_nome', (q) => q.eq('nome', NOME_TOKEN)).first()
    return t && t.expira_em > Date.now() + 60 * 60_000 ? t.token : null
  },
})
export const guardarToken = internalMutation({
  args: { token: v.string(), expira_em: v.number() },
  handler: async (ctx, a) => {
    const t = await ctx.db.query('integracao_tokens').withIndex('por_nome', (q) => q.eq('nome', NOME_TOKEN)).first()
    if (t) await ctx.db.patch(t._id, { token: a.token, expira_em: a.expira_em })
    else await ctx.db.insert('integracao_tokens', { nome: NOME_TOKEN, token: a.token, expira_em: a.expira_em })
  },
})

async function novoToken(ctx: ActionCtx): Promise<string> {
  const corpo = new URLSearchParams({
    client_id: env('CLIENT_ID'), client_secret: env('CLIENT_SECRET'),
    grant_type: 'client_credentials', scope: 'eats.deliveries',
  })
  const r = await comTempo(fetch('https://auth.uber.com/oauth/v2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: corpo.toString(),
  }))
  const j: any = await r.json().catch(() => null)
  if (!r.ok || !j?.access_token) throw new Error(`Uber Direct token ${r.status}: ${j?.error ?? ''} ${j?.error_description ?? ''}`.trim())
  const expira = Date.now() + Number(j.expires_in ?? 2_592_000) * 1000
  await ctx.runMutation(internal.uberDirect.guardarToken, { token: String(j.access_token), expira_em: expira })
  return String(j.access_token)
}

// ───────────── cotação ─────────────

export type DestinoUber = { logradouro?: string; bairro?: string; cidade?: string; uf?: string; cep: string; lat?: number; lng?: number }
export type CotacaoUber = { valor: number; taxa_uber: number; prazo_min: number | null }

/** Endereço de coleta: o do centro de envio. Centros de SP e do RJ ficam longe demais um do outro para a Uber. */
export type OrigemUber = { cep: string; logradouro?: string | null; numero?: string | null; bairro?: string | null; cidade?: string | null; uf?: string | null; lat?: number | null; lng?: number | null }
export function enderecoColeta(c: OrigemUber) {
  const cep = c.cep.replace(/\D/g, '')
  const rua = [[c.logradouro, c.numero].filter(Boolean).join(', '), c.bairro].filter(Boolean).join(' - ') || c.cidade || cep
  return { street_address: [rua], city: c.cidade ?? '', state: c.uf ?? '', zip_code: `${cep.slice(0, 5)}-${cep.slice(5)}`, country: 'BR' }
}

/** Endereço de entrega no formato da Uber. Só temos o CEP: rua e bairro vêm do ViaCEP, e as coordenadas ajudam a Uber. */
export function enderecoUber(d: DestinoUber) {
  const cep = d.cep.replace(/\D/g, '')
  const rua = [d.logradouro, d.bairro].filter(Boolean).join(', ') || d.cidade || cep
  return { street_address: [rua], city: d.cidade ?? '', state: d.uf ?? '', zip_code: `${cep.slice(0, 5)}-${cep.slice(5)}`, country: 'BR' }
}

/** Cota a corrida na Uber Direct. Lança erro se a Uber não cotar (fora da área, credencial errada, etc.). */
export async function cotarUber(ctx: ActionCtx, d: DestinoUber, coleta: OrigemUber): Promise<CotacaoUber> {
  const cliente = env('CUSTOMER_ID')
  const corpo = JSON.stringify({
    pickup_address: JSON.stringify(enderecoColeta(coleta)),
    dropoff_address: JSON.stringify(enderecoUber(d)),
    ...(d.lat != null && d.lng != null ? { dropoff_latitude: d.lat, dropoff_longitude: d.lng } : {}),
  })
  const pedir = (token: string) => comTempo(fetch(`${apiBase()}/v1/customers/${encodeURIComponent(cliente)}/delivery_quotes`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: corpo,
  }))
  let token: string | null = await ctx.runQuery(internal.uberDirect.tokenGuardado, {})
  let r = await pedir(token ?? (token = await novoToken(ctx)))
  if (r.status === 401) r = await pedir(await novoToken(ctx))   // token revogado ou trocado: pede outro uma vez
  const j: any = await r.json().catch(() => null)
  if (!r.ok) throw new Error(`Uber Direct ${r.status}: ${j?.code ?? ''} ${j?.message ?? ''}`.trim())
  const taxa = Number(j?.fee) / 100   // a Uber devolve em centavos
  if (!(taxa > 0)) throw new Error('Uber Direct: cotação sem valor')
  const prazo = Number(j?.duration)
  return { valor: cent(taxa + MARGEM_MOTOBOY), taxa_uber: cent(taxa), prazo_min: prazo > 0 ? Math.round(prazo) : null }
}
