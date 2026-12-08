import { Timer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cx } from '../../components/ui'

/** Tempo que falta, em h:mm:ss ou m:ss. */
export function faltam(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`
}
/** Hora local (HH:MM) de um instante ISO. */
export const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** Contagem regressiva da dinâmica. Fica âmbar no último minuto; ao zerar, chama `onFim` para recarregar. */
export function Temporizador({ termina, onFim }: { termina: string; onFim?: () => void }) {
  const fim = Date.parse(termina)
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const resta = fim - agora
  const acabou = resta <= 0
  const fimRef = useRef(onFim); fimRef.current = onFim
  useEffect(() => {
    if (!acabou) return
    // recarrega até a dinâmica aparecer encerrada (aí este contador sai da tela); o 1º intervalo dá tempo ao servidor de encerrar
    const t = setInterval(() => fimRef.current?.(), 2000)
    return () => clearInterval(t)
  }, [acabou])
  return (
    <span role="timer" aria-label={acabou ? 'Tempo esgotado' : `Tempo restante ${faltam(resta)}, termina às ${horaDe(termina)}`}
      title={`Termina às ${horaDe(termina)}`}
      className={cx('flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ring-1',
        acabou ? 'bg-rose-500/10 text-rose-200 ring-rose-400/30'
          : resta <= 60_000 ? 'animate-pulse bg-amber-400/10 text-amber-200 ring-amber-400/35' : 'bg-cyan-400/10 text-cyan-100 ring-cyan-400/30')}>
      <Timer className="size-3.5" aria-hidden />
      {acabou ? 'Tempo esgotado' : faltam(resta)}
    </span>
  )
}
