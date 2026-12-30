/**
 * Fotos otimizadas pela Vercel (Image Optimization): o cliente recebe a foto no tamanho que a tela usa, em WebP,
 * e a Vercel guarda a versão pronta no cache dela por 31 dias. O Convex só entrega a foto original quando a Vercel
 * ainda não tem a cópia: menos espera no celular e quase nada de tráfego de saída no Convex.
 * Só vale para fotos guardadas no Convex da loja e no site publicado (no modo demonstração / testes: a foto original).
 * As larguras, a qualidade e o endereço do Convex precisam existir em vercel.json > images (senão a Vercel responde erro
 * e o componente Foto volta para a original).
 */
export const LARGURAS = [128, 256, 384, 640, 828, 1080, 1200] as const
const QUALIDADE = 88

const base = (): string => (import.meta.env.PROD ? String(import.meta.env.VITE_CONVEX_URL ?? '') : '')

export function ehFotoDoStorage(url: string | null | undefined, convexUrl = base()): boolean {
  return !!url && !!convexUrl && url.startsWith(convexUrl.replace(/\/$/, '') + '/api/storage/')
}

/** URL da foto já reduzida para `largura` px (arredonda para cima, para a próxima largura permitida). */
export function fotoOtimizada(url: string, largura: number, convexUrl = base()): string {
  if (!ehFotoDoStorage(url, convexUrl)) return url
  const w = LARGURAS.find((x) => x >= largura) ?? LARGURAS[LARGURAS.length - 1]
  return `/_vercel/image?url=${encodeURIComponent(url)}&w=${w}&q=${QUALIDADE}`
}

/** srcSet com as larguras até `max` (o navegador escolhe pela tela e pela densidade de pixels). */
export function srcSetFoto(url: string, max = 1200, convexUrl = base()): string | undefined {
  if (!ehFotoDoStorage(url, convexUrl)) return undefined
  return LARGURAS.filter((w) => w >= 256 && w <= max).map((w) => `${fotoOtimizada(url, w, convexUrl)} ${w}w`).join(', ')
}

