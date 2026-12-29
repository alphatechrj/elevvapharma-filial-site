import { ArrowDown, ArrowUp, ExternalLink, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { api } from '../../lib/api'
import { useCatalog } from '../../lib/store'
import { DEFAULT_CONTENT, mergeContent, type SiteContent } from '../../lib/content'
import { SITE_ICONS, siteIcon } from '../../components/siteIcons'
import { Button, Card, Field, Input, Select, Spinner, Textarea, cx, toast } from '../../components/ui'

/** Editor de todo o conteúdo da página inicial e do rodapé. */
export function ContentPage() {
  const reload = useCatalog((s) => s.load)
  const [c, setC] = useState<SiteContent | null>(null)
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.getSettings().then((s) => { const m = mergeContent(s.conteudo); setC(m); setSaved(JSON.stringify(m)) }).catch(toast.err)
  }, [])
  if (!c) return <Spinner />
  const dirty = JSON.stringify(c) !== saved
  const up = <K extends keyof SiteContent>(k: K, v: SiteContent[K]) => setC({ ...c, [k]: v })

  async function save() {
    setBusy(true)
    try {
      await api.saveSettings({ conteudo: c! })
      setSaved(JSON.stringify(c)); await reload(); toast.ok('Site atualizado')
    } catch (e) { toast.err(e) } finally { setBusy(false) }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl">Conteúdo do site</h1>
          <p className="text-sm text-white/50">Edite as seções da página inicial e o rodapé. Produtos ficam em “Produtos”.</p>
        </div>
        <a href="/" target="_blank" rel="noreferrer"><Button variant="ghost" size="sm"><ExternalLink className="size-4" /> Ver site</Button></a>
      </div>

      <Section title="Botão “Calcular frete” no topo" toggle={{ on: !!c.hero_frete_titulo, set: (v) => up('hero_frete_titulo', v ? DEFAULT_CONTENT.hero_frete_titulo : '') }}>
        <p className="text-sm text-white/55">A loja abre direto nos produtos. As seções abaixo, quando visíveis, aparecem depois deles.</p>
      </Section>

      <Section title="Faixa animada" toggle={{ on: c.mostrar_faixa, set: (v) => up('mostrar_faixa', v) }}>
        <ListEditor items={c.faixa_itens} onChange={(v) => up('faixa_itens', v)} make={() => 'Novo item'}
          render={(s, set) => <Input className="flex-1" value={s} onChange={(e) => set(e.target.value)} />} />
      </Section>

      <Section title="Pilares (cards de confiança)" toggle={{ on: c.mostrar_pilares, set: (v) => up('mostrar_pilares', v) }}>
        <ListEditor items={c.pilares} max={6} onChange={(v) => up('pilares', v)} make={() => ({ icone: 'star', titulo: 'Novo pilar', texto: '' })}
          render={(p, set) => (
            <div className="grid flex-1 gap-2">
              <div className="grid grid-cols-[8rem_1fr] gap-2">
                <IconSelect value={p.icone} onChange={(icone) => set({ ...p, icone })} />
                <Input placeholder="Título" value={p.titulo} onChange={(e) => set({ ...p, titulo: e.target.value })} />
              </div>
              <Textarea className="min-h-16" placeholder="Texto" value={p.texto} onChange={(e) => set({ ...p, texto: e.target.value })} />
            </div>
          )} />
      </Section>

      <Section title="Em destaque (carrossel de produtos)" toggle={{ on: c.mostrar_destaques, set: (v) => up('mostrar_destaques', v) }}>
        <p className="text-sm text-white/55">Mostra na tela inicial os produtos marcados como destaque (ou com preço por quantidade).</p>
      </Section>

      <Section title="Rodapé e redes">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Nome no rodapé" hint="1ª palavra em dourado, resto em roxo"><Input value={c.rodape_nome} onChange={(e) => up('rodape_nome', e.target.value)} /></Field>
          <Field label="Slogan"><Input value={c.rodape_slogan} onChange={(e) => up('rodape_slogan', e.target.value)} /></Field>
          <Field label="Instagram" hint="ex.: @elevvapharma — vazio = esconder"><Input value={c.instagram} onChange={(e) => up('instagram', e.target.value)} /></Field>
          <Field label="WhatsApp do rodapé" hint="vem de Configurações › WhatsApp da loja"><Input disabled value="(Configurações)" /></Field>
        </div>
        <Field label="Texto extra (horário, endereço, CNPJ…)"><Textarea value={c.rodape_texto_extra} onChange={(e) => up('rodape_texto_extra', e.target.value)} /></Field>
      </Section>

      <div className="fixed inset-x-0 bottom-16 z-30 px-4 lg:bottom-4 lg:left-64">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 rounded-2xl bg-panel/95 p-3 shadow-2xl ring-1 ring-white/10 backdrop-blur">
          <button className="flex items-center gap-1 text-xs text-white/50 hover:text-white" onClick={() => { if (confirm('Voltar todos os textos ao padrão?')) setC({ ...DEFAULT_CONTENT }) }}>
            <RotateCcw className="size-3.5" /> Restaurar padrão
          </button>
          <span className={cx('text-xs', dirty ? 'text-amber-300' : 'text-white/40')}>{dirty ? 'Alterações não salvas' : 'Tudo salvo'}</span>
          <Button loading={busy} disabled={!dirty} onClick={save}><Save className="size-4" /> Salvar</Button>
        </div>
      </div>
    </div>
  )
}

function Section({ title, children, toggle }: { title: string; children: ReactNode; toggle?: { on: boolean; set: (v: boolean) => void } }) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-sm tracking-wider text-white/80">{title}</h2>
        {toggle && (
          <button onClick={() => toggle.set(!toggle.on)} role="switch" aria-checked={toggle.on}
            className={cx('flex items-center gap-2 text-xs', toggle.on ? 'text-cyan-200' : 'text-white/40')}>
            {toggle.on ? 'Visível' : 'Oculto'}
            <span className={cx('relative h-5 w-9 rounded-full transition', toggle.on ? 'bg-cyan-400/60' : 'bg-white/15')}>
              <span className={cx('absolute top-0.5 size-4 rounded-full bg-white transition-all', toggle.on ? 'left-4.5' : 'left-0.5')} />
            </span>
          </button>
        )}
      </div>
      {(!toggle || toggle.on) && children}
    </Card>
  )
}

function IconSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const Icon = siteIcon(value)
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-cyan-300" />
      <Select className="pl-9" value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(SITE_ICONS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </Select>
    </div>
  )
}

function ListEditor<T>({ items, onChange, render, make, max }: {
  items: T[]; onChange: (v: T[]) => void; render: (item: T, set: (v: T) => void) => ReactNode; make: () => T; max?: number
}) {
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= items.length) return
    const n = [...items]; [n[i], n[j]] = [n[j], n[i]]; onChange(n)
  }
  return (
    <div className="flex flex-col gap-2">
      {items.map((it, i) => (
        <div key={i} className="flex items-start gap-2 rounded-xl bg-white/[.02] p-2 ring-1 ring-white/5">
          {render(it, (v) => onChange(items.map((x, k) => (k === i ? v : x))))}
          <div className="flex shrink-0 flex-col">
            <button className="p-1 text-white/40 hover:text-white disabled:opacity-20" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir"><ArrowUp className="size-4" /></button>
            <button className="p-1 text-white/40 hover:text-white disabled:opacity-20" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Descer"><ArrowDown className="size-4" /></button>
          </div>
          <button className="p-2 text-white/40 hover:text-rose-300" onClick={() => onChange(items.filter((_, k) => k !== i))} aria-label="Remover"><Trash2 className="size-4" /></button>
        </div>
      ))}
      {(!max || items.length < max) && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => onChange([...items, make()])}><Plus className="size-4" /> Adicionar</Button>
      )}
    </div>
  )
}
