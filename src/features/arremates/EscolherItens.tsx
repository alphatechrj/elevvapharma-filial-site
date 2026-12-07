import { Minus, Plus } from 'lucide-react'
import { brl } from '../../lib/format'
import { cx } from '../../components/ui'
import type { GrupoProduto } from '../../lib/types'

/**
 * Lista de produtos com − / + para montar o pedido. `devolve` = unidades que o próprio pedido já reserva
 * (ao editar, elas contam como disponíveis). O + para no que há em estoque.
 */
export function EscolherItens({ produtos, qtd, onChange, devolve = {} }: {
  produtos: GrupoProduto[]; qtd: Record<string, number>; onChange: (q: Record<string, number>) => void; devolve?: Record<string, number>
}) {
  const ativos = produtos.filter((p) => p.ativo || (qtd[p.id] ?? 0) > 0)
  if (!ativos.length) return <p className="py-6 text-center text-sm text-white/45">Nenhum produto ativo. O ADM cadastra em <b>Produtos</b>.</p>
  const mudar = (id: string, n: number) => {
    const novo = { ...qtd }
    if (n > 0) novo[id] = n; else delete novo[id]
    onChange(novo)
  }
  return (
    <ul className="flex flex-col gap-2">
      {ativos.map((p) => {
        const n = qtd[p.id] ?? 0
        const disp = p.estoque + (devolve[p.id] ?? 0)
        const restam = disp - n
        return (
          <li key={p.id} className={cx('flex items-center gap-3 rounded-2xl py-2.5 pl-4 pr-2.5 ring-1 transition', n > 0 ? 'bg-gold/[0.08] ring-gold/40' : disp <= 0 ? 'bg-white/[0.02] opacity-60 ring-white/[0.06]' : 'bg-white/[0.03] ring-white/10')}>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{p.nome}</p>
              <p className="text-xs tabular-nums text-white/50">
                {brl(p.preco_venda)} ·{' '}
                {disp <= 0 ? <span className="font-semibold text-rose-300">esgotado</span>
                  : <span className={cx(restam <= 0 ? 'text-rose-300' : restam <= p.estoque_minimo ? 'text-amber-200' : 'text-white/60')}>
                    {restam} {restam === 1 ? 'disponível' : 'disponíveis'}</span>}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" aria-label={`Menos ${p.nome}`} disabled={n === 0} onClick={() => mudar(p.id, n - 1)}
                className="grid size-11 place-items-center rounded-xl bg-white/5 ring-1 ring-white/10 active:scale-95 disabled:opacity-30"><Minus className="size-4" /></button>
              <span className={cx('w-8 text-center font-display text-xl tabular-nums', n > 0 ? 'text-gold' : 'text-white/40')} aria-live="polite">{n}</span>
              <button type="button" aria-label={`Mais ${p.nome}`} disabled={n >= disp} onClick={() => mudar(p.id, n + 1)}
                className="grid size-11 place-items-center rounded-xl bg-gold/15 text-cyan-100 ring-1 ring-gold/45 active:scale-95 disabled:opacity-30"><Plus className="size-4" /></button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export const totalDe = (produtos: GrupoProduto[], qtd: Record<string, number>) =>
  Object.entries(qtd).reduce((s, [id, n]) => s + (produtos.find((p) => p.id === id)?.preco_venda ?? 0) * n, 0)
export const itensDe = (qtd: Record<string, number>) => Object.entries(qtd).filter(([, n]) => n > 0).map(([produto_id, n]) => ({ produto_id, qtd: n }))
