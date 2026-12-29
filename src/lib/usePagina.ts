import { useEffect } from 'react'

/** Nome da loja e título padrão da aba: o mesmo de index.html e do prerender (o teste tests/unit/titulos.test.ts confere). */
export const NOME_LOJA = 'Elevva Pharma Rio'
export const TITULO_LOJA = `${NOME_LOJA} | Envio para todo o Brasil`

/** "Nome do produto | Elevva Pharma Rio", cortado como no prerender (52 caracteres) para a aba bater com o HTML estático. */
export const tituloDe = (nome: string, max = 52) => {
  const t = nome.replace(/\s+/g, ' ').trim()
  return `${t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t} | ${NOME_LOJA}`
}

/** Só o título da aba, para páginas da loja que continuam indexáveis. `null` = ainda carregando (não mexe). Ao sair, volta ao padrão. */
export function useTitulo(titulo: string | null) {
  useEffect(() => {
    if (!titulo) return
    document.title = titulo
    return () => { document.title = TITULO_LOJA }
  }, [titulo])
}

/** Troca a etiqueta "robots" do index.html (uma só na página) e devolve como desfazer. */
function naoIndexar(conteudo: string) {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
  if (!meta) { meta = document.createElement('meta'); meta.name = 'robots'; document.head.appendChild(meta) }
  const m = meta, antes = m.content
  m.content = conteudo
  return () => { if (antes) m.content = antes; else m.remove() }
}

/** Endereço de produto que não existe: pede aos buscadores para não guardar a página. */
export function useNaoIndexar(ativo: boolean) {
  useEffect(() => (ativo ? naoIndexar('noindex') : undefined), [ativo])
}

/** Título da aba próprio da página + "noindex" (a lista misteriosa não deve aparecer em buscadores). Restaura ao sair. */
export function usePagina(titulo: string) {
  useEffect(() => {
    const antes = document.title
    document.title = titulo
    const voltar = naoIndexar('noindex, nofollow')
    return () => { document.title = antes; voltar() }
  }, [titulo])
}
