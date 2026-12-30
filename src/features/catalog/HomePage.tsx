import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Check, Search, ShoppingBag, X, Flame, Lock } from 'lucide-react'
import { useContent } from '../../lib/content'
import { siteIcon } from '../../components/siteIcons'
import { TITULO_LOJA, tituloDe, useTitulo } from '../../lib/usePagina'
import { useBusca } from '../../lib/busca'
import { Medalha } from '../../components/Medalha'
import { useEffect, useMemo, useState } from 'react'
import { useCart, useCatalog, stockState } from '../../lib/store'
import { brl } from '../../lib/format'
import { ProductVisual, ICONS } from '../../components/ProductVisual'
import { linhasDoCard } from '../../lib/nomeCard'
import { PROPORCAO_PADRAO, useProporcao } from '../../lib/proporcao'
import { FotoFundida, FotoInteira } from '../../components/FotoInteira'
import { FrascoSaltando } from '../../components/FrascoSaltando'
import { recorteDe } from '../../lib/recortes'
import { voarParaSacola } from '../../lib/voarParaSacola'
import { VITRINE } from '../../lib/esqueleto.mjs'
import { Button, Empty, Sheet, cx } from '../../components/ui'
import { TiltCard } from '../../components/fx'
import { StockTag } from './StockTag'
import { PriceTier } from './PriceTier'
import type { Category, Product, Reservation } from '../../lib/types'
import { OfferCarousel, type Offer } from '@/components/ui/offer-carousel'
import { FreteProduto } from './FreteProduto'
import { ParcelaLinha } from './ParcelaLinha'

/** Busca sem diferenciar maiúsculas nem acentos: "omega" encontra "Ômega". */
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Ordem definida pela loja no painel (Produtos → Ordenar). */
const ordemDaLoja = (a: Product, b: Product) => a.ordem - b.ordem || Number(b.destaque) - Number(a.destaque) || a.nome.localeCompare(b.nome, 'pt-BR')

/** sem animação de entrada: o conteúdo já aparece pronto (carrega mais leve) */
const fadeUp = {}

/** Ofertas da home: produtos em destaque ou com preço por quantidade (sem nenhum, os primeiros do catálogo). */
function buildOffers(products: Product[], categories: Category[]): Offer[] {
  const hasTier = (p: Product) => !!p.qtd_atacado && !!p.preco_atacado
  let picked = products.filter((p) => p.destaque || hasTier(p))
  if (picked.length === 0) picked = products.slice(0, 8)
  const cat = (p: Product) => categories.find((c) => c.id === p.category_id)
  return picked.slice(0, 10).map((p) => ({
    id: p.id,
    imageSrc: p.images?.[0]?.url ?? '',
    imageAlt: p.nome,
    media: <ProductVisual product={p} icon={cat(p)?.icone} />,
    tag: hasTier(p) ? 'Preço por quantidade' : p.destaque ? 'Destaque' : cat(p)?.nome ?? 'Produto',
    title: p.nome,
    description: hasTier(p)
      ? `A partir de ${p.qtd_atacado} unidades, ${brl(p.preco_atacado!)} cada.`
      : p.apresentacao || p.descricao || 'Veja os detalhes do produto.',
    brandLogoSrc: '/elevva-512.webp',
    brandName: 'Elevva Pharma Rio',
    promoCode: brl(p.preco_venda),
    href: `/p/${p.slug}`,
  }))
}

export function HomePage() {
  const { slug } = useParams()
  const nav = useNavigate()
  const { loaded, categories, products, reservations, error } = useCatalog()
  const { q, setQ } = useBusca()
  useEffect(() => () => setQ(''), [setQ])   // ao sair do catálogo a busca zera
  const [detail, setDetail] = useState<Product | null>(null)
  const active = categories.find((c) => c.slug === slug)
  const home = !slug && !q
  const ct = useContent()
  useTitulo(active ? tituloDe(active.nome, 50) : slug ? null : TITULO_LOJA)

  useEffect(() => {
    if (loaded && (location.hash === '#catalogo' || slug)) document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' })
  }, [loaded, slug])

  const list = useMemo(() => {
    let l = products
    if (active) l = l.filter((p) => p.category_id === active.id)
    if (q.trim()) l = l.filter((p) => semAcento(`${p.nome} ${p.descricao} ${p.apresentacao ?? ''}`).includes(semAcento(q.trim())))
    return [...l].sort(ordemDaLoja)
  }, [products, active, q])

  // medalhas: os três primeiros da ordem da loja que têm estoque; valem também dentro das categorias e na busca
  const podio = useMemo(() => [...products].sort(ordemDaLoja).filter((p) => stockState(p, reservations).disponivel > 0).slice(0, 3).map((p) => p.id), [products, reservations])
  const posicao = (p: Product) => podio.indexOf(p.id) + 1
  // o pódio abre a lista (se o 1º esgotar, o próximo com estoque assume o lugar)
  useEffect(() => {
    const nav = document.querySelector('nav.abas'), aba = nav?.querySelector<HTMLElement>('[aria-current]')
    if (nav && aba) nav.scrollLeft = aba.offsetLeft - (nav.clientWidth - aba.offsetWidth) / 2   // a aba aberta fica sempre à vista
  }, [loaded, active])
  const vitrine = useMemo(() => {
    const topo = podio.flatMap((id) => list.filter((p) => p.id === id))
    return [...topo, ...list.filter((p) => !podio.includes(p.id))]
  }, [list, podio])
  // salto 3D: só no topo da vitrine (o 1º lugar aberto e os dois cards seguintes), fora da busca; e só com frasco recortado
  const recortes = q.trim() || vitrine[0]?.id !== podio[0] ? [] : vitrine.slice(0, 3).map((p) => (podio.includes(p.id) ? recorteDe(p) : null))
  const algum = recortes.some(Boolean)
  // espaço para a tampa: fica na grade e embaixo do 1º card, nunca nos cards em subgrid (a margem neles encolhe a linha da foto)
  const folgaGrade = cx(recortes[0] && 'max-md:pt-[15%]', algum && 'md:pt-10')
  const folgaDestaque = recortes[1] || recortes[2] ? 'max-md:mb-[7.5%]' : undefined
  const offers = useMemo(() => buildOffers(products, categories), [products, categories])

  if (!loaded) return <div role="status" aria-label="Carregando catálogo…" className="min-h-[100svh]" dangerouslySetInnerHTML={{ __html: VITRINE }} />
  if (error) return <Empty title="Não foi possível carregar o catálogo">{error}</Empty>
  const catOf = (p: Product | null) => categories.find((c) => c.id === p?.category_id)

  return (
    <div>
      <section id="catalogo" className={cx('scroll-mt-24', q && 'min-h-[100svh]')}>
        {/* a loja abre direto nos produtos: o título fica para leitor de tela e buscadores */}
        <h1 className="sr-only">{active ? `${active.nome} | Elevva Pharma Rio` : 'Catálogo Elevva Pharma Rio'}</h1>

        <div className="relative -mt-2">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-cyan-300" aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar produto" placeholder="O que você procura?"
            className="busca-brilho h-[50px] w-full rounded-2xl bg-[#150b1e] pl-12 pr-12 text-base outline-none ring-1 ring-cyan-300/40 transition placeholder:text-white/60 focus:ring-2 focus:ring-cyan-400/70" />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Limpar busca" className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-xl text-white/70 hover:text-white">
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav id="categorias" aria-label="Categorias" className="scroll-mt-[calc(env(safe-area-inset-top)+60px)] abas no-scrollbar -mx-4 mb-4 mt-2 flex gap-6 overflow-x-auto border-b border-white/10 px-4 sm:mx-0 sm:mb-5 sm:px-0">
          <Aba to="/" active={!active}>Todos</Aba>
          {categories.map((c) => {
            const Icon = ICONS[c.icone]
            return <Aba key={c.id} to={`/c/${c.slug}`} active={active?.id === c.id}>{Icon && <Icon className="size-4" aria-hidden="true" />}{c.nome}</Aba>
          })}
        </nav>

        {vitrine.length === 0 ? (
          <Empty title="Nenhum produto encontrado">
            {q ? <button type="button" onClick={() => setQ('')} className="btn-ouro h-11 rounded-xl px-5 text-sm font-bold">Limpar busca</button>
              : active && <Link to="/" className="btn-ouro grid h-11 place-items-center rounded-xl px-5 text-sm font-bold">Ver todos os produtos</Link>}
          </Empty>
        ) : (
          <div className={cx('grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4', folgaGrade)}>
            {vitrine.map((p, i) => {
              const Card = posicao(p) === 1 && !q.trim() ? CardDestaque : ProductCard
              return <Card key={p.id} p={p} posicao={posicao(p)} recorte={recortes[i]} className={i === 0 ? folgaDestaque : undefined} icon={catOf(p)?.icone} catName={catOf(p)?.nome}
                reservations={reservations} onDetails={() => setDetail(p)} />
            })}
          </div>
        )}
      </section>

      {/* seções opcionais (Painel → Conteúdo), depois dos produtos */}
      {home && (
        <div className="mt-16 empty:hidden">
          {/* PILARES */}
          {ct.mostrar_pilares && ct.pilares.length > 0 && (
            <section className={cx('mb-16 grid gap-4', ct.pilares.length === 2 ? 'md:grid-cols-2' : ct.pilares.length >= 3 ? 'md:grid-cols-3' : '')}>
              {ct.pilares.map((p, i) => {
                const Icon = siteIcon(p.icone)
                return (
                  <motion.div key={i} {...fadeUp} transition={{ delay: i * 0.1, duration: 0.6 }}>
                    <TiltCard className="glass h-full rounded-3xl p-6">
                      <div className="relative mb-5 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-cyan-400/20 to-violet-600/20 ring-1 ring-cyan-400/30">
                        <div className="absolute inset-0 rounded-2xl bg-cyan-400/10 blur-xl" />
                        <Icon className="relative size-6 text-cyan-300" />
                      </div>
                      <h2 className="font-display text-lg font-semibold">{p.titulo}</h2>
                      <p className="mt-2 text-sm leading-relaxed text-white/60">{p.texto}</p>
                    </TiltCard>
                  </motion.div>
                )
              })}
            </section>
          )}

          {/* EM DESTAQUE (carrossel de ofertas) */}
          {ct.mostrar_destaques && offers.length > 0 && (
            <motion.section {...fadeUp} transition={{ duration: 0.6 }} aria-labelledby="ofertas-titulo" className="mb-16">
              <h2 id="ofertas-titulo" className="mb-5 font-display text-2xl font-bold sm:text-3xl">
                Em <span className="shimmer">destaque</span>
              </h2>
              <OfferCarousel offers={offers} onOfferSelect={(o) => nav(o.href)} />
            </motion.section>
          )}
        </div>
      )}

      <ProductQuickView product={detail} icon={catOf(detail)?.icone} catName={catOf(detail)?.nome}
        reservations={reservations} onClose={() => setDetail(null)} />
    </div>
  )
}

/* ------------------------------------------------------------------ */

/** Aba de categoria: a aberta fica em branco com uma linha dourada. */
function Aba({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link to={to} aria-current={active ? 'page' : undefined}
      className={cx('flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 text-sm transition',
        active ? 'border-cyan-300 font-semibold text-white' : 'border-transparent text-white/70 hover:text-white')}>
      {children}
    </Link>
  )
}

function useAdd(p: Product, reservations: Reservation[]) {
  const add = useCart((s) => s.add)
  const inCart = useCart((s) => s.lines.find((l) => l.product_id === p.id)?.qtd ?? 0)
  const st = stockState(p, reservations)
  return { canAdd: st.disponivel > inCart, add: () => { add(p.id, 1, st.disponivel)}, disponivel: st.disponivel }
}

type CardProps = { p: Product; posicao: number; icon?: string; catName?: string; reservations: Reservation[]; onDetails: () => void; recorte?: string | null; className?: string }

function useBotao(p: Product, reservations: Reservation[]) {
  const { canAdd, add, disponivel } = useAdd(p, reservations)
  const [added, setAdded] = useState(false)
  useEffect(() => { if (!added) return; const t = setTimeout(() => setAdded(false), 1500); return () => clearTimeout(t) }, [added])
  return { added, disponivel, bloqueado: !canAdd && !added, onAdd: () => { add(); setAdded(true) } }
}

/** Mantém o número junto da palavra seguinte ("15 mg", "4 ampolas") quando o nome ocupa duas linhas. */
const semQuebra = (nome: string) => nome.replace(/(\d) (?=\p{L})/gu, '$1\u00a0')

/** Marca em cima e detalhe embaixo, com o mesmo tamanho em todos os cards. */
function NomeProduto({ p, inteiro }: { p: Product; inteiro?: boolean }) {
  const { marca, detalhe } = linhasDoCard(p)
  // nome comprido encolhe um pouco para caber em uma linha no celular
  return <><span className={marca.length > 20 ? 'max-sm:text-[.88em] max-sm:tracking-tight' : undefined}>{semQuebra(marca)}</span>{detalhe && <><span className="sr-only"> — </span><span className={cx('mt-0.5 text-[.86em] font-medium text-white/75', inteiro ? 'line-clamp-2' : 'line-clamp-1')}>{semQuebra(detalhe)}</span></>}</>
}

/** "3+ por R$ X cada", numa linha só, logo abaixo do preço. */
function LinhaAtacado({ p }: { p: Product }) {
  if (!p.qtd_atacado || p.preco_atacado == null) return null
  return <span className="mt-1 block text-[11px] leading-tight text-emerald-200">{p.qtd_atacado}+ por <b className="whitespace-nowrap">{brl(p.preco_atacado)}</b> cada</span>
}

/** Aviso de estoque, no canto de cima da foto (a medalha fica do outro lado): não ocupa linha do texto, então não empurra nada no card. */
function AvisoEstoque({ p, reservations, className }: { p: Product; reservations: Reservation[]; className: string }) {
  const { kind, disponivel } = stockState(p, reservations)
  const texto = kind === 'poucas' ? (disponivel === 1 ? 'Última unidade' : `Só ${disponivel} unidades`) : kind === 'reservado' ? 'Reservado' : null
  if (!texto) return null   // "Esgotado" já está no botão
  return (
    <span className={cx('pointer-events-none inline-flex items-center gap-1 rounded-full bg-[#140b1d]/85 px-2 py-1 text-[11px] font-semibold leading-none ring-1', className,
      kind === 'poucas' ? 'text-amber-300 ring-amber-400/40' : 'text-fuchsia-200 ring-fuchsia-400/40')}>
      {kind === 'poucas' ? <Flame className="size-3" aria-hidden="true" /> : <Lock className="size-3" aria-hidden="true" />} {texto}
    </span>
  )
}

/** Botão de compra, igual em todos os cards. */
function BotaoAdicionar({ p, added, esgotado, className, ...rest }: { p: Product; added: boolean; esgotado: boolean; disabled: boolean; onClick: () => void; className?: string }) {
  return (
    <button {...rest} onClick={(e) => { rest.onClick(); voarParaSacola(e.currentTarget) }} aria-label={`Adicionar ${p.nome} ao carrinho`}
      className={cx('relative flex h-11 items-center justify-center gap-1.5 rounded-full text-sm font-bold transition active:scale-[.97]',
        esgotado ? 'bg-[#1a0f24]/80 text-white/70 ring-1 ring-inset ring-white/15' : 'btn-ouro cta-brilho cta-reflexo disabled:opacity-40', className)}>
      {added ? <><Check className="size-[18px]" strokeWidth={2.75} aria-hidden="true" /> Adicionado</> : esgotado ? 'Esgotado'
        : <><ShoppingBag className="size-[18px]" strokeWidth={2.4} aria-hidden="true" /> Adicionar</>}
    </button>
  )
}

/** Card do 1º lugar: ocupa duas colunas. O espaço da foto assume o formato dela; foto deitada ganha um pouco mais de largura. */
function CardDestaque({ p, posicao, icon, catName, reservations, onDetails, recorte, className }: CardProps) {
  const { added, disponivel, bloqueado, onAdd } = useBotao(p, reservations)
  const { proporcao, medir } = useProporcao(p)
  const deitada = proporcao > 1.1
  const largura = deitada ? 'w-1/2 min-[380px]:w-[54%]' : 'w-1/2'
  return (
    <article className={cx('card-destaque relative isolate col-span-2 row-span-4 flex flex-col rounded-3xl bg-[#1d0d2b]/35 ring-1 ring-cyan-300/60', className)}>
      {/* só o fundo é cortado na borda do card: o frasco pode saltar para fora */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 isolate overflow-hidden rounded-3xl">
      {/* fundo translúcido: a própria foto desfocada passa por trás do card inteiro, e a borda da foto se dissolve nela (sem emenda) */}
      {p.images?.length > 0 && <div className="absolute inset-0 scale-150 opacity-70 blur-[44px] saturate-[1.7]"><ProductVisual product={p} icon={icon} /></div>}
      {p.images?.length > 0 && <div className={cx('absolute left-0 top-0', largura)} style={{ aspectRatio: proporcao }}><FotoFundida p={p} icon={icon} brilho /></div>}
      <div className="veu-destaque absolute inset-0" />
      </div>
      <div className="flex">
        <div className={cx('relative shrink-0 self-start', largura)} style={{ aspectRatio: proporcao }}>
        <button onClick={onDetails} onLoadCapture={medir} className="absolute inset-0 overflow-hidden rounded-tl-3xl" aria-label={`Ver detalhes de ${p.nome}`}>
          <FotoFundida p={p} icon={icon} />
        </button>
        <Medalha posicao={posicao} className="pointer-events-none absolute left-1.5 top-0 h-auto w-9 min-[380px]:w-10 sm:left-2 sm:w-14" />
        {recorte && <FrascoSaltando src={recorte} ordem={1} />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center p-3 pl-4 sm:p-5">
          {catName && <span className="block break-words text-[10px] uppercase leading-tight tracking-[0.08em] text-cyan-300 sm:text-[11px] sm:tracking-[0.12em]">{catName}</span>}
          <Link to={`/p/${p.slug}`} className="mt-1.5 block text-balance break-words text-[17px] font-bold leading-snug transition hover:text-cyan-200 sm:mt-2 sm:text-xl"><NomeProduto p={p} inteiro /></Link>
          <AvisoEstoque p={p} reservations={reservations} className="mt-3 self-start" />
        </div>
      </div>
      <div className="mx-3 mt-auto flex items-center justify-between gap-3 border-t border-white/10 py-3 sm:mx-4 sm:py-4">
        <div className="min-w-0">
          <span className="block whitespace-nowrap font-display text-2xl font-bold leading-none text-gold sm:text-[28px]">{brl(p.preco_venda)}</span>
          <ParcelaLinha curta valor={p.preco_venda} className="mt-0.5 text-[11px] leading-tight" />
          <LinhaAtacado p={p} />
        </div>
        <BotaoAdicionar p={p} added={added} esgotado={disponivel === 0} disabled={bloqueado} onClick={onAdd} className="w-[calc(50%-8px)] shrink-0" />
      </div>
    </article>
  )
}

const MOLDURA = ['ring-white/10', 'ring-cyan-300/60', 'ring-slate-300/45', 'ring-orange-400/45']

/** Quatro partes fixas: foto (sempre 4:3), nome, preço e botão. O subgrid alinha cada parte com a do card ao lado, e nenhuma etiqueta
 *  opcional ocupa linha própria: por isso não sobra vazio em nenhum card. Foto em pé aparece inteira, com os lados preenchidos por ela mesma. */
function ProductCard({ p, posicao, icon, reservations, onDetails, recorte, className }: CardProps) {
  const { added, disponivel, bloqueado, onAdd } = useBotao(p, reservations)
  return (
    <article className={cx('relative row-span-4 grid grid-cols-[minmax(0,1fr)] grid-rows-subgrid gap-y-0 rounded-3xl card-vidro ring-1', !recorte && 'overflow-hidden', MOLDURA[posicao], className)}>
      <div className="relative">
        <button onClick={onDetails} className="relative block w-full overflow-hidden rounded-t-3xl" aria-label={`Ver detalhes de ${p.nome}${posicao ? `, ${posicao}º lugar` : ''}`}>
          <span aria-hidden="true" className="block w-full" style={{ aspectRatio: PROPORCAO_PADRAO }} />
          <FotoInteira p={p} icon={icon} />
          {disponivel === 0 && <span className="absolute inset-0 bg-black/45 backdrop-grayscale" />}
          {/* pendurada na borda de cima, no canto esquerdo da foto; o texto fica com a largura toda */}
          <Medalha posicao={posicao} className="absolute left-1.5 top-0 h-auto w-8 min-[380px]:w-9 sm:left-2.5 sm:w-12" />
        </button>
        {recorte && <FrascoSaltando src={recorte} ordem={posicao} className={posicao === 3 ? 'md:max-lg:hidden' : undefined} />}
        {/* com o frasco saltando, o aviso desce para não cobrir a tampa */}
        <AvisoEstoque p={p} reservations={reservations} className={recorte ? 'absolute bottom-1 left-1/2 z-[4] -translate-x-1/2 whitespace-nowrap' : 'absolute right-2 top-2'} />
        {/* a cor da foto desce e some no vidro do card, sem corte seco */}
        <span aria-hidden="true" className={cx('pointer-events-none absolute inset-x-0 top-full h-16 bg-gradient-to-b to-transparent', disponivel === 0 ? 'from-[#1e0933]/80' : 'from-[#36105c]/85')} />
      </div>
      <Link to={`/p/${p.slug}`} className="relative block break-words px-3 pt-3 text-[13px] font-semibold leading-snug transition hover:text-cyan-200 sm:px-4 sm:text-[15px]"><NomeProduto p={p} /></Link>
      <div className="relative mx-3 mt-2.5 border-t border-white/10 pt-2.5 sm:mx-4">
        <span className="block whitespace-nowrap font-display text-xl font-bold leading-none text-gold sm:text-2xl">{brl(p.preco_venda)}</span>
        <ParcelaLinha curta valor={p.preco_venda} className="mt-1 text-[11px] leading-tight" />
        <LinhaAtacado p={p} />
      </div>
      <div className="p-3 sm:p-4 sm:pt-3">
        <BotaoAdicionar p={p} added={added} esgotado={disponivel === 0} disabled={bloqueado} onClick={onAdd} className="w-full" />
      </div>
    </article>
  )
}

function ProductQuickView({ product: p, icon, catName, reservations, onClose }: {
  product: Product | null; icon?: string; catName?: string; reservations: Reservation[]; onClose: () => void
}) {
  return (
    <Sheet open={!!p} onClose={onClose} title={p?.nome ?? ''}>
      {p && <QuickViewBody p={p} icon={icon} catName={catName} reservations={reservations} onClose={onClose} />}
    </Sheet>
  )
}

function QuickViewBody({ p, icon, catName, reservations, onClose }: { p: Product; icon?: string; catName?: string; reservations: Reservation[]; onClose: () => void }) {
  const { canAdd, add } = useAdd(p, reservations)
  const { proporcao, medir } = useProporcao(p)
  return (
    <div data-voo className="flex flex-col gap-4">
      {catName && <p className="text-[10px] uppercase tracking-[0.3em] text-cyan-300/80">{catName}</p>}
      <div onLoadCapture={medir} style={{ aspectRatio: proporcao }} className="relative max-h-[45vh] w-full overflow-hidden rounded-3xl ring-1 ring-white/10"><FotoInteira p={p} icon={icon} grande /></div>
      <div className="grid grid-cols-2 gap-3 rounded-2xl bg-white/[.03] p-4 ring-1 ring-white/10">
        <div><p className="text-[10px] uppercase tracking-widest text-white/45">Apresentação</p><p className="mt-0.5 font-medium">{p.apresentacao || '—'}</p></div>
        <div><p className="text-[10px] uppercase tracking-widest text-white/45">Valor da oferta</p><p className="mt-0.5 font-display text-xl font-bold text-gold">{brl(p.preco_venda)}</p></div>
        {p.qtd_atacado && p.preco_atacado != null && <div className="col-span-2"><PriceTier p={p} /></div>}
      </div>
      <div className="-mt-1 flex"><StockTag product={p} reservations={reservations} full /></div>
      <FreteProduto productId={p.id} qtd={1} />
      <p className="whitespace-pre-line text-sm leading-relaxed text-white/70">{p.descricao}</p>
      <Button size="lg" className="shine" disabled={!canAdd} onClick={(e) => { add(); voarParaSacola(e.currentTarget); onClose() }}>Adicionar à seleção</Button>
      <Link to={`/p/${p.slug}`} onClick={onClose} className="text-center text-xs text-white/50 underline-offset-4 hover:underline">Abrir página do produto</Link>
    </div>
  )
}
