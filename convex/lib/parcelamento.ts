/**
 * Simulador de parcelas (informativo: o site não cobra nada). Regras puras, em CENTAVOS inteiros, usadas pelo servidor
 * (query `parcelamento.simularParcelas`), pela prévia do painel, pela linha "ou em até Nx" do produto e pelo modo
 * demonstração. Assim a conta que o cliente vê é sempre a mesma da prévia do painel.
 *
 * - Cada banco tem uma taxa (%) por número de parcelas (1x a 12x). Para cada Nx vale a MAIOR taxa entre os bancos
 *   ATIVOS: qualquer banco usado cobre o valor que o cliente viu. Taxa vazia ou 0% = "não preenchida".
 * - Repasse: total_cartao = total / (1 − taxa); parcela = total_cartao / N arredondada para CIMA no centavo;
 *   total exibido = parcela × N (a soma sempre bate).
 * - Sem juros até Nx: até N parcelas o cliente vê o total sem acréscimo (a loja absorve a taxa).
 * - Parcela mínima: opções de 2x para cima com parcela abaixo dela não aparecem (o 1x aparece sempre).
 * - Pix à vista: o total sem taxa, sempre a opção mais barata.
 */

export const LIMITE_PARCELAS = 12
export const TAXA_MAXIMA = 30

export interface BancoTaxas {
  banco: string
  ativo: boolean
  /** taxa em % para 1x..12x (posição 0 = 1x); null = não preenchida */
  taxas: (number | null)[]
}
export interface RegrasParcelamento {
  semJurosAte: number
  parcelaMinimaCentavos: number
  maxParcelas: number
}
export interface TaxaUsada { parcelas: number; taxa: number | null; banco: string | null }
export interface OpcaoParcela {
  parcelas: number
  valorParcelaCentavos: number
  totalCentavos: number
  semJuros: boolean
  /** taxa (%) usada nesta opção (a maior entre os bancos ativos) */
  taxa: number
}
export interface Simulacao {
  /** Pix à vista (total sem taxa); 0 quando o total é zero */
  pixCentavos: number
  /** opções do cartão; vazia = esconder o cartão */
  opcoes: OpcaoParcela[]
}

export const REGRAS_PADRAO: RegrasParcelamento = { semJurosAte: 0, parcelaMinimaCentavos: 2000, maxParcelas: 12 }
export const BANCOS_PADRAO: BancoTaxas[] = [
  { banco: 'Infinity', ativo: true, taxas: Array(LIMITE_PARCELAS).fill(null) },
  { banco: 'Mercado Pago', ativo: false, taxas: Array(LIMITE_PARCELAS).fill(null) },
]

/**
 * Taxas iniciais da filial: as mesmas da matriz (30/12/2026). Valem enquanto o ADM não salvar as próprias em
 * Configurações › Taxas de parcelamento; depois disso, vale só o que está no painel.
 */
export const BANCOS_INICIAIS: BancoTaxas[] = BANCOS_PADRAO.map((b) => b.banco === 'Infinity'
  ? { ...b, taxas: [5.99, 11.39, 12.49, 13.09, 13.79, 14.49, 15.49, 16.09, 16.69, 17.39, 18.39, 18.79] } : b)

/** Reais → centavos inteiros (R$ 19,99 → 1999). */
export const paraCentavos = (reais: number) => Math.round((Number(reais) || 0) * 100)

/** Divisão inteira arredondada para cima, exata para inteiros (sem erro de ponto flutuante). */
function divCima(a: number, b: number) {
  let q = Math.floor(a / b)
  if (q * b < a) q++
  while ((q - 1) * b >= a) q--
  return q
}

/** Taxa preenchida de verdade (número maior que zero). */
const preenchida = (t: number | null | undefined): t is number => typeof t === 'number' && Number.isFinite(t) && t > 0

/** Para cada Nx (1..12): a maior taxa entre os bancos ativos e de qual banco ela vem. */
export function taxasUsadas(bancos: BancoTaxas[]): TaxaUsada[] {
  return Array.from({ length: LIMITE_PARCELAS }, (_, i) => {
    let melhor: TaxaUsada = { parcelas: i + 1, taxa: null, banco: null }
    for (const b of bancos) {
      if (!b.ativo) continue
      const t = b.taxas[i]
      if (preenchida(t) && (melhor.taxa == null || t > melhor.taxa)) melhor = { parcelas: i + 1, taxa: t, banco: b.banco }
    }
    return melhor
  })
}

/** Máximo de parcelas efetivo: inteiro entre 1 e 12. */
const maxEfetivo = (n: number) => Math.min(LIMITE_PARCELAS, Math.max(1, Math.floor(Number(n) || 1)))

/**
 * Simulação a partir das taxas já resolvidas (posição 0 = 1x). `taxas` vem de `taxasUsadas(...).map(t => t.taxa)`.
 */
export function simular(totalCentavos: number, taxas: (number | null)[], regras: RegrasParcelamento): Simulacao {
  const total = Math.round(Number(totalCentavos) || 0)
  if (total <= 0) return { pixCentavos: 0, opcoes: [] }
  const max = maxEfetivo(regras.maxParcelas)
  const minimo = Math.max(0, Math.round(regras.parcelaMinimaCentavos || 0))
  const opcoes: OpcaoParcela[] = []
  for (let n = 1; n <= max; n++) {
    const taxa = taxas[n - 1]
    if (!preenchida(taxa)) continue
    const semJuros = n <= Math.floor(regras.semJurosAte || 0)
    // taxa em centésimos de ponto percentual (4,99% → 499): a conta inteira é total·10000 / ((10000 − t)·n)
    const t = Math.round(taxa * 100)
    const parcela = semJuros ? divCima(total, n) : divCima(total * 10000, (10000 - t) * n)
    if (n > 1 && parcela < minimo) continue
    opcoes.push({ parcelas: n, valorParcelaCentavos: parcela, totalCentavos: parcela * n, semJuros, taxa })
  }
  return { pixCentavos: total, opcoes }
}

/** Atalho: simula direto a partir dos bancos (painel e testes). */
export const simularComBancos = (totalCentavos: number, bancos: BancoTaxas[], regras: RegrasParcelamento) =>
  simular(totalCentavos, taxasUsadas(bancos).map((t) => t.taxa), regras)

/** Maior parcelamento disponível (para "ou em até Nx de R$ X"). null se não houver 2x ou mais. */
export function maiorParcelamento(s: Simulacao): OpcaoParcela | null {
  const o = s.opcoes[s.opcoes.length - 1]
  return o && o.parcelas >= 2 ? o : null
}

/** Motivo de recusa (ou null) para o que o painel quer salvar. */
export function recusaParcelamento(bancos: BancoTaxas[], regras: RegrasParcelamento): string | null {
  if (bancos.length === 0) return 'Cadastre pelo menos um banco'
  if (bancos.length > 10) return 'No máximo 10 bancos'
  const nomes = new Set<string>()
  for (const b of bancos) {
    const nome = b.banco.trim()
    if (!nome || nome.length > 40) return 'Nome do banco: de 1 a 40 letras'
    if (nomes.has(nome.toLowerCase())) return `Banco repetido: ${nome}`
    nomes.add(nome.toLowerCase())
    if (b.taxas.length > LIMITE_PARCELAS) return `No máximo ${LIMITE_PARCELAS} parcelas`
    for (let i = 0; i < b.taxas.length; i++) {
      const t = b.taxas[i]
      if (t == null) continue
      if (!Number.isFinite(t) || t < 0 || t > TAXA_MAXIMA) return `${nome} ${i + 1}x: a taxa deve ficar entre 0% e ${TAXA_MAXIMA}%`
    }
  }
  const { semJurosAte, parcelaMinimaCentavos, maxParcelas } = regras
  if (!Number.isInteger(maxParcelas) || maxParcelas < 1 || maxParcelas > LIMITE_PARCELAS) return `Máximo de parcelas: número inteiro de 1 a ${LIMITE_PARCELAS}`
  if (!Number.isInteger(semJurosAte) || semJurosAte < 0 || semJurosAte > LIMITE_PARCELAS) return `Sem juros até: número inteiro de 0 a ${LIMITE_PARCELAS}`
  if (!Number.isInteger(parcelaMinimaCentavos) || parcelaMinimaCentavos <= 0) return 'Parcela mínima: valor maior que zero'
  return null
}

/** Texto da forma escolhida, para a mensagem do WhatsApp. */
export function textoForma(o: OpcaoParcela, brl: (reais: number) => string) {
  return `${o.parcelas}x de ${brl(o.valorParcelaCentavos / 100)} no cartão (total ${brl(o.totalCentavos / 100)}${o.semJuros ? ', sem juros' : ''})`
}
