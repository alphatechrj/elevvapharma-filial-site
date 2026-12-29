const METAL = ['ouro', 'prata', 'bronze']

/** Medalha 3D (imagem pronta) dos três primeiros produtos na ordem da loja: 1 ouro, 2 prata, 3 bronze. */
export function Medalha({ posicao, className }: { posicao: number; className?: string }) {
  const metal = METAL[posicao - 1]
  if (!metal) return null
  return <img src={`/medalha-${posicao}.webp`} width={276} height={330} alt={`${posicao}º lugar, medalha de ${metal}`} className={className} />
}
