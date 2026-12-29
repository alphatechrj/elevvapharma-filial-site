import { useState, type SyntheticEvent } from 'react'
import type { Product } from '../lib/types'
import { ProductVisual } from './ProductVisual'

/**
 * Foto do produto inteira, sem corte. Preenche o pai (que precisa ser `relative overflow-hidden`).
 * Só quando a foto não tem a proporção do espaço, a sobra é preenchida com a própria foto desfocada.
 * `prioridade`: a primeira foto da tela, que o navegador deve baixar antes das outras.
 * `semSobra`: não desenha o preenchimento (quando o próprio card já tem a foto desfocada ao fundo).
 */
export function FotoInteira({ p, icon, index, prioridade, grande, semSobra }: { p: Product; icon?: string; index?: number; prioridade?: boolean; grande?: boolean; semSobra?: boolean }) {
  const [sobra, setSobra] = useState(false)
  const tamanho = grande ? { sizes: '(max-width: 768px) 100vw, 448px' } : {}
  if (!p.images?.length) return <div className="absolute inset-0"><ProductVisual product={p} icon={icon} /></div>
  const medir = (e: SyntheticEvent<HTMLDivElement>) => {
    const i = e.target as HTMLImageElement
    if (i.naturalWidth && i.clientHeight) setSobra(Math.abs(i.naturalWidth / i.naturalHeight - i.clientWidth / i.clientHeight) > 0.03)
  }
  return (
    <>
      {sobra && !semSobra && <div aria-hidden="true" className="absolute inset-0 scale-125 opacity-60 blur-xl"><ProductVisual product={p} icon={icon} index={index} /></div>}
      <div className="absolute inset-0" onLoadCapture={medir}>
        <ProductVisual product={p} icon={icon} index={index} prioridade={prioridade} {...tamanho} className="!object-contain" />
      </div>
    </>
  )
}
