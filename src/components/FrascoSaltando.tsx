import { useEffect, useRef, useState } from 'react'
import { cx } from './ui'

/**
 * Frasco recortado que salta para fora do card uma vez, quando a foto aparece na tela, e fica parado ali.
 * Começa do tamanho exato do frasco da foto, por cima dele (por isso não há troca visível). Fica dentro do espaço 4:3 da foto.
 * É enfeite: não recebe toque nem é lido pelo leitor de tela. Com "reduzir movimento", já aparece no lugar final, sem animação.
 */
export function FrascoSaltando({ src, ordem, className }: { src: string; ordem: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [carregou, setCarregou] = useState(false)
  const [visivel, setVisivel] = useState(false)
  useEffect(() => {
    if (!ref.current || visivel) return
    if (typeof IntersectionObserver === 'undefined') { setVisivel(true); return }
    const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setVisivel(true) }, { threshold: 0.6 })
    o.observe(ref.current)
    return () => o.disconnect()
  }, [visivel])
  return (
    <span ref={ref} aria-hidden="true" data-frasco className={cx('frasco pointer-events-none absolute inset-0 z-[3] block', ordem === 1 && 'frasco-1', carregou && visivel && 'saltou', className)}
      style={{ '--espera': `${0.35 + (ordem - 1) * 0.4}s` } as React.CSSProperties}>
      <span className="frasco-chao" />
      <img src={src} alt="" width={280} height={590} draggable={false} onLoad={() => setCarregou(true)} onError={() => setCarregou(false)} style={carregou ? undefined : { visibility: 'hidden' }} />
    </span>
  )
}
