/**
 * Frascos recortados (public/recortes), usados no salto 3D dos três primeiros produtos da loja.
 * A chave é o id do arquivo da foto no Convex: se a foto do produto for trocada, o id muda, o recorte antigo deixa de valer
 * e o card volta a mostrar só a foto. Todos os recortes são o mesmo pedaço da foto de 1200×900: x 460–740, y 150–740.
 */
const RECORTES: Record<string, string> = {
  '0345141c-070c-4177-8182-143c0c27bcab': 'tg-15',
  '08260f81-aeca-4f05-97f9-155ee8732e4e': 't36-15',
  '24d34444-59f3-4017-bc51-268d55af5d1e': 'tz-gold-20',
  '56ae61c0-617c-48b1-9906-aad5977182ea': 'gluconex-15',
  '6ba20ed9-78e1-4cce-8bfc-e9e6cfd80219': 'lipoless-15',
  '8c05301c-2db2-4728-843e-c0e1c4312de7': 'lipoland-15',
  '8f23f6f1-2cd5-45c7-b663-7a6b7c51a395': 'tirzedral-15',
  'b14c5003-6e57-4b3c-9cb5-534b19ba4704': 'tirzec-15',
  'f9544cdd-2b93-4ad9-82c4-025baf9db637': 'rt-120',
  'fb10f10b-3886-4bd6-bae5-8ad2abed95dc': 'slimex-15',
}

/** Endereço do frasco recortado da primeira foto do produto, ou `null` quando não há recorte para ela. */
export function recorteDe(p: { images?: { url: string }[] }): string | null {
  const id = p.images?.[0]?.url.split(/[?#]/)[0].split('/').pop() ?? ''
  return Object.hasOwn(RECORTES, id) ? `/recortes/${RECORTES[id]}.webp` : null
}
