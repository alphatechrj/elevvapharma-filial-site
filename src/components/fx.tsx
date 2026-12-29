// Efeitos visuais da marca: cartões com profundidade, ornamentos e faixa animada.
import { motion } from 'framer-motion'
import { type ReactNode } from 'react'
import { cx } from './ui'

/** Cartão da vitrine: sem inclinação 3D nem molas (deixavam a página pesada); o contorno dourado continua. */
export function TiltCard({ children, className }: { children: ReactNode; className?: string; max?: number }) {
  return <div className={cx('border-glow', className)}>{children}</div>
}

/** Ornamento dourado — linha · lótus · linha (eco do logo). */
export function Ornament({ className }: { className?: string }) {
  return (
    <div className={cx('flex items-center gap-3', className)} aria-hidden>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-cyan-400/60 to-cyan-400/80" />
      <svg viewBox="0 0 40 24" className="h-5 w-8 text-cyan-300 drop-shadow-[0_0_8px_rgba(233,185,73,.7)]" fill="none" stroke="currentColor" strokeWidth="1.3">
        <path d="M20 3c3 4 3 10 0 17-3-7-3-13 0-17Z" />
        <path d="M20 20c-2-5-6-9-12-10 0 6 5 10 12 10Z" />
        <path d="M20 20c2-5 6-9 12-10 0 6-5 10-12 10Z" />
        <path d="M2 21h36" strokeOpacity=".5" />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-cyan-400/60 to-cyan-400/80" />
    </div>
  )
}

/** Faixa infinita com os diferenciais da loja. */
export function Marquee({ items }: { items: ReactNode[] }) {
  const row = (k: string) => (
    <div key={k} className="flex shrink-0 items-center gap-8 pr-8" aria-hidden={k === 'b'}>
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-8 whitespace-nowrap text-xs uppercase tracking-[0.3em] text-white/70">
          {it}<span className="text-cyan-300">✦</span>
        </span>
      ))}
    </div>
  )
  return (
    <div className="marquee relative -mx-4 overflow-hidden border-y border-cyan-400/15 bg-white/[.02] py-3 [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]">
      <div className="marquee-track flex w-max">{row('a')}{row('b')}</div>
    </div>
  )
}

/** Título de seção padronizado. */
export function SectionTitle({ kicker, title, sub }: { kicker: string; title: ReactNode; sub?: string }) {
  return (
    <div className="mb-6 text-center">
      <p className="mb-2 text-[11px] uppercase tracking-[0.45em] text-cyan-300">{kicker}</p>
      <h2 className="font-display text-3xl font-bold leading-tight sm:text-5xl">{title}</h2>
      <Ornament className="mx-auto mt-4 max-w-xs" />
      {sub && <p className="mt-3 text-sm text-white/55">{sub}</p>}
    </div>
  )
}
