import { useState, type CSSProperties, type SyntheticEvent } from 'react'
import type { Product } from '../lib/types'
import { ProductVisual } from './ProductVisual'

/**
 * Foto do produto inteira, sem corte. Preenche o pai (que precisa ser `relative overflow-hidden`).
 * Só quando a foto não tem a proporção do espaço, a sobra é preenchida com a própria foto desfocada, e a beirada se dissolve nela.
 * `prioridade`: a primeira foto da tela, que o navegador deve baixar antes das outras.
 */
export function FotoInteira({ p, icon, index, prioridade, grande }: { p: Product; icon?: string; index?: number; prioridade?: boolean; grande?: boolean }) {
  const [sobra, setSobra] = useState<string | null>(null)   // máscara que dissolve as beiradas onde a foto não chega
  const tamanho = grande ? { sizes: '(max-width: 768px) 100vw, 448px' } : {}
  if (!p.images?.length) return <div className="absolute inset-0"><ProductVisual product={p} icon={icon} /></div>
  const medir = (e: SyntheticEvent<HTMLDivElement>) => {
    const i = e.target as HTMLImageElement
    if (!i.naturalWidth || !i.clientHeight) return
    const r = (i.naturalWidth / i.naturalHeight) / (i.clientWidth / i.clientHeight)
    if (Math.abs(r - 1) <= 0.03) return setSobra(null)
    const a = 50 - Math.min(r, 1 / r) * 50   // quanto sobra de cada lado, em %
    setSobra(`linear-gradient(to ${r < 1 ? 'right' : 'bottom'}, transparent ${a}%, rgba(0,0,0,.5) ${a + 4}%, #000 ${a + 10}%, #000 ${90 - a}%, rgba(0,0,0,.5) ${96 - a}%, transparent ${100 - a}%)`)
  }
  return (
    <>
      {sobra && <div aria-hidden="true" className="absolute inset-0 scale-110 opacity-80 blur-xl"><ProductVisual product={p} icon={icon} index={index} /></div>}
      <div className="absolute inset-0" onLoadCapture={medir} style={sobra ? { maskImage: sobra, WebkitMaskImage: sobra } : undefined}>
        <ProductVisual product={p} icon={icon} index={index} prioridade={prioridade} {...tamanho} className="!object-contain" />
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
  const [ocupa, setOcupa] = useState({ x: 100, y: 100 })
  const medir = (e: SyntheticEvent<HTMLElement>) => {
    const i = e.target as HTMLImageElement
    if (!i.naturalWidth || !i.clientHeight) return
    const r = (i.naturalWidth / i.naturalHeight) / (i.clientWidth / i.clientHeight)
    setOcupa({ x: Math.min(100, r * 100), y: Math.min(100, 100 / r) })
  }
  return (
    <span className={brilho ? 'foto-brilho absolute inset-0 block' : 'foto-fundida absolute inset-0 block'} onLoadCapture={medir}
      style={{ '--fx': `${ocupa.x}%`, '--fy': `${ocupa.y}%` } as CSSProperties}>
      <ProductVisual product={p} icon={icon} prioridade={!brilho} className="!object-contain object-left-top" />
    </span>
  )
}
