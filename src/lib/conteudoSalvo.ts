import type { SiteContent } from './content'

const CHAVE_CONTEUDO = 'elevva-conteudo'

/** Textos e imagem do topo da última visita: a tela inicial aparece na hora, sem esperar o servidor (depois atualiza). */
export function conteudoSalvo(): Partial<SiteContent> | null {
  try { return JSON.parse(localStorage.getItem(CHAVE_CONTEUDO) ?? 'null') } catch { return null }
}
export function salvarConteudo(c: Partial<SiteContent> | null | undefined) {
  try { if (c) localStorage.setItem(CHAVE_CONTEUDO, JSON.stringify(c)) } catch { /* sem espaço ou modo privado: só não guarda */ }
}
