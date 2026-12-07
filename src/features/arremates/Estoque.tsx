import { AlertTriangle, Boxes } from 'lucide-react'
import { brl } from '../../lib/format'
import { Card, cx } from '../../components/ui'
import type { GrupoProduto } from '../../lib/types'
import { Stat } from './pecas'

/** "x cx + y un" a partir das unidades soltas. */
export const emCaixas = (un: number, porCaixa: number) => {
  if (porCaixa <= 1 || un <= 0) return null
  const cx = Math.floor(un / porCaixa), resto = un % porCaixa
  return cx ? `${cx} cx${resto ? ` + ${resto} un` : ''}` : null
}

/** Disponível por produto; abaixo do mínimo (ou esgotado) aparece primeiro e em destaque. */
export function Estoque({ produtos }: { produtos: GrupoProduto[] }) {
  const ativos = produtos.filter((p) => p.ativo)
  const baixo = (p: GrupoProduto) => p.estoque <= 0 || p.estoque < p.estoque_minimo
  const lista = [...ativos].sort((a, b) => Number(baixo(b)) - Number(baixo(a)) || a.nome.localeCompare(b.nome, 'pt-BR'))
  const alertas = ativos.filter(baixo).length
  const total = ativos.reduce((s, p) => s + Math.max(0, p.estoque), 0)
  const maior = Math.max(1, ...ativos.map((p) => p.estoque))

  if (!ativos.length) return (
    <Card className="py-10 text-center text-sm text-white/50"><Boxes className="mx-auto mb-3 size-9 text-gold/40" />Nenhum produto ativo ainda.</Card>
  )
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-3 gap-2">
        <Stat rotulo="Produtos" valor={ativos.length} />
        <Stat rotulo="Unidades" valor={total} cls="text-gold" />
        <Stat rotulo="Em alerta" valor={alertas} cls={alertas ? 'text-rose-300' : 'text-white/50'} />
      </dl>
      {alertas > 0 && (
        <p className="flex items-center gap-2 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-200 ring-1 ring-rose-400/30">
          <AlertTriangle className="size-4 shrink-0" /> {alertas} {alertas === 1 ? 'produto abaixo' : 'produtos abaixo'} do mínimo ou esgotado
        </p>
      )}
      <Card className="overflow-hidden !p-0">
        <ul className="divide-y divide-white/[0.06]">
          {lista.map((p) => {
            const caixas = emCaixas(p.estoque, p.unidades_por_caixa)
            const cor = p.estoque <= 0 ? 'text-rose-300' : baixo(p) ? 'text-amber-200' : 'text-white'
            return (
              <li key={p.id} className={cx('flex items-center gap-3 px-4 py-3', baixo(p) && 'bg-rose-500/[0.04]')}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.nome}</span>
                  <span className="text-xs text-white/45">{brl(p.preco_venda)} · mínimo {p.estoque_minimo}{caixas ? ` · ${caixas}` : ''}</span>
                  <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
                    <span className={cx('block h-full rounded-full', p.estoque <= 0 ? 'bg-rose-400' : baixo(p) ? 'bg-amber-300' : 'bg-gold/70')}
                      style={{ width: `${Math.max(0, Math.min(100, (p.estoque / maior) * 100))}%` }} />
                  </span>
                </span>
                <span className="w-16 shrink-0 text-right">
                  <span className={cx('block font-display text-2xl leading-none tabular-nums', cor)}>{p.estoque}</span>
                  <span className={cx('text-[10.5px] uppercase tracking-wider', p.estoque <= 0 ? 'text-rose-300/80' : 'text-white/40')}>{p.estoque <= 0 ? 'esgotado' : 'un'}</span>
                </span>
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
