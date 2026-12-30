import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { isStandaloneApp } from '../../lib/pwa'
import { AnimatePresence, motion } from 'framer-motion'
import { ShoppingBag, ChevronRight, LayoutGrid, Instagram, Search, Truck, X } from 'lucide-react'
import { WhatsAppIcon } from '../../components/BrandIcons'
import { useContent } from '../../lib/content'
import { useBusca } from '../../lib/busca'
import { FreteRapido } from './FreteRapido'
import { waLink } from '../../lib/whatsapp'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { useCart, useCatalog } from '../../lib/store'
import { brl, valorLinha } from '../../lib/format'
import { api, isDemo } from '../../lib/api'
import { Ornament } from '../../components/fx'
import { esperaDoVoo } from '../../lib/voarParaSacola'
import { cx, Spinner } from '../../components/ui'
import { adiantarTelasDeCompra } from '../../lib/telasDeCompra'

/** `solid`: cores chapadas (sem texto em degradê) — o Safari do iPhone apaga texto em degradê sob vidro desfocado. */
export function Logo({ small, solid, to = '/' }: { small?: boolean; solid?: boolean; to?: string }) {
  return (
    <Link to={to} className="group flex items-center gap-2.5" aria-label="Elevva Pharma Rio — início">
      <span className="relative shrink-0">
        {!solid && <span className="absolute -inset-1 rounded-full bg-gradient-to-tr from-cyan-400/50 to-violet-500/50 opacity-0 blur-md transition group-hover:opacity-100" />}
        {/* solid: sem brilho desfocado em volta (no iPhone parecia borrado) */}
        <img src="/elevva-512.webp" alt="" width={40} height={40} className={cx('relative rounded-full', solid ? 'ring-2 ring-[#f5cd6b]' : 'gold-ring', small ? 'size-9' : 'size-10')} />
      </span>
      <span className="flex flex-col leading-none">
        <span className={cx('font-display font-bold tracking-[0.14em]', small ? 'text-[17px]' : 'text-xl')}>
          {solid
            ? <><span className="text-[#ffd977]">ELE</span><span className="text-[#d7b4ff]">VVA</span></>
            : <><span className="text-gold">ELE</span><span className="bg-gradient-to-b from-fuchsia-300 to-violet-500 bg-clip-text text-transparent">VVA</span></>}
        </span>
        <span className={cx('mt-1 whitespace-nowrap text-[8px] font-semibold tracking-[0.5em]', solid ? 'text-[#ffe7a8]' : 'text-cyan-300/80')}>PHARMA RIO</span>
      </span>
    </Link>
  )
}

export function DemoBanner() {
  if (!isDemo) return null
  return (
    <div className="bg-gradient-to-r from-amber-500/15 via-fuchsia-500/15 to-violet-500/15 px-4 py-1.5 text-center text-[11px] text-white/60">
      Modo demonstração — dados salvos só neste navegador. <Link to="/painel" className="underline">Entrar no painel</Link>
    </div>
  )
}

export function PublicLayout() {
  const { load, loaded, confirmado, products, settings } = useCatalog()
  const ct = useContent()
  const lines = useCart((s) => s.lines)
  const { pathname } = useLocation()
  const [scrolled, setScrolled] = useState(false)
  const [desceu, setDesceu] = useState(false)      // a busca da página já sumiu atrás do topo: só então a do topo aparece (nunca as duas)
  const [digitando, setDigitando] = useState(false) // com o cursor na busca do topo
  const [frete, setFrete] = useState(false)
  const fecharFrete = useCallback(() => setFrete(false), [])
  const { q, setQ } = useBusca()
  useEffect(() => {
    const on = () => { setScrolled(window.scrollY > 24); setDesceu(window.scrollY > 66) }
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t) }, [load])
  // vitrine pronta e leitura direta feita: hora de baixar as telas de compra, sem disputar a internet com as primeiras fotos
  useEffect(() => { if (!confirmado) return; const t = setTimeout(adiantarTelasDeCompra, 1500); return () => clearTimeout(t) }, [confirmado])

  // App aberto pelo ícone (PWA) na página inicial por alguém da equipe já logado → vai para o painel.
  const navigate = useNavigate()
  useEffect(() => {
    if (!isStandaloneApp() || pathname !== '/' || sessionStorage.getItem('elevva-launch-checked')) return
    sessionStorage.setItem('elevva-launch-checked', '1')
    api.currentProfile().then((p) => { if (p) navigate(p.role === 'admin' ? '/painel/dashboard' : '/painel/pedidos', { replace: true }) }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const count = lines.reduce((s, l) => s + l.qtd, 0)
  // o número da sacola muda quando a foto do produto chega nela, não antes (ver `voarParaSacola`)
  const [visto, setVisto] = useState(count)
  useEffect(() => { const t = setTimeout(() => setVisto(count), count > visto ? esperaDoVoo() : 0); return () => clearTimeout(t) }, [count, visto])
  const total = lines.reduce((s, l) => { const p = products.find((x) => x.id === l.product_id); return s + (p ? valorLinha(p, l.qtd) : 0) }, 0)
  const compra = ['/carrinho', '/checkout'].includes(pathname) || pathname.startsWith('/f/') || pathname.startsWith('/pedido')
  const catalogo = pathname === '/' || pathname.startsWith('/c/')
  const compacto = catalogo && desceu
  const buscando = compacto && (digitando || q !== '') // a busca do topo cresce e o frete vira só o caminhão
  const showBar = count > 0 && loaded && !compra

  return (
    <div className="loja mx-auto min-h-dvh max-w-6xl">
      <DemoBanner />
      <div className={cx('veu-catalogo', !catalogo && 'veu-texto')} aria-hidden="true" />
      <header className={cx('site-header sticky top-0 z-40 safe-top topo-faixa', (scrolled || compacto) && 'topo-rolou')}>
        <div className="topo-caixa relative flex h-[60px] items-center gap-2">
          {compacto ? (
            <>
              <Link to="/" aria-label="Início" className="shrink-0" onClick={() => window.scrollTo({ top: 0 })}>
                <img src="/elevva-256.webp" alt="" className="size-10 rounded-full ring-[1.5px] ring-[#f5cd6b]" />
              </Link>
              <div className="relative min-w-0 flex-1">
                <Search className={cx('pointer-events-none absolute top-1/2 size-[18px] -translate-y-1/2 text-cyan-300', buscando ? 'left-3.5' : 'left-3')} aria-hidden="true" />
                <input type="search" value={q} onChange={(e) => { setQ(e.target.value); document.getElementById('categorias')?.scrollIntoView({ block: 'start' }) }} onFocus={() => setDigitando(true)} onBlur={() => setDigitando(false)}
                  aria-label="Buscar produto" placeholder="Buscar"
                  className={cx('h-11 w-full rounded-full bg-white/[.08] text-base [&::-webkit-search-cancel-button]:hidden outline-none placeholder:text-white/65 focus:ring-2 focus:ring-cyan-400/60', buscando ? 'pl-10 pr-10' : 'pl-9 pr-2 max-[379px]:placeholder:text-transparent')} />
                {q && (
                  <button type="button" onClick={() => setQ('')} aria-label="Limpar busca" className="absolute right-0 top-0 grid size-11 place-items-center rounded-full text-white/70 hover:text-white">
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </>
          ) : <div className="min-w-0 flex-1 origin-left max-[349px]:scale-[.86]"><Logo solid /></div>}
          {compra ? (
            <Link to="/" className="btn-ouro flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold">
              <LayoutGrid className="size-4" aria-hidden="true" /> Produtos
            </Link>
          ) : ct.hero_frete_titulo && (
            <button type="button" onClick={() => setFrete(true)} aria-haspopup="dialog" aria-label="Calcular frete"
              className="btn-ouro cta-brilho cta-reflexo relative flex h-10 min-w-10 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-[11px] text-[13px] font-bold max-[379px]:text-xs min-[380px]:px-3">
              <Truck className={cx('size-[18px] shrink-0', !buscando && 'max-[349px]:hidden')} aria-hidden="true" />
              <span className={cx('overflow-hidden transition-[max-width,opacity,margin] duration-200 sm:ml-1.5 sm:max-w-32 sm:opacity-100', buscando ? 'ml-0 max-w-0 opacity-0' : 'ml-1.5 max-w-32 opacity-100 max-[349px]:ml-0')}>Calcular frete</span>
            </button>
          )}
          <Link to="/carrinho" className="relative -mr-1.5 grid size-11 shrink-0 place-items-center rounded-full transition hover:bg-white/10" aria-label="Carrinho">
            <span data-sacola className="grid"><ShoppingBag className="size-[23px]" /></span>
            <AnimatePresence>
              {visto > 0 && (
                <motion.span key={visto} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                  className="absolute right-0 top-0 grid size-5 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-cyan-500 text-[11px] font-bold text-ink ring-2 ring-[#160a1f]">
                  {visto}
                </motion.span>
              )}
            </AnimatePresence>
          </Link>
          {/* só para leitor de tela: a animação é visual */}
          <span role="status" className="sr-only">{visto > 0 ? `${visto} ${visto === 1 ? 'item' : 'itens'} no carrinho` : ''}</span>
        </div>
      </header>

      {/* altura mínima: enquanto os produtos carregam, o rodapé já fica abaixo da dobra e não "pula" quando o conteúdo chega (CLS) */}
      <main className={cx('min-h-[calc(100svh-5rem)] px-4 pt-6', compra ? 'pb-4' : 'pb-6')}>
        {/* a troca de tela não apaga o topo enquanto a próxima desce */}
        <Suspense fallback={<Spinner tela />}><Outlet /></Suspense>
      </main>

      {compra ? (
        /* telas de compra: rodapé enxuto, sem vão grande depois do botão de finalizar */
        <footer className="mx-4 mt-4 flex flex-col items-center gap-3 border-t border-white/5 pb-8 pt-5 text-center safe-bottom">
          {settings?.whatsapp_loja && (
            <a href={waLink(settings.whatsapp_loja, 'Olá! Tenho uma dúvida sobre a minha compra.')} target="_blank" rel="noreferrer"
              className="flex items-center gap-2 rounded-full bg-[#120818]/90 px-5 py-3 text-sm font-semibold text-white ring-1 ring-[#f5cd6b]/60 transition hover:bg-[#1d0b2a] hover:ring-[#f5cd6b]">
              <WhatsAppIcon className="size-5 text-[#25D366]" /> Dúvidas? Fale com a loja
            </a>
          )}
          <Link to="/privacidade" className="inline-flex min-h-8 items-center rounded-full bg-[#120818]/80 px-3 text-xs text-white/90 underline underline-offset-4 transition hover:text-white">Política de privacidade</Link>
          <p className="rounded-full bg-[#120818]/80 px-3 py-1 text-xs font-medium tracking-widest text-white/90">© {new Date().getFullYear()} {ct.rodape_nome}</p>
        </footer>
      ) : (
      <footer className={cx('rodape-loja relative mx-4 mt-4 pt-4 text-center sm:pb-14', showBar ? 'pb-28' : 'pb-8')} /* folgas menores: antes sobravam ~150px vazios depois do último produto */>
        <Ornament className="mx-auto mb-6 max-w-md" />
        <div className="relative mx-auto mb-4 size-20">
          <div className="absolute inset-0 rounded-full bg-violet-600/40 blur-2xl" />
          <img src="/elevva-512.webp" alt="" width={80} height={80} loading="lazy" decoding="async" className="relative size-20 rounded-full gold-ring" />
        </div>
        <p className="font-display text-2xl font-bold tracking-[0.25em]">
          <span className="text-gold">{ct.rodape_nome.split(' ')[0]}</span>{' '}
          <span className="text-violet-300">{ct.rodape_nome.split(' ').slice(1).join(' ')}</span>
        </p>
        {ct.rodape_slogan && <p className="mt-2 text-sm text-white/50">{ct.rodape_slogan}</p>}
        {ct.rodape_texto_extra && <p className="mx-auto mt-4 max-w-md whitespace-pre-line text-xs text-white/40">{ct.rodape_texto_extra}</p>}
        <div className="mt-6 flex justify-center gap-3">
          {settings?.whatsapp_loja && (
            <a href={waLink(settings.whatsapp_loja, 'Olá! Vim pelo site e gostaria de tirar uma dúvida 😊')} target="_blank" rel="noreferrer" aria-label="WhatsApp"
              className="grid size-10 place-items-center rounded-full ring-1 ring-white/15 transition hover:bg-emerald-500/15 hover:ring-emerald-400/50">
              <WhatsAppIcon className="size-4" />
            </a>
          )}
          {ct.instagram && (
            <a href={`https://instagram.com/${ct.instagram.replace(/^@/, '')}`} target="_blank" rel="noreferrer" aria-label="Instagram"
              className="grid size-10 place-items-center rounded-full ring-1 ring-white/15 transition hover:bg-fuchsia-500/15 hover:ring-fuchsia-400/50">
              <Instagram className="size-4" />
            </a>
          )}
        </div>
        <div className="mt-6"><Link to="/privacidade" className="inline-flex min-h-8 items-center text-xs text-white/60 underline underline-offset-4 transition hover:text-white">Política de privacidade</Link></div>
        <p className="mt-3 text-[11px] tracking-widest text-white/55">© {new Date().getFullYear()} {ct.rodape_nome}</p>
      </footer>
      )}

      <FreteRapido aberto={frete} onClose={fecharFrete} />

      <AnimatePresence>
        {showBar && (
          <motion.div initial={{ y: 100 }} animate={{ y: 0 }} exit={{ y: 100 }} className="fixed inset-x-0 bottom-0 z-40 px-3 safe-bottom">
            <Link to="/carrinho" className="btn-neon shine mx-auto flex max-w-xl items-center justify-between rounded-2xl px-5 py-4 shadow-[0_20px_60px_-15px_rgba(155,48,255,.9)]">
              <span className="flex items-center gap-2 font-semibold"><ShoppingBag className="size-5" /> {count} {count === 1 ? 'item' : 'itens'}</span>
              <span className="flex items-center gap-1 font-display">{brl(total)} <ChevronRight className="size-5" /></span>
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
