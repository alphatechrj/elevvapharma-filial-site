import { useState, type ImgHTMLAttributes, type SyntheticEvent } from 'react'
import { fotoOtimizada, srcSetFoto } from '../lib/imagem'

/** A foto que ainda está descendo entra suave, em vez de aparecer aos pedaços; a que já está no aparelho (chega em instantes) aparece direto. */
const pedidaEm = new WeakMap<HTMLImageElement, number>()
const esconderAteChegar = (img: HTMLImageElement | null) => {
  if (!img || img.complete) return
  pedidaEm.set(img, performance.now())
  img.style.opacity = '0'
}
const mostrar = ({ currentTarget: img }: SyntheticEvent<HTMLImageElement>) => {
  if (performance.now() - (pedidaEm.get(img) ?? 0) > 200) img.style.transition = 'opacity .2s'
  img.style.opacity = ''
}

/**
 * <img> de foto do Storage, servida otimizada pela Vercel (tamanho certo, WebP, em cache).
 * Se a otimização falhar por qualquer motivo, cai na foto original: a foto nunca some da tela.
 */
export function Foto({ src, largura, sizes, max, suave, ...rest }: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet'> & {
  src: string
  /** largura (px) em que a foto aparece; usada quando não há `sizes` */
  largura: number
  /** com `sizes`, o navegador escolhe a largura pelo srcSet (até `max`) */
  sizes?: string
  max?: number
  /** entra suave quando a foto demora a chegar */
  suave?: boolean
}) {
  const [original, setOriginal] = useState(false)
  const otimizada = fotoOtimizada(src, largura)
  const usarOriginal = original || otimizada === src
  return (
    <img {...rest} ref={suave ? esconderAteChegar : undefined} onLoad={(e) => { if (suave) mostrar(e); rest.onLoad?.(e) }} src={usarOriginal ? src : otimizada} srcSet={usarOriginal || !sizes ? undefined : srcSetFoto(src, max)} sizes={usarOriginal ? undefined : sizes}
      onError={(e) => { if (suave) mostrar(e); if (!usarOriginal) setOriginal(true); rest.onError?.(e) }} />
  )
}
