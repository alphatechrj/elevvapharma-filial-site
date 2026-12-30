import { useCallback, useRef, useState } from 'react'

const DEMORA_MS = 15_000

/**
 * Leituras de uma tela com várias consultas independentes: guarda qual parte falhou (com a mensagem) em vez de esconder o erro.
 * Sem conexão a consulta não falha, só não responde: depois de 15 s ela também aparece como falha, e some se a resposta chegar.
 * Resposta antiga (período trocado, atualização mais nova em curso) é ignorada.
 */
export function useLeituras<P extends string>() {
  const [falhas, setFalhas] = useState<Partial<Record<P, string>>>({})
  const ultima = useRef<Partial<Record<P, number>>>({})
  const ler = useCallback(<T,>(parte: P, consulta: Promise<T>, guardar: (v: T) => void) => {
    const vez = (ultima.current[parte] ?? 0) + 1
    ultima.current[parte] = vez
    const vale = () => ultima.current[parte] === vez
    const falhou = (msg: string) => { if (vale()) setFalhas((f) => ({ ...f, [parte]: msg })) }
    const t = setTimeout(() => falhou('Sem resposta do servidor. Confira a internet.'), DEMORA_MS)
    consulta.then((v) => {
      if (!vale()) return
      guardar(v)
      setFalhas((f) => { if (!(parte in f)) return f; const r = { ...f }; delete r[parte]; return r })
    }, (e) => falhou((e as Error)?.message || 'Não foi possível carregar.')).finally(() => clearTimeout(t))
  }, [])
  return { falhas, ler }
}
