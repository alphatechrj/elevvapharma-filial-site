import type { CSSProperties } from 'react'
import type { Product } from '../lib/types'
import { useEncaixe } from '../lib/proporcao'
import { ProductVisual } from './ProductVisual'

/**
 * Foto do produto inteira, sem corte. Preenche o pai (que precisa ser `relative overflow-hidden`).
 * Só quando a foto não tem a proporção do espaço, a sobra é preenchida com a própria foto desfocada, e a beirada se dissolve nela.
 * `topo`: a foto fica encostada em cima e só a beirada de baixo se dissolve (a sobra fica toda entre a foto e o nome).
 * `prioridade`: a primeira foto da tela, que o navegador deve baixar antes das outras.
 */
export function FotoInteira({ p, icon, index, prioridade, grande, topo }: { p: Product; icon?: string; index?: number; prioridade?: boolean; grande?: boolean; topo?: boolean }) {
  const { ref, r, medir } = useEncaixe<HTMLDivElement>()
  const tamanho = grande ? { sizes: '(max-width: 768px) 100vw, 448px' } : {}
  if (!p.images?.length) return <div className="absolute inset-0"><ProductVisual product={p} icon={icon} /></div>
  const a = 50 - Math.min(r, 1 / r) * 50   // quanto sobra de cada lado, em %
  // máscara que dissolve as beiradas onde a foto não chega
  const sobra = r === 1 ? null
    : topo && r > 1 ? `linear-gradient(to bottom, #000 ${76 / r}%, rgba(0,0,0,.8) ${85 / r}%, rgba(0,0,0,.35) ${94 / r}%, transparent ${100 / r}%)`
    : `linear-gradient(to ${r < 1 ? 'right' : 'bottom'}, transparent ${a}%, rgba(0,0,0,.5) ${a + 4}%, #000 ${a + 10}%, #000 ${90 - a}%, rgba(0,0,0,.5) ${96 - a}%, transparent ${100 - a}%)`
  return (
    <>
      {sobra && <div aria-hidden="true" className="absolute inset-0 scale-110 opacity-80 blur-xl"><ProductVisual product={p} icon={icon} index={index} /></div>}
      {/* embaixo da foto, o brilho escurece até a cor do card, sem linha entre os dois */}
      {topo && r > 1 && <div aria-hidden="true" className="absolute inset-0" style={{ background: `linear-gradient(to bottom, rgba(20,11,29,.35) ${80 / r}%, rgba(20,11,29,.72) ${100 / r}%, #140b1d 97%)` }} />}
      <div ref={ref} className="absolute inset-0" onLoadCapture={medir} style={sobra ? { maskImage: sobra, WebkitMaskImage: sobra } : undefined}>
        <ProductVisual product={p} icon={icon} index={index} prioridade={prioridade} {...tamanho} className={topo ? '!object-contain object-top' : '!object-contain'} />
      </div>
    </>
  )
}

/**
 * Foto do 1º lugar, inteira e sem emenda: encostada no canto do card, com a beirada direita e a de baixo se dissolvendo no fundo.
 * O ponto onde ela se dissolve segue a proporção real da foto (quadrada, em pé ou deitada), por isso é medido quando ela carrega.
 * `brilho`: a mesma foto desfocada, um pouco maior, para as cores escorrerem para o card em vez de acabarem de uma vez.
 */
export function FotoFundida({ p, icon, brilho }: { p: Product; icon?: string; brilho?: boolean }) {
  const { ref, r, medir } = useEncaixe<HTMLSpanElement>()
  return (
    <span ref={ref} className={brilho ? 'foto-brilho absolute inset-0 block' : 'foto-fundida absolute inset-0 block'} onLoadCapture={medir}
      style={{ '--fx': `${Math.min(100, r * 100)}%`, '--fy': `${Math.min(100, 100 / r)}%` } as CSSProperties}>
      <ProductVisual product={p} icon={icon} prioridade={!brilho} className="!object-contain object-left-top" />
    </span>
  )
}
