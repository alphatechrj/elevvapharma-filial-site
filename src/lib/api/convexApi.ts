/**
 * Implementação do contrato `Api` com o Convex. As telas não mudam.
 *  • Consultas e ações da equipe: cliente Convex (WebSocket), com o token do login.
 *  • Pedido, cliente recorrente e cotação do site: rotas HTTP (convex/http.ts), que conhecem o IP (limite anti-abuso).
 *  • Login: Convex Auth 2 (usuário = e-mail). A sessão fica no navegador e é renovada sozinha.
 */
import { ConvexClient, ConvexHttpClient } from 'convex/browser'
import { ConvexError } from 'convex/values'
import { AuthClient, defaultStorage } from '@convex-dev/auth/browser'
import { api as fn } from '../../../convex/_generated/api'
import type { Api } from './types'
import type { Category, Product, Profile, Settings } from '../types'
import { prepareImage } from '../image'
import { tokenTurnstile } from '../turnstile'
import { ROTAS_TURNSTILE } from '../../../worker/rotasTurnstile'
import { TOTAL_PADRAO, type RifinhaApi } from './rifinha'
import type { SorteioApi } from './sorteio'
import type { ArrematesApi } from './arremates'
import type { IaApi } from './ia'
import { makeParcelamentoConvex } from './parcelamento'

/** Traduz mensagens técnicas para português (mesmas regras da v1, adaptadas ao Convex). */
const PT: [RegExp, string][] = [
  // a conexão com o servidor caiu no meio de uma ação (comum no celular quando a espera é longa ou a tela apaga)
  [/Connection lost while action was in flight/i, 'A conexão caiu enquanto o pedido era processado. Confira a internet e tente de novo'],
  [/Failed to fetch|NetworkError|Load failed|WebSocket/i, 'Sem conexão com o servidor. Verifique a internet'],
  [/payload too large|exceeded the maximum allowed size|too large/i, 'Arquivo muito grande (máx. 5 MB)'],
]
function friendly(msg: string) {
  const limpo = String(msg ?? '')
    .replace(/^\[CONVEX [^\]]*\]\s*/, '').replace(/\[Request ID: [^\]]*\]\s*/, '').replace(/^Server Error\s*/, '')
    .replace(/^(Uncaught )?Error:\s*/, '').split('\n')[0].replace(/\s+at .*$/, '').trim()
  for (const [re, pt] of PT) if (re.test(limpo)) return pt
  return limpo || 'Não foi possível concluir. Tente de novo.'
}
async function tenta<T>(p: Promise<T>): Promise<T> {
  try { return await p } catch (e) {
    // Em produção o Convex esconde a mensagem de erros comuns; as regras de negócio usam ConvexError, cuja mensagem chega aqui
    if (e instanceof ConvexError && typeof e.data === 'string') throw new Error(friendly(e.data))
    throw new Error(friendly((e as Error)?.message ?? String(e)))
  }
}
const ERRO_LOGIN: Record<string, string> = {
  INVALID_CREDENTIALS: 'E-mail ou senha inválidos', USER_NOT_FOUND: 'E-mail ou senha inválidos',
  RATE_LIMITED: 'Muitas tentativas. Aguarde um minuto e tente de novo',
  PASSWORD_TOO_SHORT: 'E-mail ou senha inválidos', PASSWORD_HAS_SURROUNDING_WHITESPACE: 'A senha não pode começar nem terminar com espaço',
}

const comFotosEmOrdem = (p: Product): Product => ({ ...p, images: [...(p.images ?? [])].sort((x, y) => x.ordem - y.ordem) })

export function createConvexApi(url: string, siteUrl: string): Api {
  const cx = new ConvexClient(url)
  // Renovar/encerrar a sessão NÃO pode passar pelo `cx`: ele fica parado esperando o token enquanto renova
  // (um esperaria o outro para sempre). Por isso usa um cliente HTTP separado, sem login.
  const semLogin = new ConvexHttpClient(url)

  // ───── sessão (Convex Auth 2) ─────
  const auth = new AuthClient({
    mode: 'spa', storage: defaultStorage(), storageNamespace: url,
    authApi: {
      refreshSession: (refreshToken) => semLogin.mutation(fn.auth.refreshSession, { refreshToken }),
      signOut: async (refreshToken) => { await semLogin.mutation(fn.auth.signOut, { refreshToken }) },
    },
  })
  const pronto = auth.init()
  cx.setAuth(auth.fetchAccessToken)
  const ouvintes = new Set<() => void>()
  let logadoAntes: boolean | null = null
  auth.subscribe(() => {
    const s = auth.getSnapshot()
    if (s.isLoading || s.isAuthenticated === logadoAntes) return
    logadoAntes = s.isAuthenticated
    cx.setAuth(auth.fetchAccessToken)
    ouvintes.forEach((cb) => cb())
  })

  const q = async <T>(ref: any, args: any = {}): Promise<T> => { await pronto; return tenta(cx.query(ref, args)) as Promise<T> }
  const m = async <T>(ref: any, args: any = {}): Promise<T> => { await pronto; return tenta(cx.mutation(ref, args)) as Promise<T> }
  const a = async <T>(ref: any, args: any = {}): Promise<T> => { await pronto; return tenta(cx.action(ref, args)) as Promise<T> }

  /** Token de acesso válido por pelo menos mais 30 s (renova se estiver vencendo); null = visitante. */
  async function tokenValido(): Promise<string | null> {
    let token = auth.getAccessToken()
    if (!token) return null
    try {
      const exp = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp as number
      if (exp * 1000 < Date.now() + 30_000) token = await auth.fetchAccessToken({ forceRefreshToken: true })
    } catch { /* token ilegível: o servidor trata como visitante */ }
    return token
  }

  /** Rota HTTP do site (manda o token se a pessoa da equipe estiver logada). */
  async function http<T>(path: string, body: unknown): Promise<{ status: number; data: T }> {
    await pronto
    const token = await tokenValido()
    // envios públicos que robôs poderiam abusar levam o token do Turnstile (api/[...path].ts confere)
    const humano = ROTAS_TURNSTILE.has(path) ? await tokenTurnstile(path.slice(1).replace(/\//g, '_')) : null
    const r = await fetch(siteUrl.replace(/\/$/, '') + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(humano ? { 'x-turnstile': humano } : {}) },
      body: JSON.stringify(body),
    })
    return { status: r.status, data: (await r.json().catch(() => ({}))) as T }
  }

  /** Envia um arquivo para o storage do Convex e devolve o id. */
  async function enviarArquivo(urlEnvio: string, arquivo: Blob) {
    const r = await fetch(urlEnvio, { method: 'POST', headers: { 'Content-Type': arquivo.type || 'application/octet-stream' }, body: arquivo })
    if (!r.ok) throw new Error('Não foi possível enviar a imagem. Tente de novo.')
    return (await r.json()).storageId as string
  }

  /** Hora atual arredondada ao minuto: o servidor usa nas consultas que dependem do relógio (cache de no máximo 1 min). */
  const minuto = () => Math.floor(Date.now() / 60_000) * 60_000

  const pendente = (nome: string) => () => Promise.reject(new Error(`"${nome}" ainda não foi migrado para o Convex`))

  const impl: Partial<Api> = {
    mode: 'convex' as Api['mode'],

    // ───── público ─────
    async catalogoRapido() {
      const r = await fetch(siteUrl.replace(/\/$/, '') + '/catalogo')
      if (!r.ok) return null
      const c = await r.json()
      return c?.products?.length ? { ...c, products: c.products.map(comFotosEmOrdem) } : null
    },
    async getSettings() { return q<Settings>(fn.loja.configuracoes) },
    async listCategories(includeInactive) { return q<Category[]>(fn.loja.categorias, { incluirInativas: !!includeInactive }) },
    async listProducts(includeInactive) {
      const rows = await q<Product[]>(fn.loja.produtos, { incluirInativos: !!includeInactive })
      return rows.map(comFotosEmOrdem)
    },
    async listReservations() { return q(fn.loja.reservas, { agora: minuto() }) },
    async listPublicSellers() { return q(fn.equipe.vendedoresPublicos) },
    async businessStatus() { return q(fn.loja.horario, { agora: minuto() }) },
    async getOrderLink(token) { return q(fn.loja.linkPedido, { token, agora: minuto() }) },
    async lookupCustomer(telefone) {
      const r = await http<any>('/loja/cliente', { telefone })
      return r.status === 200 ? r.data : { found: false }
    },
    async createOrder({ chave_envio, ...input }) {
      if (input.canal === 'vendedor') return m(fn.loja.criarPedidoEquipe, { pedido: input })
      const r = await http<any>('/loja/pedido', { pedido: input, chave_envio })
      if (r.status !== 200) throw new Error(friendly(r.data?.error ?? 'Não foi possível enviar o pedido. Tente de novo.'))
      return r.data
    },
    async quoteShipping(cep, items, telefoneEnderecoSalvo) {
      const fallback = (motivo: string) => ({ quote_id: null, modalidade: 'a_combinar' as const, motivo, centro: null, distancia_km: null, sedex: null })
      try {
        const r = await http<any>('/loja/frete', telefoneEnderecoSalvo ? { telefone: telefoneEnderecoSalvo, items } : { cep, items })
        if (r.data?.erro === 'cep_invalido') return { ...fallback(r.data.mensagem), modalidade: 'invalido' as const, mensagem: r.data.mensagem }
        if (r.status !== 200) return fallback(r.data?.mensagem ?? 'Falha ao consultar o frete')
        return r.data
      } catch {
        return fallback('Falha ao consultar o frete')
      }
    },
    async quoteShippingOptions(cep, items, opts) {
      const vazio = (erro: string) => ({ quote_id: null, opcoes: [], motoboy: null, erros: [{ centro: 'todos', erro }] })
      try {
        const r = await a<any>(fn.frete.opcoes, { cep, items, ...(opts ?? {}) })
        if (r.erro) return vazio(r.mensagem)
        return r
      } catch (e) {
        return vazio((e as Error).message || 'Falha ao consultar o frete')
      }
    },

    // ───── login ─────
    async signIn(email, password) {
      await pronto
      const r = await semLogin.mutation(fn.auth.signInWithUsernamePassword, { username: email.trim().toLowerCase(), password })
      if (r.status !== 'complete') throw new Error(ERRO_LOGIN[r.userError.error] ?? 'E-mail ou senha inválidos')
      await auth.setSession(r.tokens)
      const p = await q<Profile | null>(fn.equipe.atual)
      if (!p) { await auth.signOut(); throw new Error('Usuário desativado. Fale com o ADM') }
    },
    async signOut() { await pronto; await auth.signOut() },
    async currentProfile() {
      await pronto
      if (!auth.getSnapshot().isAuthenticated) return null
      try { return await q<Profile | null>(fn.equipe.atual) } catch { return null }
    },
    onAuthChange(cb) { ouvintes.add(cb); return () => { ouvintes.delete(cb) } },

    // ───── equipe ─────
    async listStaff() { return q(fn.equipe.listar) },
    async createSeller(s) { await m(fn.equipe.criar, { email: s.email, password: s.password, nome: s.nome, whatsapp: s.whatsapp, role: s.role }) },
    async updateSeller(id, nome, whatsapp) { await m(fn.equipe.atualizar, { id, nome, whatsapp }) },
    async setSellerActive(id, ativo) { await m(fn.equipe.definirAtivo, { id, ativo }) },
    async removeSeller(id) { await m(fn.equipe.remover, { id }) },
    async resetSellerPassword(id, password) { await m(fn.equipe.redefinirSenha, { id, password }) },
    async setSellerFlag(userId, vende) { await m(fn.equipe.definirVende, { id: userId, vende }) },
    async setAbsent(userId, ausente) { await m(fn.equipe.definirAusente, { id: userId, ausente }) },
    async setMyMenu(menu) { await m(fn.equipe.definirMenu, { menu: menu ?? null }) },
    async setMyAvatar(foto) {
      let storageId: string | null = null
      if (foto) storageId = await enviarArquivo(await m<string>(fn.equipe.urlEnvioFoto), foto)
      return m<string | null>(fn.equipe.definirFoto, { storageId })
    },

    // ───── pedidos ─────
    async listOrders() { return q(fn.pedidos.listarLeve) },
    async getOrder(id) { return q(fn.pedidos.obter, { id }) },
    subscribeOrders(cb) {
      let primeira = true
      let anterior: unknown
      const parar = cx.onUpdate(fn.pedidos.versao, {}, (versao) => {
        if (primeira) { primeira = false; anterior = versao; return }   // só avisa mudanças, não o valor inicial
        if (versao !== anterior) { anterior = versao; cb() }
      })
      return () => parar()
    },
    async setOrderStatus(id, status, nota) { await m(fn.pedidos.definirStatus, { id, status, nota: nota ?? null }) },
    async confirmPayment(id, valor, forma) { await m(fn.pedidos.confirmarPagamento, { id, valor, forma }) },
    async extendReservation(id, horas) { await m(fn.pedidos.estenderReserva, { id, horas }) },
    async setShippingRecord(id, valor, meio) { await m(fn.pedidos.registrarFrete, { id, valor, meio }) },
    async resolveShippingPending(id) { await m(fn.pedidos.resolverPendenciaFrete, { id }) },
    async assumeOrder(id) { await m(fn.pedidos.assumir, { id }) },
    async chooseCenter(id, centerId) { return m(fn.pedidos.escolherCentro, { id, centroId: centerId }) },
    async releaseShipment(id, rastreio) { await m(fn.pedidos.liberarEnvio, { id, rastreio }) },
    async setTracking(id, rastreio) { await m(fn.pedidos.informarRastreio, { id, rastreio }) },
    async registerFirstContact(id) { await m(fn.pedidos.primeiroContato, { id }) },
    async reassignOrder(id, userId, centerId, motivo) { await m(fn.pedidos.reatribuir, { id, userId, centroId: centerId, motivo }) },
    async registrarMensagemRastreio(id) { await m(fn.pedidos.registrarMensagemRastreio, { id }) },
    async registrarPedidoPainel(input, valor, forma, freteCombinado, freteMeio) {
      return m(fn.pedidos.registrarPainel, { pedido: input, valor, forma, freteCombinado: freteCombinado ?? null, freteMeio: freteMeio ?? null })
    },
    async applyDiscount(id, pct) { await m(fn.pedidos.aplicarDesconto, { id, pct }) },
    async createOrderLink(itens, forma, parcelas) { return m(fn.pedidos.criarLink, { itens: itens ?? null, forma, parcelas }) },
    async listOrderLinks() { return q(fn.pedidos.listarLinks) },
    async dashboard() { return q(fn.pedidos.dashboard, { agora: minuto() }) },
    async dashboardService(from, to) { return q(fn.pedidos.dashboardAtendimento, { de: from, ate: to }) },

    // ───── catálogo (ADM) ─────
    async saveProduct(p) { return m(fn.admin.salvarProduto, { produto: p }) },
    async deleteProduct(id) { await m(fn.admin.excluirProduto, { id }) },
    async setProductOrder(items) { await m(fn.admin.ordenarProdutos, { itens: items }) },
    async uploadProductImage(productId, original) {
      const file = await prepareImage(original, 2400, 0.9)
      const storageId = await enviarArquivo(await m<string>(fn.admin.urlEnvio), file)
      await m(fn.admin.adicionarFotoProduto, { produtoId: productId, storageId })
    },
    async deleteProductImage(_productId, imageId) { await m(fn.admin.excluirFotoProduto, { fotoId: imageId }) },
    async uploadSiteImage(original) {
      const file = await prepareImage(original, 2000)
      const storageId = await enviarArquivo(await m<string>(fn.admin.urlEnvio), file)
      return m<string>(fn.admin.urlImagemSite, { storageId })
    },
    async saveCategory(c) { await m(fn.admin.salvarCategoria, { categoria: c }) },
    async deleteCategory(id) { await m(fn.admin.excluirCategoria, { id }) },

    // ───── configurações, centros, histórico ─────
    async saveSettings(s) { await m(fn.admin.salvarConfiguracoes, { config: s }) },
    async listAudit(limite) { return q(fn.admin.historico, { limite }) },
    async listCenters() { return q(fn.admin.centros) },
    async saveCenter(c, recalcular) {
      const id = await m<string>(fn.admin.salvarCentro, { centro: c })
      if (!recalcular) return { id }
      const r = await a<any>(fn.frete.coordenadasCentro, { centroId: id })
      if (!r.ok) return { id, aviso: r.mensagem }
      // os mapas não acharam a rua: ficou o centro da cidade, que pode estar a quilômetros do endereço
      return r.fonte === 'osm-cidade' || r.fonte === 'brasilapi' ? { id, aviso: 'O mapa só achou o centro da cidade, não a rua. Recalcule de novo em alguns minutos ou informe latitude e longitude.' } : { id }
    },
    async deleteCenter(id) { await m(fn.admin.excluirCentro, { id }) },
    async listShippingErrors() { return q(fn.admin.errosFrete) },
    async clearShippingErrors() { await m(fn.admin.limparErrosFrete) },
    async novoCicloPrevia() { return q(fn.novoCiclo.previa) },
    async novoCicloIniciar(confirmacao) { await m(fn.novoCiclo.iniciar, { confirmacao }) },
    async listClosures() { return q(fn.admin.fechamentos) },
    async saveClosure(c) { await m(fn.admin.salvarFechamento, { dia: c.dia, descricao: c.descricao }) },
    async deleteClosure(dia) { await m(fn.admin.excluirFechamento, { dia }) },
    async savePushSubscription(sub) {
      await m(fn.admin.salvarInscricaoPush, { endpoint: sub.endpoint!, p256dh: sub.keys!.p256dh, auth: sub.keys!.auth, userAgent: navigator.userAgent })
    },
  }

  const adm = (e: unknown) => {
    const msg = (e as Error)?.message ?? String(e)
    return new Error(/Sem permissão/i.test(msg) ? 'Acesso negado: só o ADM pode fazer isto.' : msg)
  }
  const soAdm = async <T>(p: Promise<T>) => { try { return await p } catch (e) { throw adm(e) } }

  const rifinha: RifinhaApi = {
    async total() { try { return await q<number>(fn.rifinha.total) } catch { return TOTAL_PADRAO } },
    async totalSalvar(total) { return soAdm(m(fn.rifinha.totalSalvar, { total })) },
    async preco() { try { return await q<number>(fn.rifinha.preco) } catch { return 20 } },
    async precoSalvar(preco) { return soAdm(m(fn.rifinha.precoSalvar, { preco })) },
    async ocupados() { return q(fn.rifinha.ocupados, { agora: minuto() }) },
    async reservar(numeros, nome, telefone) {
      const h = await http<any>('/rifinha/reservar', { numeros, nome, telefone })
      if (h.status !== 200) throw new Error(friendly(h.data?.error ?? 'Não foi possível reservar agora. Tente de novo.'))
      const r = h.data
      if (r.ok) return { ok: true, numeros: r.numeros, pix: r.pix ?? null, segundos: r.segundos ?? undefined }
      const ERROS = ['nome_invalido', 'telefone_invalido', 'numero_invalido', 'numero_ocupado', 'limite_por_telefone']
      return { ok: false, erro: ERROS.includes(r.erro) ? r.erro : 'desconhecido', ocupados: r.ocupados ?? [], restantes: r.restantes }
    },
    async status(telefone, numeros) { try { return await q(fn.rifinha.status, { telefone, numeros, agora: Date.now() }) } catch { return null } },
    async listar() { return soAdm(m(fn.rifinha.listar)) },
    async expiradas() { return soAdm(m(fn.rifinha.expiradas)) },
    async reativar(id, pago = true) { return soAdm(m(fn.rifinha.reativar, { id: String(id), pago })) },
    async marcarPago(numero, pago) { await soAdm(m(fn.rifinha.marcarPago, { numero, pago })) },
    async liberar(numero) { await soAdm(m(fn.rifinha.liberar, { numero })) },
    async limpar() { return soAdm(m(fn.rifinha.limpar)) },
    async configObter() { return soAdm(q(fn.rifinha.configObter)) },
    async configSalvar(c) {
      await soAdm(m(fn.rifinha.configSalvar, { tipo: c.tipo, chave: c.chave, recebedor: c.recebedor, cidade: c.cidade, banco: c.banco ?? null,
        ...(c.contato_nome === undefined ? {} : { contato_nome: c.contato_nome ?? '' }),
        ...(c.contato_whatsapp === undefined ? {} : { contato_whatsapp: c.contato_whatsapp ?? '' }) }))
    },
    async premios() { return q(fn.rifinha.premios) },
    async premiosSalvar(premios) { await soAdm(m(fn.rifinha.premiosSalvar, { premios })) },
  }

  const sorteio: SorteioApi = {
    async inscrever(nome, telefone) {
      const h = await http<any>('/sorteio/inscrever', { nome, telefone })
      if (h.status !== 200) throw new Error(friendly(h.data?.error ?? 'Não foi possível concluir agora. Tente novamente em instantes.'))
      const r = h.data
      if (r.ok) return { ok: true }
      return { ok: false, erro: ['nome_invalido', 'telefone_invalido', 'ja_cadastrado'].includes(r.erro) ? r.erro : 'desconhecido' }
    },
    async listar() {
      try { return await q(fn.sorteio.listar) } catch (e) { throw /Sem permissão/.test((e as Error).message) ? new Error('Acesso negado: só o ADM pode ver esta lista.') : e }
    },
    async limpar() {
      try { return await m(fn.sorteio.limpar) } catch (e) { throw /Sem permissão/.test((e as Error).message) ? new Error('Acesso negado: só o ADM pode limpar a lista.') : e }
    },
  }

  const arremates: ArrematesApi = {
    async resumo(from, to) { return q(fn.arremates.resumo, { de: from, ate: to }) },
    async listDinamicas() { return q(fn.arremates.dinamicas) },
    async getDinamica(id) { return q(fn.arremates.detalhe, { id }) },
    async saveDinamica(d) {
      return soAdm(m(fn.arremates.salvarDinamica, { ...(d.id ? { id: d.id } : {}), nome: d.nome, data: d.data, ...(d.status ? { status: d.status } : {}),
        ...(d.termina_em !== undefined ? { termina_em: d.termina_em } : {}) }))
    },
    async deleteDinamica(id) { await soAdm(m(fn.arremates.excluirDinamica, { id })) },
    async listProdutos() { return q(fn.arremates.produtos) },
    async saveProduto(p) { return soAdm(m(fn.arremates.salvarProduto, { ...(p.id ? { id: p.id } : {}), nome: p.nome, unidades_por_caixa: p.unidades_por_caixa,
      preco_venda: p.preco_venda, estoque_minimo: p.estoque_minimo, ativo: p.ativo })) },
    async listEntradas() { return soAdm(q(fn.arremates.entradas)) },
    async registrarEntrada(e) { await soAdm(m(fn.arremates.registrarEntrada, e)) },
    async excluirEntrada(id) { await soAdm(m(fn.arremates.excluirEntrada, { id })) },
    async buscarClientes(termo) { return q(fn.arremates.buscarClientes, { termo }) },
    async cadastrarCliente(nome, telefone) { return m(fn.arremates.cadastrarCliente, { nome, telefone }) },
    async criarPedido(p) {
      return m(fn.arremates.criarPedido, { dinamica_id: p.dinamica_id, customer_id: p.customer_id, itens: p.itens,
        ...(p.envio !== undefined ? { envio: p.envio } : {}), ...(p.obs !== undefined ? { obs: p.obs } : {}) })
    },
    async editarPedido(id, mud) {
      return m(fn.arremates.editarPedido, { id, ...(mud.itens ? { itens: mud.itens } : {}), ...(mud.envio !== undefined ? { envio: mud.envio } : {}),
        ...(mud.obs !== undefined ? { obs: mud.obs } : {}) })
    },
    async definirStatus(id, status) { return m(fn.arremates.definirStatus, { id, status }) },
    async financeiro(filtro = {}) { return soAdm(q(fn.arremates.financeiro, filtro)) },
    async config() { return q(fn.arremates.config) },
    async salvarConfig(c) { await soAdm(m(fn.arremates.salvarConfig, c)) },
  }

  const relatorios: Partial<Api> = {
    async reportSummary(from, to, sellerId) { return q(fn.relatorios.resumo, { de: from, ate: to, vendedor: sellerId ?? null }) },
    async reportProducts(from, to, sellerId) { return q(fn.relatorios.produtos, { de: from, ate: to, vendedor: sellerId ?? null }) },
    async reportSellers(from, to) { return q(fn.relatorios.vendedores, { de: from, ate: to }) },
    async reportCash(day) { return q(fn.relatorios.caixa, { dia: day }) },
    async goalsProgress(onlyCurrent = true) { return q(fn.relatorios.progressoMetas, { soAtuais: onlyCurrent, agora: minuto() }) },
    async saveGoal(g) {
      await m(fn.relatorios.salvarMeta, { ...(g.id ? { id: g.id } : {}), seller_id: g.seller_id, periodo: g.periodo, metrica: g.metrica,
        inicio: g.inicio, valor_meta: g.valor_meta, ativo: g.ativo })
    },
    async deleteGoal(id) { await m(fn.relatorios.excluirMeta, { id }) },
    async etiqueta(acao: any, orderId: string, extra?: any) {
      const r = await a<any>(fn.etiqueta.executar, { acao, orderId, ...(extra?.documento ? { documento: extra.documento } : {}),
        ...(extra?.motivo ? { motivo: extra.motivo } : {}) })
      if (r?.erro) throw new Error(r.mensagem ?? 'Não foi possível falar com o SuperFrete agora. Tente de novo.')
      return r
    },
  }

  const ia: IaApi = {
    async conversar(mensagens) { return a(fn.ia.conversar, { mensagens }) },
    async confirmar(id) { return (await a<{ resultado: any[] }>(fn.ia.confirmar, { id })).resultado },
    async cancelar(id) { await m(fn.ia.cancelar, { id }) },
    async enviarImagem(original) {
      // prints precisam de texto legível: lado maior até 1600 px
      const file = await prepareImage(original, 1600, 0.85)
      return enviarArquivo(await m<string>(fn.ia.urlEnvio), file)
    },
  }

  const parcelamento = makeParcelamentoConvex(cx, q, m)

  const completo = { arremates, sorteio, rifinha, ia, parcelamento, ...impl, ...relatorios }
  return new Proxy(completo, {
    get: (t, k) => (k in t ? (t as any)[k] : typeof k === 'string' ? pendente(k) : undefined),
  }) as Api
}
