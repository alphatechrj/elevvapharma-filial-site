import { Copy, ExternalLink, LogIn, Search, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Empty, Input, Spinner, toast } from '../../components/ui'
import { copiar } from '../../lib/copiar'
import { stockState, useCatalog } from '../../lib/store'
import { ITEMS, useMe } from './StaffLayout'

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const botao = 'grid size-11 shrink-0 place-items-center rounded-xl ring-1 transition'

function Linha({ nome, url, etiqueta, icone: Icone, children }: { nome: string; url: string; etiqueta?: string; icone?: LucideIcon; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-2 px-4 py-2.5">
      {Icone && <Icone className="mr-1 size-4 shrink-0 text-white/50" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium leading-snug">{nome}{etiqueta && <span className="ml-2 whitespace-nowrap rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-normal text-amber-100">{etiqueta}</span>}</div>
        <div className="truncate text-xs text-white/60">{url.replace(/^https?:\/\//, '')}</div>
      </div>
      <button type="button" aria-label={`Copiar link: ${nome}`} title="Copiar link" className={children ? `${botao} text-white/70 ring-white/15 hover:bg-white/10` : 'flex h-11 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-medium text-cyan-200 ring-1 ring-cyan-400/40 transition hover:bg-white/10'}
        onClick={() => copiar(url).then(() => toast.ok('Link copiado'), toast.err)}><Copy className="size-4" />{!children && ' Copiar'}</button>
      {children}
    </li>
  )
}

const Grupo = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className="mb-5">
    <h2 className="mb-2 font-display text-sm tracking-wider text-white/60">{titulo}</h2>
    <ul className="glass divide-y divide-white/5 rounded-2xl">{children}</ul>
  </section>
)

/** Links para mandar ao cliente. Categoria ou produto novo entra sozinho; desativado sai. */
export function LinksDeCliente() {
  const { products, categories, reservations, loaded } = useCatalog()
  const [busca, setBusca] = useState('')
  const url = (c: string) => location.origin + c
  const linha = (nome: string, caminho: string, etiqueta?: string) => <Linha key={caminho} nome={nome} url={url(caminho)} etiqueta={etiqueta} />
  const termo = semAcento(busca.trim())
  const ativos = products.filter((p) => p.ativo && semAcento(p.nome).includes(termo)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
  const cats = categories.filter((c) => c.ativo).sort((a, b) => a.ordem - b.ordem)
  return (
    <>
      <p className="mb-4 text-sm text-white/60">Pode enviar à vontade: toque em Copiar e cole na conversa.</p>
      <Grupo titulo="Principais">
        {linha('Loja', '/')}
        {linha('Rifinha', '/rifinha')}
        {linha('Lista misteriosa', '/lista-misteriosa')}
      </Grupo>
      {cats.length > 0 && <Grupo titulo="Categorias">{cats.map((c) => linha(c.nome, `/c/${c.slug}`))}</Grupo>}
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/50" aria-hidden="true" />
        <Input type="search" className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar produto" aria-label="Buscar produto" />
      </div>
      {!loaded ? <Spinner label="Carregando produtos…" />
        : ativos.length === 0 ? <Empty title="Nenhum produto encontrado">Tente outro nome.</Empty>
          : <Grupo titulo={`Produtos (${ativos.length})`}>{ativos.map((p) => linha(p.nome, `/p/${p.slug}`, stockState(p, reservations).kind === 'esgotado' ? 'Esgotado' : undefined))}</Grupo>}
    </>
  )
}

/** Telas do painel que esta pessoa pode abrir (o vendedor não vê as do ADM). */
export function LinksDaEquipe() {
  const adm = useMe().role === 'admin'
  const url = (c: string) => location.origin + c
  const linha = (nome: string, caminho: string, icone: LucideIcon) => (
    <Linha key={caminho} nome={nome} url={url(caminho)} icone={icone}>
      <Link to={caminho} aria-label={`Abrir: ${nome}`} title="Abrir" className={`${botao} text-cyan-200 ring-cyan-400/40 hover:bg-white/10`}><ExternalLink className="size-4" /></Link>
    </Linha>
  )
  const telas = ITEMS.filter((i) => i.to !== 'links')
  return (
    <>
      <p className="mb-4 rounded-xl bg-amber-500/15 px-3 py-2 text-sm text-amber-100 ring-1 ring-amber-400/40">Só para a equipe: não envie para clientes. Todos pedem e-mail e senha.</p>
      <Grupo titulo="Entrada">{linha('Entrada do painel', '/painel', LogIn)}</Grupo>
      <Grupo titulo={adm ? 'Vendedores e ADM' : 'Suas telas'}>{telas.filter((i) => !i.admin).map((i) => linha(!adm && i.to === 'relatorios' ? 'Meus números' : i.label, `/painel/${i.to}`, i.icon))}</Grupo>
      {adm && <Grupo titulo="Só ADM">{telas.filter((i) => i.admin).map((i) => linha(i.label, `/painel/${i.to}`, i.icon))}</Grupo>}
    </>
  )
}
