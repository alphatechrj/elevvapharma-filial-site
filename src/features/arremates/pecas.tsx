import type { ReactNode } from 'react'
import { cx } from '../../components/ui'

/** Peças visuais da área Ações no grupo (mesmo estilo em todas as abas). */

export function Secao({ titulo, id, acao, children, className }: { titulo: ReactNode; id: string; acao?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cx('flex flex-col gap-2.5', className)}>
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h2 id={id} className="text-xs font-semibold uppercase tracking-[0.14em] text-white/55">{titulo}</h2>
        {acao}
      </div>
      {children}
    </section>
  )
}

/** Título numerado dos passos do Lançar. */
export function Passo({ n, titulo, id, extra }: { n: number; titulo: string; id: string; extra?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center gap-2.5">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-gold/15 text-xs font-bold text-gold ring-1 ring-gold/40">{n}</span>
      <h2 id={id} className="text-sm font-semibold text-white/85">{titulo}</h2>
      {extra && <span className="ml-auto text-xs text-white/40">{extra}</span>}
    </div>
  )
}

export function Stat({ rotulo, valor, cls, sub, grande }: { rotulo: string; valor: ReactNode; cls?: string; sub?: ReactNode; grande?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl bg-white/[0.035] px-3 py-2.5 ring-1 ring-white/[0.07]">
      <dt className="truncate text-[10.5px] font-medium uppercase tracking-wider text-white/45">{rotulo}</dt>
      <dd className={cx('truncate font-display tabular-nums', grande ? 'text-2xl' : 'text-lg', cls)}>{valor}</dd>
      {sub && <dd className="truncate text-[11px] text-white/45">{sub}</dd>}
    </div>
  )
}

/** Barra de progresso fina (ex.: recebido / esperado). */
export function Barra({ valor, total, cls = 'bg-emerald-400', rotulo }: { valor: number; total: number; cls?: string; rotulo: string }) {
  const pct = total > 0 ? Math.max(0, Math.min(100, (valor / total) * 100)) : 0
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]" role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', cls)} style={{ width: `${pct}%` }} />
    </div>
  )
}

/** Grupo de pílulas (filtros/abas). */
export function Pilulas<T extends string>({ itens, valor, onChange, rotulo }: {
  itens: { id: T; rotulo: ReactNode; extra?: ReactNode; icone?: ReactNode }[]; valor: T; onChange: (v: T) => void; rotulo: string
}) {
  return (
    <div className="-mx-1 -my-1 flex gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]" role="tablist" aria-label={rotulo}>
      {itens.map((x) => (
        <button key={x.id} type="button" role="tab" aria-selected={valor === x.id} onClick={() => onChange(x.id)}
          className={cx('flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium ring-1 transition',
            valor === x.id ? 'bg-gold/15 text-cyan-100 ring-gold/50' : 'bg-white/[0.04] text-white/60 ring-white/10 hover:text-white/80')}>
          {x.icone}{x.rotulo}{x.extra != null && <span className={cx('tabular-nums', valor === x.id ? 'text-cyan-200/70' : 'text-white/35')}>{x.extra}</span>}
        </button>
      ))}
    </div>
  )
}

/** Botão só com ícone, com rótulo acessível e dica. */
export function IconeBtn({ rotulo, onClick, children, perigo, disabled }: { rotulo: string; onClick: () => void; children: ReactNode; perigo?: boolean; disabled?: boolean }) {
  return (
    <button type="button" aria-label={rotulo} title={rotulo} onClick={onClick} disabled={disabled}
      className={cx('grid size-10 shrink-0 place-items-center rounded-xl ring-1 transition disabled:opacity-40',
        perigo ? 'text-rose-300/80 ring-rose-400/25 hover:bg-rose-500/10' : 'text-white/65 ring-white/10 hover:bg-white/[0.07] hover:text-white')}>
      {children}
    </button>
  )
}

export const pct = (m: number | null) => (m == null ? '—' : `${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`)
