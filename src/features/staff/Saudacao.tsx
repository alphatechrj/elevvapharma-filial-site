import { useEffect, useState } from 'react'
import { saudacao } from '../../lib/saudacao'
import { useMe } from './StaffLayout'

/** "Olá, Ana, boa tarde!" — confere a hora a cada minuto, para o painel que fica aberto o dia todo. */
export function Saudacao() {
  const me = useMe()
  const [, girar] = useState(0)
  useEffect(() => { const t = setInterval(() => girar((n) => n + 1), 60_000); return () => clearInterval(t) }, [])
  return <>{saudacao(me.nome)}</>
}
