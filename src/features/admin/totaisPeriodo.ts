import type { DashboardAcoes, ReportSummary } from '../../lib/types'

/**
 * Totais do período no Dashboard. O relatório do servidor (`ReportSummary`) JÁ inclui as dinâmicas em faturamento, lucro, itens e
 * série diária; `DashboardAcoes` serve só para mostrar a origem. Somar os dois conta as dinâmicas em dobro.
 * null = ainda não carregou (ou falhou): a tela mostra "—", nunca R$ 0,00.
 */
export function totaisPeriodo(sum: ReportSummary | null, acoes: DashboardAcoes | null) {
  const cent = (n: number) => Math.round(n * 100) / 100
  const faturamento = sum?.faturamento ?? null
  // cada pedido pago e cada cliente das dinâmicas conta como uma venda
  const vendas = sum && acoes ? sum.pedidos + acoes.clientes : null
  return {
    faturamento,
    itens: sum?.itens ?? null,
    pedidos: sum && acoes ? { faturamento: Math.max(0, cent(sum.faturamento - acoes.total)), itens: Math.max(0, sum.itens - acoes.itens) } : null,
    ticket: vendas === null || faturamento === null ? null : vendas ? faturamento / vendas : 0,
  }
}
