import { useId } from 'react'

const METAL = [
  { nome: 'ouro', claro: '#fff3b8', meio: '#f2c230', escuro: '#a8730d', texto: '#4a2f00' },
  { nome: 'prata', claro: '#ffffff', meio: '#c3cad4', escuro: '#77808d', texto: '#2b313a' },
  { nome: 'bronze', claro: '#ffd9b3', meio: '#cd7f32', escuro: '#7d4313', texto: '#3a1a02' },
] as const

/** Medalha dos três primeiros produtos na ordem definida pela loja (Produtos → Ordenar): ouro, prata e bronze. */
export function Medalha({ posicao }: { posicao: number }) {
  const id = useId()
  const m = METAL[posicao - 1]
  if (!m) return null
  const rotulo = `${posicao}º lugar, medalha de ${m.nome}`
  return (
    <svg role="img" aria-label={rotulo} viewBox="0 0 44 58" className="absolute left-2.5 top-0 h-[60px] w-[46px] drop-shadow-[0_3px_8px_rgba(0,0,0,.7)]">
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={m.claro} /><stop offset=".5" stopColor={m.meio} /><stop offset="1" stopColor={m.escuro} /></linearGradient></defs>
      <path d="M9 0h11l6 22-9 3z" fill="#7e22ce" /><path d="M35 0H24l-6 22 9 3z" fill="#a855f7" />
      <circle cx="22" cy="37" r="18" fill={`url(#${id})`} stroke={m.escuro} strokeWidth="1.2" />
      <circle cx="22" cy="37" r="13.7" fill="none" stroke={m.escuro} strokeOpacity=".55" />
      <text x="22" y="42" textAnchor="middle" fontSize="14.5" fontWeight="800" fill={m.texto} fontFamily="Montserrat, sans-serif">{posicao}º</text>
    </svg>
  )
}
