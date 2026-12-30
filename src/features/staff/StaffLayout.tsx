import { NavLink, Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import { Bot, AlertTriangle, BarChart3, Gavel, Camera, ClipboardList, ExternalLink, Gift, History, LayoutTemplate, Link2, LogOut, Menu, Move, Package, PanelLeftClose, PanelLeftOpen, Pencil, PlusCircle, Settings, Tags, Target, Ticket, Trash2, TrendingUp, Users, Wallet, Warehouse, type LucideIcon } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api'
import { useCatalog, useSession } from '../../lib/store'
import { Button, Input, Sheet, Spinner, cx, toast } from '../../components/ui'
import { Avatar, squareImage } from '../../components/Avatar'
import { DemoBanner, Logo } from '../catalog/PublicLayout'
import { usePanelManifest } from '../../lib/pwa'
import type { Profile } from '../../lib/types'
import { mesmoMenu, montarMenu, type GrupoMenu } from '../../lib/menuPainel'
import { OrganizarMenu } from './OrganizarMenu'
import { LoginPage } from '../auth/LoginPage'

type Grupo = 'Vendas' | 'Grupo do WhatsApp' | 'Loja' | 'Gestão'
const GRUPOS: Grupo[] = ['Vendas', 'Grupo do WhatsApp', 'Loja', 'Gestão']
interface Item { grupo: Grupo; to: string; label: string; short?: string; icon: LucideIcon; admin?: boolean; mobile?: boolean }
export const ITEMS: Item[] = [
  { to: 'dashboard', label: 'Dashboard', short: 'Início', icon: BarChart3, admin: true, mobile: true, grupo: 'Vendas' },
  { to: 'pedidos', label: 'Pedidos', icon: ClipboardList, mobile: true, grupo: 'Vendas' },
  { to: 'novo', label: 'Novo pedido', short: 'Novo', icon: PlusCircle, mobile: true, grupo: 'Vendas' },
  { to: 'links', label: 'Links', icon: Link2, mobile: true, grupo: 'Vendas' },
  { to: 'relatorios', label: 'Relatórios', icon: TrendingUp, grupo: 'Vendas' },
  { to: 'caixa', label: 'Caixa do dia', icon: Wallet, admin: true, grupo: 'Vendas' },
  { to: 'metas', label: 'Metas', icon: Target, admin: true, grupo: 'Vendas' },
  { to: 'ia', label: 'Elevva IA', short: 'IA', icon: Bot, admin: true, grupo: 'Vendas' },
  { to: 'arremates', label: 'Dinâmicas', icon: Gavel, grupo: 'Grupo do WhatsApp' },
  { to: 'rifinha', label: 'Rifinha', icon: Ticket, admin: true, grupo: 'Grupo do WhatsApp' },
  { to: 'lista-misteriosa', label: 'Lista misteriosa', icon: Gift, admin: true, grupo: 'Grupo do WhatsApp' },
  { to: 'produtos', label: 'Produtos', icon: Package, admin: true, grupo: 'Loja' },
  { to: 'categorias', label: 'Categorias', icon: Tags, admin: true, grupo: 'Loja' },
  { to: 'conteudo', label: 'Conteúdo do site', icon: LayoutTemplate, admin: true, grupo: 'Loja' },
  { to: 'centros', label: 'Centros de envio', icon: Warehouse, admin: true, grupo: 'Loja' },
  { to: 'erros-frete', label: 'Erros de frete', icon: AlertTriangle, admin: true, grupo: 'Loja' },
  { to: 'equipe', label: 'Equipe', icon: Users, admin: true, grupo: 'Gestão' },
  { to: 'historico', label: 'Histórico', icon: History, admin: true, grupo: 'Gestão' },
  { to: 'config', label: 'Configurações', icon: Settings, admin: true, grupo: 'Gestão' },
]
const ADMIN_ONLY = ITEMS.filter((i) => i.admin).map((i) => i.to)

export function useMe() { return useOutletContext<{ me: Profile }>().me }

/** Ao abrir o painel (ícone do app ou /painel): ADM cai no Início; vendedora em Pedidos (Início é só do ADM). */
export function PanelHome() {
  const me = useMe()
  return <Navigate to={me.role === 'admin' ? 'dashboard' : 'pedidos'} replace />
}

export function StaffLayout() {
  usePanelManifest()
  const { profile, loading, refresh } = useSession()
  const { load } = useCatalog()
  const { pathname } = useLocation()
  const [ausente, setAusente] = useState<boolean | null>(null)
  const [perfilAberto, setPerfilAberto] = useState(false)
  const [menuAberto, setMenuAberto] = useState(false)
  useEffect(() => { setMenuAberto(false) }, [pathname])
  const [rascunho, setRascunho] = useState<GrupoMenu[] | null>(null)      // organizando o menu agora
  const [recemSalvo, setRecemSalvo] = useState<GrupoMenu[] | null>(null)  // vale já, antes de o servidor responder
  const [menuRecolhido, setMenuRecolhido] = useMenuRecolhido()
  useEffect(() => { load() }, [load])
  useEffect(() => { setAusente(profile?.ausente ?? false) }, [profile?.id, profile?.ausente])

  async function toggleAusente() {
    if (!profile) return
    const novo = !ausente
    try { await api.setAbsent(profile.id, novo); setAusente(novo); toast.ok(novo ? 'Você está off: avisos de rotina pausados (urgentes continuam chegando)' : 'Você está online: avisos ligados') }
    catch (e) { toast.err(e) }
  }
  const AusenteBtn = ({ small }: { small?: boolean }) => (
    <button onClick={toggleAusente} title="Online: recebe todos os avisos. Off: pausa os avisos de rotina (urgentes continuam). Toque para alternar."
      className={cx('flex shrink-0 items-center gap-1.5 rounded-full ring-1 transition', small ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1 text-xs',
        ausente ? 'bg-white/10 text-white/80 ring-white/25' : 'bg-emerald-500/25 font-semibold text-emerald-50 ring-emerald-400/70 hover:bg-emerald-500/30')}>
      <span className={cx('size-2 rounded-full', ausente ? 'bg-zinc-400' : 'bg-emerald-400')} /> {ausente ? 'Off' : 'Online'}
    </button>
  )

  if (loading) return <Spinner label="Carregando…" />
  // sem login, a entrada aparece no próprio endereço: depois de entrar, a pessoa continua na tela que abriu
  if (!profile) return <LoginPage aoEntrar={refresh} />
  const isAdmin = profile.role === 'admin'
  const seg = pathname.split('/')[2]
  if (!isAdmin && ADMIN_ONLY.includes(seg)) return <Navigate to="/painel/pedidos" replace />
  const items = ITEMS.filter((i) => isAdmin || !i.admin)
    .map((i) => (!isAdmin && i.to === 'relatorios' ? { ...i, label: 'Meus números', short: 'Números' } : i))
  // celular: ADM tem os 4 do dia a dia + "Menu" com o resto; vendedora tem poucos itens e todos cabem na barra
  const mobileItems = isAdmin ? items.filter((i) => i.mobile) : items
  const padrao = montarMenu(items, GRUPOS)
  const menu = recemSalvo ?? montarMenu(items, GRUPOS, profile.menu)
  const grupos = menu.map((g) => ({ g: g.grupo, lista: g.itens.map((to) => items.find((i) => i.to === to)!) })).filter((x) => x.lista.length > 0)
  /** Fechar também salva: ninguém perde a ordem por tocar no X. */
  async function fecharMenu(continuarAberto = false) {
    const novo = rascunho
    setRascunho(null); if (!continuarAberto) setMenuAberto(false)
    if (!novo || mesmoMenu(novo, menu)) return
    setRecemSalvo(novo)
    try { await api.setMyMenu(mesmoMenu(novo, padrao) ? null : novo); await refresh(); toast.ok('Menu organizado') }
    catch (e) { toast.err(e) } finally { setRecemSalvo(null) }
  }
  const noMenu = isAdmin && !mobileItems.some((i) => pathname.startsWith(`/painel/${i.to}`))

  return (
    <div className="app-shell min-h-dvh lg:flex">
      <aside className={cx('scroll-discreto sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto overflow-x-hidden border-r border-white/5 transition-[width] duration-200 lg:flex',
        menuRecolhido ? 'w-[72px] gap-0.5 px-2.5 py-3' : 'w-64 gap-1 p-4')}>
        <div className={cx('flex items-center', menuRecolhido ? 'mb-3 justify-center' : 'mb-6 justify-between gap-2 px-2')}>
          {!menuRecolhido && <Logo small solid to="/painel" />}
          <button onClick={() => setMenuRecolhido((v) => !v)} aria-expanded={!menuRecolhido}
            aria-label={menuRecolhido ? 'Abrir o menu' : 'Recolher o menu'} title={`${menuRecolhido ? 'Abrir o menu' : 'Recolher o menu'} (Ctrl+B)`}
            className="grid size-9 shrink-0 place-items-center rounded-xl text-white/60 ring-1 ring-white/10 transition hover:bg-white/5 hover:text-white">
            {menuRecolhido ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
          </button>
        </div>
        {grupos.map(({ g, lista }, n) => (
          <div key={g} role="group" aria-label={g} className={cx(n > 0 && (menuRecolhido ? 'mt-1.5 border-t border-white/10 pt-1.5' : 'mt-2.5'))}>
            {!menuRecolhido && isAdmin && <p className="px-3 pb-1 text-[11px] font-semibold text-white/55">{g}</p>}
            {lista.map((i) => <SideLink key={i.to} item={i} compacto={menuRecolhido} />)}
          </div>
        ))}
        {isAdmin && (
          <button type="button" onClick={() => { setRascunho(menu); setMenuAberto(true) }} title="Organizar o menu" aria-label="Organizar o menu"
            className={cx('mt-2 flex items-center gap-3 rounded-xl py-2 text-sm text-white/60 hover:bg-white/5', menuRecolhido ? 'justify-center' : 'px-3')}>
            <Move className={menuRecolhido ? 'size-5' : 'size-4'} /> {!menuRecolhido && 'Organizar menu'}
          </button>
        )}
        <a href="/" target="_blank" rel="noreferrer" title={menuRecolhido ? 'Ver site' : undefined} aria-label={menuRecolhido ? 'Ver site' : undefined}
          className={cx('flex items-center gap-3 rounded-xl py-2.5 text-sm text-white/60 hover:bg-white/5', menuRecolhido ? 'justify-center' : 'px-3')}>
          <ExternalLink className={menuRecolhido ? 'size-5' : 'size-4'} /> {!menuRecolhido && 'Ver site'}
        </a>
        {menuRecolhido ? (
          <button onClick={() => setPerfilAberto(true)} className="mt-auto flex justify-center pt-3" title="Meu perfil, status e sair" aria-label="Meu perfil">
            <Avatar nome={profile.nome} url={profile.avatar_url} size={40} />
          </button>
        ) : (
        <div className="mt-auto rounded-xl bg-white/5 p-3 text-sm">
          <button onClick={() => setPerfilAberto(true)} className="flex w-full items-center gap-3 text-left" title="Meu perfil e foto">
            <Avatar nome={profile.nome} url={profile.avatar_url} size={40} />
            <span className="min-w-0 truncate font-medium">{profile.nome}</span>
          </button>
          <div className="mt-3 flex items-center justify-between">
            <AusenteBtn />
            <button onClick={() => api.signOut()} className="flex items-center gap-1 text-xs text-rose-300"><LogOut className="size-3.5" /> Sair</button>
          </div>
        </div>
        )}
      </aside>

      <div className="min-w-0 flex-1">
        <DemoBanner />
        {/* topo do celular: fundo sólido, respeita o entalhe do iPhone; Sair fica dentro do perfil para não apertar */}
        <header className="relative z-30 border-b border-white/10 bg-[#120818] shadow-[0_8px_24px_-12px_rgba(0,0,0,.9)] lg:hidden panel-top">
          <div className="safe-x flex h-14 items-center justify-between gap-3">
            <div className="min-w-0 shrink"><Logo small solid to="/painel" /></div>
            <div className="flex shrink-0 items-center gap-2.5">
              <AusenteBtn small />
              <button onClick={() => setPerfilAberto(true)} aria-label="Meu perfil" className="rounded-full active:scale-95">
                <Avatar nome={profile.nome} url={profile.avatar_url} size={36} />
              </button>
            </div>
          </div>
          <span className="block h-px bg-gradient-to-r from-transparent via-[#f5cd6b]/60 to-transparent" />
        </header>
        <main className="safe-x mx-auto max-w-5xl pb-[calc(5rem+env(safe-area-inset-bottom))] pt-3 lg:px-4 lg:pb-10">
          {/* troca de tela dentro do painel: só o conteúdo mostra "carregando", o menu fica */}
          <Suspense fallback={<Spinner />}><Outlet context={{ me: profile }} /></Suspense>
        </main>
      </div>

      {/* no iPhone a área da barrinha tem 34px; usamos só o necessário para não sobrar um vão embaixo */}
      <nav className="bottom-bar fixed inset-x-0 bottom-0 z-40 grid border-t border-white/10 bg-[#120818] pb-[max(6px,calc(env(safe-area-inset-bottom)-16px))] lg:hidden"
        style={{ gridTemplateColumns: `repeat(${mobileItems.length + (isAdmin ? 1 : 0)}, minmax(0, 1fr))` }}>
        {mobileItems.map((i) => (
          <NavLink key={i.to} to={i.to} className={({ isActive }) => cx('flex min-w-0 flex-col items-center gap-1 pb-1 pt-2 text-[11px] leading-none', isActive ? 'text-cyan-300' : 'text-white/60')}>
            <i.icon className="size-[22px]" /><span className="max-w-full truncate px-0.5">{i.short ?? i.label}</span>
          </NavLink>
        ))}
        {isAdmin && (
          <button type="button" onClick={() => setMenuAberto(true)} aria-haspopup="dialog" aria-expanded={menuAberto}
            className={cx('flex min-w-0 flex-col items-center gap-1 pb-1 pt-2 text-[11px] leading-none', noMenu ? 'text-cyan-300' : 'text-white/60')}>
            <Menu className="size-[22px]" /><span>Menu</span>
          </button>
        )}
      </nav>

      <Sheet open={menuAberto} onClose={() => fecharMenu()} title={rascunho ? 'Organizar menu' : 'Menu'}>
        {rascunho ? (
          <>
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-xs leading-snug text-white/65">Segure um quadrinho e arraste. As setas mudam a ordem dos grupos.</p>
              <Button type="button" size="sm" className="shrink-0" onClick={() => fecharMenu(true)}>Pronto</Button>
            </div>
            <OrganizarMenu menu={rascunho} telas={items} onMudar={setRascunho} />
            <Button type="button" variant="ghost" size="sm" className="mt-5 w-full" disabled={mesmoMenu(rascunho, padrao)} onClick={() => setRascunho(padrao)}>Ordem original</Button>
          </>
        ) : (
        <nav aria-label="Todas as telas" className="flex flex-col gap-4">
          {grupos.map(({ g, lista }, n) => (
            <div key={g}>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-white/65">{g}</p>
                {n === 0 && (
                  <button type="button" onClick={() => setRascunho(menu)} className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-white/70 ring-1 ring-white/10 hover:bg-white/10">
                    <Move className="size-3.5" /> Organizar
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {lista.map((i) => (
                  <NavLink key={i.to} to={i.to} onClick={() => setMenuAberto(false)}
                    className={({ isActive }) => cx('flex min-h-[74px] flex-col items-center justify-center gap-1.5 rounded-2xl px-1 py-2 text-center text-xs leading-tight ring-1',
                      isActive ? 'bg-cyan-400/20 text-cyan-100 ring-cyan-300' : 'bg-white/5 text-white/90 ring-white/10 active:bg-white/10')}>
                    <i.icon className="size-5 shrink-0" />{i.label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        )}
      </Sheet>

      <ProfileSheet open={perfilAberto} onClose={() => setPerfilAberto(false)} profile={profile}
        onChanged={refresh} ausenteBtn={<AusenteBtn />} />
    </div>
  )
}

function ProfileSheet({ open, onClose, profile, onChanged, ausenteBtn }: {
  open: boolean; onClose: () => void; profile: Profile; onChanged: () => Promise<void> | void; ausenteBtn: React.ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [novoNome, setNovoNome] = useState<string | null>(null)   // null = só mostrando

  async function escolher(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) return toast.err(new Error('Escolha uma imagem (JPG, PNG ou HEIC).'))
    setBusy(true)
    try {
      const foto = await squareImage(file)
      setPreview(URL.createObjectURL(foto))
      await api.setMyAvatar(foto)
      await onChanged()
      toast.ok('Foto atualizada')
    } catch (e) { toast.err(e); setPreview(null) }
    finally { setBusy(false); if (input.current) input.current.value = '' }
  }
  async function remover() {
    setBusy(true)
    try { await api.setMyAvatar(null); setPreview(null); await onChanged(); toast.ok('Foto removida') }
    catch (e) { toast.err(e) } finally { setBusy(false) }
  }
  async function salvarNome() {
    const nome = (novoNome ?? '').trim().replace(/\s+/g, ' ')
    if (nome.length < 2) return toast.err(new Error('Informe o nome.'))
    setBusy(true)
    try { await api.updateSeller(profile.id, nome, profile.whatsapp ?? ''); await onChanged(); setNovoNome(null); toast.ok('Nome atualizado') }
    catch (e) { toast.err(e) } finally { setBusy(false) }
  }
  const url = preview ?? profile.avatar_url

  return (
    <Sheet open={open} onClose={onClose} title="Meu perfil">
      <div className="flex flex-col items-center text-center">
        <button onClick={() => input.current?.click()} disabled={busy} className="relative rounded-full" aria-label="Trocar foto">
          <Avatar nome={profile.nome} url={url} size={112} className="ring-4 ring-[#f5cd6b]/40" />
          <span className="absolute bottom-0 right-0 grid size-9 place-items-center rounded-full bg-[#f5cd6b] text-[#1f0f24] shadow-lg ring-4 ring-[#160a1f]">
            {busy ? <span className="size-4 animate-spin rounded-full border-2 border-[#1f0f24] border-t-transparent" /> : <Camera className="size-4" />}
          </span>
        </button>
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => escolher(e.target.files?.[0])} />
        {novoNome === null ? (
          <div className="mt-3 flex items-center gap-1">
            <span className="font-display text-lg">{profile.nome}</span>
            {profile.role === 'admin' && (
              <button type="button" onClick={() => setNovoNome(profile.nome)} aria-label="Alterar meu nome" title="Alterar meu nome" className="grid size-9 place-items-center rounded-lg text-white/60 hover:bg-white/10"><Pencil className="size-4" /></button>
            )}
          </div>
        ) : (
          <form className="mb-2 mt-3 flex w-full gap-2" onSubmit={(e) => { e.preventDefault(); salvarNome() }}>
            <Input autoFocus aria-label="Meu nome" value={novoNome} maxLength={60} onChange={(e) => setNovoNome(e.target.value)} />
            <Button type="submit" loading={busy}>Salvar</Button>
          </form>
        )}
        {profile.email && <div className="text-xs text-white/50">{profile.email}</div>}

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button onClick={() => input.current?.click()} disabled={busy}
            className="flex items-center gap-1.5 rounded-xl bg-cyan-400/15 px-3 py-2 text-sm text-cyan-100 ring-1 ring-cyan-300/40 disabled:opacity-50">
            <Camera className="size-4" /> {url ? 'Trocar foto' : 'Adicionar foto'}
          </button>
          {url && (
            <button onClick={remover} disabled={busy} className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-rose-200 ring-1 ring-rose-300/30 disabled:opacity-50">
              <Trash2 className="size-4" /> Remover
            </button>
          )}
        </div>
        <p className="mt-2 text-[11px] text-white/40">A foto aparece para a equipe no painel. Ela é recortada em quadrado automaticamente.</p>

        <div className="mt-5 flex w-full items-center justify-between rounded-xl bg-white/5 p-3 text-left text-sm">
          <span>Status para a equipe</span>{ausenteBtn}
        </div>
        <p className="mt-1 text-[11px] text-white/40">Off pausa os avisos de rotina no seu celular. Pedidos urgentes continuam chegando, e se todas estiverem Off, todas recebem.</p>
        <a href="/" target="_blank" rel="noreferrer" className="mt-2 flex w-full items-center gap-2 rounded-xl bg-white/5 p-3 text-left text-sm text-white/80">
          <ExternalLink className="size-4" /> Ver site da loja
        </a>
        <button onClick={() => api.signOut()} className="mt-2 flex w-full items-center gap-2 rounded-xl bg-rose-500/10 p-3 text-left text-sm text-rose-200 ring-1 ring-rose-400/20">
          <LogOut className="size-4" /> Sair da conta
        </button>
      </div>
    </Sheet>
  )
}

function SideLink({ item, compacto }: { item: Item; compacto?: boolean }) {
  return (
    <NavLink to={item.to} title={compacto ? item.label : undefined} aria-label={compacto ? item.label : undefined}
      className={({ isActive }) => cx('flex items-center gap-3 rounded-xl text-sm transition', compacto ? 'justify-center px-0 py-2' : 'px-3 py-[7px]',
        isActive ? 'bg-cyan-400/10 text-cyan-200 ring-1 ring-cyan-400/30' : 'text-white/75 hover:bg-white/5')}>
      <item.icon className={compacto ? 'size-5' : 'size-4'} /> {!compacto && item.label}
    </NavLink>
  )
}

/** Menu lateral do computador: aberto ou recolhido (só ícones). Lembra a escolha neste navegador. Atalho: Ctrl+B. */
const CHAVE_MENU = 'painel-menu-recolhido'
function useMenuRecolhido() {
  const [recolhido, setRecolhido] = useState(() => { try { return localStorage.getItem(CHAVE_MENU) === '1' } catch { return false } })
  useEffect(() => { try { localStorage.setItem(CHAVE_MENU, recolhido ? '1' : '0') } catch { /* sem armazenamento: só nesta visita */ } }, [recolhido])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // não age enquanto a pessoa digita num campo
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); setRecolhido((v) => !v) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return [recolhido, setRecolhido] as const
}
