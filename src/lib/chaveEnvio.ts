/**
 * Chave de um envio de pedido. Enquanto for o mesmo pedido, a chave é a mesma: se a internet cair e a pessoa tocar em
 * "Finalizar" de novo, o servidor reconhece e devolve o pedido já criado. Mudou algo no pedido, ele foi concluído ou
 * passaram 30 minutos: a próxima chave é outra. Fica na aba (sessionStorage), então vale também para quem sai do checkout e
 * volta ou recarrega. Guarda só um resumo embaralhado do conteúdo, nunca telefone ou endereço.
 */
type Destino = { endereco: string; enderecoSalvo: boolean; clienteNovo: boolean; observacao: string }
type Guardado = { pedido: string; endereco: string; observacao: string; clienteNovo: boolean; chave: string; em: number }

const NOME = 'elevva-envio'
const VALE_MS = 30 * 60_000
let memoria: Guardado | null = null   // navegador sem sessionStorage (aba privada antiga): vale enquanto a página estiver aberta

function ler(): Guardado | null {
  try { const t = sessionStorage.getItem(NOME); return t ? JSON.parse(t) as Guardado : memoria } catch { return memoria }
}
function resumo(texto: string) {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}

export function chaveEnvio(pedido: unknown, d: Destino): string {
  const novo = { pedido: resumo(JSON.stringify(pedido)), endereco: resumo(d.enderecoSalvo ? 'salvo' : d.endereco), observacao: resumo(d.observacao) }
  const g = ler()
  if (g && g.pedido === novo.pedido && Date.now() - g.em < VALE_MS) {
    const igual = g.endereco === novo.endereco && g.observacao === novo.observacao
    // 1ª compra que chegou ao servidor sem a resposta voltar: o cadastro foi criado, então na volta o checkout já usa o
    // endereço salvo, que é o mesmo digitado antes (e a observação volta vazia)
    const voltou = g.clienteNovo && !d.clienteNovo && d.enderecoSalvo && (!d.observacao || g.observacao === novo.observacao)
    if (igual || voltou) return g.chave
  }
  memoria = { ...novo, clienteNovo: d.clienteNovo, em: Date.now(),
    chave: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('') }
  try { sessionStorage.setItem(NOME, JSON.stringify(memoria)) } catch { /* fica só na memória */ }
  return memoria.chave
}
export function envioConcluido() {
  memoria = null
  try { sessionStorage.removeItem(NOME) } catch { /* nada guardado */ }
}
