import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cx } from '../../components/ui'

/** Parte do Dashboard que abre e fecha. No celular começa fechada (a tela fica curta); no computador, aberta. Lembra a escolha neste aparelho. */
export function Secao({ id, titulo, icone, resumo, alerta, children }: { id: string; titulo: string; icone: ReactNode; resumo?: ReactNode; alerta?: boolean; children: ReactNode }) {
  const chave = `painel-secao-${id}`
  const [aberta, setAberta] = useState(() => {
    try { const v = localStorage.getItem(chave); if (v) return v === '1' } catch { /* sem armazenamento: usa o padrão */ }
    return window.matchMedia('(min-width: 1024px)').matches
  })
  const alternar = () => {
    const nova = !aberta
    setAberta(nova)
    try { localStorage.setItem(chave, nova ? '1' : '0') } catch { /* vale só nesta visita */ }
  }
  return (
    <section>
      <h2>
        <button type="button" onClick={alternar} aria-expanded={aberta} aria-controls={`secao-${id}`}
          className="glass flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition hover:brightness-125">
          <span className="shrink-0 text-cyan-300 [&>svg]:size-5">{icone}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg leading-tight">{titulo}</span>
            {resumo && <span className={cx('block text-xs', alerta ? 'text-amber-200' : 'text-white/65')}>{resumo}</span>}
          </span>
          <ChevronDown className={cx('size-5 shrink-0 text-white/60 transition-transform', aberta && 'rotate-180')} />
        </button>
      </h2>
      {/* fechada, nem desenha os gráficos: mais leve no celular */}
      {aberta && <div id={`secao-${id}`} className="mt-3 flex flex-col gap-5">{children}</div>}
    </section>
  )
}
