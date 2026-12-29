import { useEffect, useRef } from 'react'
import { useCart, useCatalog } from '../../lib/store'
import { hasDims } from '../../lib/types'
import { Sheet } from '../../components/ui'
import { CalcularFrete } from './CalcularFrete'

/**
 * Cotação de frete aberta pelo botão do topo, sem checkout e sem montar pedido. Com itens no carrinho cota o carrinho;
 * vazio, cota 1 unidade do produto mais pesado do catálogo (estimativa conservadora). A regra está em CalcularFrete.
 */
export function FreteRapido({ aberto, onClose }: { aberto: boolean; onClose: () => void }) {
  return (
    <Sheet open={aberto} onClose={onClose} title="Quanto fica o frete?">
      <Cotacao />
    </Sheet>
  )
}

function Cotacao() {
  const lines = useCart((s) => s.lines)
  const products = useCatalog((s) => s.products)
  const campo = useRef<HTMLInputElement>(null)
  // ao abrir, o cursor já vai para o CEP (no celular abre o teclado numérico)
  useEffect(() => { campo.current?.focus({ preventScroll: true }) }, [])
  const ref = [...products].filter((p) => p.ativo && hasDims(p)).sort((a, b) => Number(b.peso_g) - Number(a.peso_g))[0] ?? products.find((p) => p.ativo)
  const itens = lines.length ? lines.map((l) => ({ product_id: l.product_id, qtd: l.qtd })) : ref ? [{ product_id: ref.id, qtd: 1 }] : []
  return (
    <section aria-label="Calcular frete">
      <p className="mb-4 text-sm text-white/65">Só o CEP. Você não precisa fazer o pedido.</p>
      <CalcularFrete ref={campo} prefixo="frete-" itens={itens} linha />
    </section>
  )
}
