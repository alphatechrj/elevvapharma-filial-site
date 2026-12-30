// Chave do envio: muda quando é outro pedido, fica igual quando é o mesmo pedido reenviado.
const guarda = new Map<string, string>()
;(globalThis as any).sessionStorage = { getItem: (k: string) => guarda.get(k) ?? null, setItem: (k: string, v: string) => { guarda.set(k, v) }, removeItem: (k: string) => { guarda.delete(k) } }
import { chaveEnvio, envioConcluido } from '../../src/lib/chaveEnvio'
let f = 0; const ok = (n: string, c: boolean) => { if (!c) f++; console.log(c ? 'OK ' : 'FALHA', n) }
const pedido = { telefone: '21999990001', itens: [{ product_id: 'a', qtd: 1 }], forma: 'pix', parcelas: 1 }
const novo = { endereco: 'Rua A, 10', enderecoSalvo: false, clienteNovo: true, observacao: '' }
const volta = { endereco: '', enderecoSalvo: true, clienteNovo: false, observacao: '' }
const um = chaveEnvio(pedido, novo)
ok('formato aceito pelo servidor', /^[\w-]{20,64}$/.test(um))
ok('mesmo envio: mesma chave', chaveEnvio(pedido, novo) === um)
ok('saiu do checkout e voltou: o cadastro agora existe e a chave é a mesma', chaveEnvio(pedido, volta) === um)
ok('guarda sem telefone nem endereço legíveis', !/21999990001|Rua A/.test([...guarda.values()].join()))
ok('endereço diferente digitado: outro pedido', chaveEnvio(pedido, { ...novo, endereco: 'Rua B, 20' }) !== um)
const x = chaveEnvio(pedido, { ...novo, clienteNovo: false })
ok('cliente que já tinha cadastro: usar o endereço salvo é outro destino', chaveEnvio(pedido, volta) !== x)
const y = chaveEnvio(pedido, novo)
ok('outro produto: outra chave', chaveEnvio({ ...pedido, itens: [{ product_id: 'b', qtd: 1 }] }, novo) !== y)
const z = chaveEnvio(pedido, novo)
ok('observação nova: outra chave', chaveEnvio(pedido, { ...novo, observacao: 'portão azul' }) !== z)
const w = chaveEnvio(pedido, novo); envioConcluido()
ok('pedido concluído: comprar igual de novo é outro pedido', chaveEnvio(pedido, novo) !== w)
const v = chaveEnvio(pedido, novo); const agora = Date.now; Date.now = () => agora() + 31 * 60_000
ok('depois de 30 minutos: outra chave', chaveEnvio(pedido, novo) !== v); Date.now = agora
console.log(f ? 'FALHAS ' + f : 'TUDO OK'); process.exit(f ? 1 : 0)
