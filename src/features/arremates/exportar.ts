/**
 * Exportação do Resumo financeiro das ações no grupo: Excel (.xlsx, 4 abas) e PDF (A4).
 * As bibliotecas só são baixadas quando alguém exporta.
 */
import type { AcaoFinanceiro, AcaoFinanceiroLinha } from '../../lib/types'
import { brl, maskPhone } from '../../lib/format'
import { dataBR } from '../../../convex/lib/regras'
import { ENVIO, STATUS_ACAO } from './comum'

export interface Escopo { titulo: string; arquivo: string }

const real = (v: number) => brl(v).replace(/\s/g, ' ')
const pct = (m: number | null) => (m == null ? '—' : `${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`)
const agoraBR = () => new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
const slug = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const nomeArquivo = (e: Escopo) => `acoes-resumo-${hoje()}${e.arquivo ? `-${slug(e.arquivo)}` : ''}`

// ───────────── Excel ─────────────

export async function exportarXlsx(f: AcaoFinanceiro, e: Escopo) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  type C = { value: string | number; type?: StringConstructor | NumberConstructor; format?: string; fontWeight?: 'bold'; backgroundColor?: string; color?: string } | null
  const DIN = '"R$" #,##0.00', PCT = '0.0%', INT = '0'
  const cab = (t: string): C => ({ value: t, fontWeight: 'bold', backgroundColor: '#2A1B35', color: '#F5CD6B' })
  const txt = (t: string | null | undefined, bold = false): C => (t ? { value: t, type: String, ...(bold ? { fontWeight: 'bold' as const } : {}) } : null)
  const num = (n: number, format: string, bold = false): C => ({ value: n, type: Number, format, ...(bold ? { fontWeight: 'bold' as const } : {}) })
  const marg = (m: number | null, bold = false): C => (m == null ? null : num(m / 100, PCT, bold))
  const linhaNums = (l: AcaoFinanceiroLinha, b = false): C[] => [num(l.pedidos, INT, b), num(l.unidades, INT, b), num(l.faturamento, DIN, b),
    num(l.custo, DIN, b), num(l.lucro, DIN, b), marg(l.margem, b), num(l.recebido, DIN, b), num(l.falta_receber, DIN, b)]

  const g = f.geral
  const resumo: C[][] = [
    [{ value: 'Ações no grupo · Resumo financeiro', fontWeight: 'bold' }],
    [txt(e.titulo)],
    [txt(`Gerado em ${agoraBR()}`)],
    [],
    [cab('Indicador'), cab('Valor')],
    [txt('Pedidos'), num(g.pedidos, INT)],
    [txt('Unidades vendidas'), num(g.unidades, INT)],
    [txt('Faturamento'), num(g.faturamento, DIN)],
    [txt('Custo'), num(g.custo, DIN)],
    [txt('Lucro', true), num(g.lucro, DIN, true)],
    [txt('Margem'), marg(g.margem)],
    [txt('Recebido'), num(g.recebido, DIN)],
    [txt('Falta receber'), num(g.falta_receber, DIN)],
    [],
    [txt('Contam os pedidos não cancelados. Custo = custo médio gravado em cada venda. Histórico antigo (por folha) não entra.')],
  ]

  const dinamicas: C[][] = [
    ['Data', 'Dinâmica', 'Status', 'Pedidos', 'Unidades', 'Faturamento', 'Custo', 'Lucro', 'Margem', 'Recebido', 'Falta receber'].map(cab),
    ...f.por_dinamica.map((d) => [txt(dataBR(d.data)), txt(d.nome), txt(d.status === 'aberta' ? 'Aberta' : 'Encerrada'), ...linhaNums(d)]),
    [txt('Total', true), null, null, ...linhaNums(g, true)],
  ]

  const tp = f.por_produto.reduce((s, p) => ({ u: s.u + p.unidades, f: s.f + p.faturamento, c: s.c + p.custo }), { u: 0, f: 0, c: 0 })
  const produtos: C[][] = [
    ['Produto', 'Unidades', 'Faturamento', 'Custo', 'Lucro', 'Margem'].map(cab),
    ...f.por_produto.map((p) => [txt(p.nome), num(p.unidades, INT), num(p.faturamento, DIN), num(p.custo, DIN), num(p.lucro, DIN), marg(p.margem)]),
    [txt('Total', true), num(tp.u, INT, true), num(tp.f, DIN, true), num(tp.c, DIN, true), num(tp.f - tp.c, DIN, true), marg(g.margem, true)],
  ]

  const pedidos: C[][] = [
    ['Data', 'Dinâmica', 'Nº', 'Cliente', 'Telefone', 'Itens', 'Unidades', 'Status', 'Envio', 'Total', 'Custo', 'Lucro'].map(cab),
    ...(f.pedidos ?? []).map((p) => [txt(dataBR(p.data)), txt(p.dinamica), num(p.numero, INT), txt(p.cliente_nome), txt(maskPhone(p.cliente_telefone)), txt(p.itens),
      num(p.unidades, INT), txt(STATUS_ACAO[p.status].rotulo), txt(p.envio ? ENVIO[p.envio] : 'A definir'), num(p.total, DIN), num(p.custo, DIN), num(p.lucro, DIN)]),
  ]

  await writeXlsxFile([
    { data: resumo as never, sheet: 'Resumo', columns: [{ width: 26 }, { width: 18 }] },
    { data: dinamicas as never, sheet: 'Por dinâmica', stickyRowsCount: 1, columns: [12, 28, 11, 9, 10, 15, 15, 15, 9, 15, 15].map((width) => ({ width })) },
    { data: produtos as never, sheet: 'Por produto', stickyRowsCount: 1, columns: [32, 10, 15, 15, 15, 9].map((width) => ({ width })) },
    { data: pedidos as never, sheet: 'Pedidos', stickyRowsCount: 1, columns: [12, 24, 6, 26, 16, 40, 9, 11, 10, 14, 14, 14].map((width) => ({ width })) },
  ]).toFile(`${nomeArquivo(e)}.xlsx`)
}

// ───────────── PDF ─────────────

type RGB = [number, number, number]
const TINTA: RGB = [31, 15, 36], ROXO: RGB = [42, 27, 53], OURO: RGB = [201, 150, 42], CINZA: RGB = [110, 100, 120], VERDE: RGB = [22, 128, 84], VERMELHO: RGB = [190, 40, 60]

export async function exportarPdf(f: AcaoFinanceiro, e: Escopo) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth(), M = 14
  const g = f.geral

  // cabeçalho
  doc.setFillColor(...ROXO); doc.rect(0, 0, W, 30, 'F')
  doc.setFillColor(...OURO); doc.rect(0, 30, W, 0.8, 'F')
  doc.setTextColor(245, 205, 107); doc.setFont('helvetica', 'bold'); doc.setFontSize(9)
  doc.text('ELEVVA PHARMA', M, 11, { charSpace: 1.2 })
  doc.setTextColor(255, 255, 255); doc.setFontSize(17); doc.text('Ações no grupo · Resumo financeiro', M, 20)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(220, 210, 230)
  doc.text(e.titulo, M, 26)
  doc.text(`Gerado em ${agoraBR()}`, W - M, 26, { align: 'right' })

  // indicadores (2 linhas de 4 caixas)
  const caixas: [string, string, RGB?][] = [
    ['Faturamento', real(g.faturamento)], ['Custo', real(g.custo)], ['Lucro', real(g.lucro), g.lucro < 0 ? VERMELHO : VERDE], ['Margem', pct(g.margem)],
    ['Pedidos', String(g.pedidos)], ['Unidades', String(g.unidades)], ['Recebido', real(g.recebido)], ['Falta receber', real(g.falta_receber), g.falta_receber > 0 ? OURO : undefined],
  ]
  const bw = (W - 2 * M - 3 * 4) / 4, bh = 17
  caixas.forEach(([rot, val, cor], i) => {
    const x = M + (i % 4) * (bw + 4), y = 38 + Math.floor(i / 4) * (bh + 4)
    doc.setFillColor(248, 245, 250); doc.setDrawColor(230, 222, 236); doc.roundedRect(x, y, bw, bh, 2, 2, 'FD')
    doc.setFontSize(7); doc.setTextColor(...CINZA); doc.text(rot.toUpperCase(), x + 3.5, y + 6, { charSpace: 0.4 })
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); doc.setTextColor(...(cor ?? TINTA)); doc.text(val, x + 3.5, y + 13)
    doc.setFont('helvetica', 'normal')
  })

  let y = 38 + 2 * (bh + 4) + 4
  const titulo = (t: string) => {
    if (y > 260) { doc.addPage(); y = 18 }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...TINTA); doc.text(t, M, y)
    doc.setFont('helvetica', 'normal'); y += 3
  }
  const tabela = (head: string[], body: string[][], foot: string[] | null, direita: number[], larguras?: Record<number, number>) => {
    autoTable(doc, {
      startY: y, head: [head], body, foot: foot ? [foot] : undefined, margin: { left: M, right: M, top: 16, bottom: 16 },
      theme: 'plain', styles: { font: 'helvetica', fontSize: 8, cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 }, textColor: TINTA, overflow: 'linebreak' },
      headStyles: { fillColor: ROXO, textColor: [245, 205, 107], fontStyle: 'bold', fontSize: 7.5 },
      footStyles: { fillColor: [240, 234, 244], textColor: TINTA, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [250, 248, 252] },
      columnStyles: Object.fromEntries(Object.entries(larguras ?? {}).map(([c, w]) => [c, { cellWidth: w }])),
      didParseCell: (h) => { if (direita.includes(h.column.index)) h.cell.styles.halign = 'right' },
      showHead: 'everyPage',
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9
  }

  if (f.por_dinamica.length > 1) {
    titulo('Por dinâmica')
    tabela(['Data', 'Dinâmica', 'Pedidos', 'Un', 'Faturamento', 'Custo', 'Lucro', 'Margem', 'Falta receber'],
      f.por_dinamica.map((d) => [dataBR(d.data), d.nome + (d.status === 'encerrada' ? '' : ' (aberta)'), String(d.pedidos), String(d.unidades),
        real(d.faturamento), real(d.custo), real(d.lucro), pct(d.margem), real(d.falta_receber)]),
      ['Total', '', String(g.pedidos), String(g.unidades), real(g.faturamento), real(g.custo), real(g.lucro), pct(g.margem), real(g.falta_receber)],
      [2, 3, 4, 5, 6, 7, 8])
  }

  if (f.por_produto.length) {
    const t = f.por_produto.reduce((s, p) => ({ u: s.u + p.unidades, f: s.f + p.faturamento, c: s.c + p.custo }), { u: 0, f: 0, c: 0 })
    titulo('Por produto')
    tabela(['Produto', 'Unidades', 'Faturamento', 'Custo', 'Lucro', 'Margem'],
      f.por_produto.map((p) => [p.nome, String(p.unidades), real(p.faturamento), real(p.custo), real(p.lucro), pct(p.margem)]),
      ['Total', String(t.u), real(t.f), real(t.c), real(t.f - t.c), pct(g.margem)], [1, 2, 3, 4, 5])
  }

  if (f.pedidos?.length) {
    titulo('Pedidos')
    const varias = f.por_dinamica.length > 1
    tabela(['Nº', ...(varias ? ['Dinâmica'] : []), 'Cliente', 'Itens', 'Status', 'Envio', 'Total', 'Lucro'],
      f.pedidos.map((p) => [`#${p.numero}`, ...(varias ? [p.dinamica] : []), p.cliente_nome, p.itens, STATUS_ACAO[p.status].rotulo,
        p.envio ? ENVIO[p.envio] : '—', real(p.total), real(p.lucro)]),
      null, varias ? [6, 7] : [5, 6], varias ? { 0: 10 } : { 0: 10 })
  }

  if (!g.pedidos) { titulo('Nenhum pedido neste período.') }

  // rodapé com paginação
  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    const H = doc.internal.pageSize.getHeight()
    doc.setFontSize(7.5); doc.setTextColor(...CINZA)
    doc.text('Pedidos não cancelados · custo = custo médio gravado em cada venda · histórico antigo (por folha) não entra', M, H - 8)
    doc.text(`${i}/${n}`, W - M, H - 8, { align: 'right' })
  }
  doc.save(`${nomeArquivo(e)}.pdf`)
}
