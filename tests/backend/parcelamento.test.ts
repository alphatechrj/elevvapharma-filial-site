import { describe, expect, it } from 'vitest'
import { api } from '../../convex/_generated/api'
import {
  maiorParcelamento, recusaParcelamento, REGRAS_PADRAO, simular, simularComBancos, taxasUsadas, type BancoTaxas,
} from '../../convex/lib/parcelamento'
import { equipe, novoBanco, semear } from './base'

/** taxas de 1x..12x; as não informadas ficam vazias */
const banco = (nome: string, taxas: Record<number, number>, ativo = true): BancoTaxas =>
  ({ banco: nome, ativo, taxas: Array.from({ length: 12 }, (_, i) => taxas[i + 1] ?? null) })
const todas = (t: number) => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, t]))
const regras = (o: Partial<typeof REGRAS_PADRAO> = {}) => ({ ...REGRAS_PADRAO, parcelaMinimaCentavos: 1, ...o })

describe('cálculo do simulador de parcelas', () => {
  it('usa a MAIOR taxa entre os bancos ativos em cada parcela', () => {
    const u = taxasUsadas([banco('Infinity', { 1: 3, 2: 4 }), banco('Mercado Pago', { 1: 5, 2: 2 })])
    expect(u[0]).toEqual({ parcelas: 1, taxa: 5, banco: 'Mercado Pago' })
    expect(u[1]).toEqual({ parcelas: 2, taxa: 4, banco: 'Infinity' })
    // 2x a 4%: 10000 / 0,96 / 2 = 5208,33 → 5209 centavos
    const s = simularComBancos(10000, [banco('Infinity', { 2: 4 }), banco('Mercado Pago', { 2: 2 })], regras())
    expect(s.opcoes).toEqual([{ parcelas: 2, valorParcelaCentavos: 5209, totalCentavos: 10418, semJuros: false, taxa: 4 }])
  })

  it('ignora banco inativo', () => {
    const bancos = [banco('Infinity', { 1: 5 }), banco('Mercado Pago', { 1: 20 }, false)]
    expect(taxasUsadas(bancos)[0]).toEqual({ parcelas: 1, taxa: 5, banco: 'Infinity' })
    // 10000 / 0,95 = 10526,3 → 10527
    expect(simularComBancos(10000, bancos, regras()).opcoes[0].totalCentavos).toBe(10527)
  })

  it('arredonda a parcela para CIMA no centavo e o total é parcela × N', () => {
    // 3x a 10%: 10000 / 0,9 / 3 = 3703,7 → 3704; total 11112
    const s = simularComBancos(10000, [banco('A', { 3: 10 })], regras())
    expect(s.opcoes[0]).toMatchObject({ parcelas: 3, valorParcelaCentavos: 3704, totalCentavos: 11112 })
    // taxa com centavos (4,99%): 10000 / 0,9501 = 10525,2 → 10526
    expect(simularComBancos(10000, [banco('A', { 1: 4.99 })], regras()).opcoes[0].valorParcelaCentavos).toBe(10526)
    // soma sempre bate e nunca fica abaixo do total com a taxa
    for (const total of [1, 99, 12345, 99999, 1234567]) {
      for (const o of simularComBancos(total, [banco('A', todas(7.37))], regras()).opcoes) {
        expect(o.totalCentavos).toBe(o.valorParcelaCentavos * o.parcelas)
        expect(Number.isInteger(o.valorParcelaCentavos)).toBe(true)
        expect(o.totalCentavos * (1 - 0.0737)).toBeGreaterThanOrEqual(total - 1e-6)
        expect((o.valorParcelaCentavos - 1) * o.parcelas * (1 - 0.0737)).toBeLessThan(total)
      }
    }
  })

  it('sem juros até Nx: até N o cliente vê o total sem acréscimo', () => {
    const s = simularComBancos(10000, [banco('A', todas(10))], regras({ semJurosAte: 3 }))
    expect(s.opcoes[0]).toMatchObject({ parcelas: 1, totalCentavos: 10000, semJuros: true })
    expect(s.opcoes[2]).toMatchObject({ parcelas: 3, valorParcelaCentavos: 3334, totalCentavos: 10002, semJuros: true })
    expect(s.opcoes[3]).toMatchObject({ parcelas: 4, semJuros: false })
    expect(s.opcoes[3].totalCentavos).toBeGreaterThan(10000)
  })

  it('parcela mínima esconde as opções menores (o 1x sempre aparece)', () => {
    const s = simularComBancos(5000, [banco('A', todas(5))], regras({ parcelaMinimaCentavos: 2000 }))
    // 2x = 2632 (passa); 3x = 1755 (abaixo de R$ 20)
    expect(s.opcoes.map((o) => o.parcelas)).toEqual([1, 2])
    expect(maiorParcelamento(s)).toMatchObject({ parcelas: 2, valorParcelaCentavos: 2632 })
    const pequeno = simularComBancos(1500, [banco('A', todas(5))], regras({ parcelaMinimaCentavos: 2000 }))
    expect(pequeno.opcoes.map((o) => o.parcelas)).toEqual([1])
    expect(maiorParcelamento(pequeno)).toBeNull()
  })

  it('respeita o máximo de parcelas', () => {
    const s = simularComBancos(100000, [banco('A', todas(5))], regras({ maxParcelas: 6 }))
    expect(s.opcoes.map((o) => o.parcelas)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('total zero: nada de parcelas', () => {
    expect(simularComBancos(0, [banco('A', todas(5))], regras())).toEqual({ pixCentavos: 0, opcoes: [] })
  })

  it('todos os bancos inativos ou taxas vazias/zeradas: só o Pix', () => {
    expect(simularComBancos(10000, [banco('A', todas(5), false), banco('B', todas(6), false)], regras())).toEqual({ pixCentavos: 10000, opcoes: [] })
    expect(simularComBancos(10000, [banco('A', {}), banco('B', todas(0))], regras())).toEqual({ pixCentavos: 10000, opcoes: [] })
  })

  it('Pix à vista é sempre o total sem taxa (a opção mais barata)', () => {
    const s = simular(12345, Array(12).fill(3), regras())
    expect(s.pixCentavos).toBe(12345)
    for (const o of s.opcoes) expect(o.totalCentavos).toBeGreaterThan(12345)
  })

  it('validação: taxa de 0% a 30%, parcela mínima > 0, máximo de 1 a 12', () => {
    const ok = [banco('A', { 1: 30, 2: 0 })]
    expect(recusaParcelamento(ok, REGRAS_PADRAO)).toBeNull()
    expect(recusaParcelamento([banco('A', { 1: 30.01 })], REGRAS_PADRAO)).toMatch(/30%/)
    expect(recusaParcelamento([banco('A', { 1: -1 })], REGRAS_PADRAO)).toMatch(/0%/)
    expect(recusaParcelamento(ok, { ...REGRAS_PADRAO, parcelaMinimaCentavos: 0 })).toMatch(/Parcela mínima/)
    expect(recusaParcelamento(ok, { ...REGRAS_PADRAO, maxParcelas: 13 })).toMatch(/Máximo/)
    expect(recusaParcelamento(ok, { ...REGRAS_PADRAO, maxParcelas: 0 })).toMatch(/Máximo/)
    expect(recusaParcelamento([banco('A', {}), banco('a', {})], REGRAS_PADRAO)).toMatch(/repetido/)
  })
})

describe('parcelamento no Convex', () => {
  const salvarArgs = (o: Record<string, unknown> = {}) => ({
    bancos: [
      { id: null, banco: 'Infinity', ativo: true, taxas: Array(12).fill(null).map((_, i) => (i === 0 ? 5 : i === 2 ? 10 : null)) },
      { id: null, banco: 'Mercado Pago', ativo: true, taxas: Array(12).fill(null).map((_, i) => (i === 0 ? 3 : i === 2 ? 12 : null)) },
    ],
    semJurosAte: 0, parcelaMinimaCentavos: 2000, maxParcelas: 12, ...o,
  })

  it('sem nada salvo: valem as taxas iniciais (iguais às da matriz), e o que o ADM salvar vale mais', async () => {
    const t = novoBanco(); await semear(t)
    const { como: adm } = await equipe(t, 'admin')
    const p = await adm.query(api.parcelamento.painel, {})
    expect(p.bancos.map((b) => b.banco)).toEqual(['Infinity', 'Mercado Pago'])
    expect((await t.query(api.parcelamento.regras, {})).taxas).toEqual([5.99, 11.39, 12.49, 13.09, 13.79, 14.49, 15.49, 16.09, 16.69, 17.39, 18.39, 18.79])
    // mesmos valores que a matriz mostra para R$ 206,10: 3x de R$ 78,51 e 12x de R$ 21,15
    const s = await t.query(api.parcelamento.simularParcelas, { totalCentavos: 20610 })
    expect([s.pixCentavos, s.opcoes.length, s.opcoes[2].valorParcelaCentavos, s.opcoes[11].valorParcelaCentavos]).toEqual([20610, 12, 7851, 2115])
    await adm.mutation(api.parcelamento.salvar, { bancos: p.bancos.map((b) => ({ ...b, taxas: b.taxas.map(() => null) })), semJurosAte: 0, parcelaMinimaCentavos: 2000, maxParcelas: 12 })
    expect(await t.query(api.parcelamento.simularParcelas, { totalCentavos: 10000 })).toEqual({ pixCentavos: 10000, opcoes: [] })
  })

  it('seed cria os dois bancos uma vez só', async () => {
    const t = novoBanco(); await semear(t)
    const { internal } = await import('../../convex/_generated/api')
    expect(await t.mutation(internal.parcelamento.iniciar, {})).toBe('criado')
    expect(await t.mutation(internal.parcelamento.iniciar, {})).toBe('já existe')
    const n = await t.run(async (ctx) => (await ctx.db.query('taxasParcelamento').collect()).length)
    expect(n).toBe(2)
  })

  it('ADM salva e a simulação do site muda na hora (maior taxa, bancos e máximo da loja)', async () => {
    const t = novoBanco(); await semear(t)
    const { como: adm } = await equipe(t, 'admin')
    await adm.mutation(api.parcelamento.salvar, salvarArgs())
    const s = await t.query(api.parcelamento.simularParcelas, { totalCentavos: 10000 })
    // 1x: maior = 5% (Infinity) → 10527; 3x: maior = 12% (Mercado Pago) → 10000/0,88/3 = 3787,9 → 3788
    expect(s.opcoes).toEqual([
      { parcelas: 1, valorParcelaCentavos: 10527, totalCentavos: 10527, semJuros: false, taxa: 5 },
      { parcelas: 3, valorParcelaCentavos: 3788, totalCentavos: 11364, semJuros: false, taxa: 12 },
    ])
    // a prévia do painel (mesma função, mesmos números)
    const p = await adm.query(api.parcelamento.painel, {})
    expect(simularComBancos(10000, p.bancos, p)).toEqual(s)
    expect(p.atualizadoEm).toBeTruthy()

    // desativa o Mercado Pago e baixa o máximo para 2x: o site acompanha, e o max_parcelas da loja também
    const a = salvarArgs({ maxParcelas: 2 })
    a.bancos = p.bancos.map((b) => ({ ...b, ativo: b.banco !== 'Mercado Pago' }))
    await adm.mutation(api.parcelamento.salvar, a)
    const s2 = await t.query(api.parcelamento.simularParcelas, { totalCentavos: 10000 })
    expect(s2.opcoes.map((o) => [o.parcelas, o.taxa])).toEqual([[1, 5]])
    expect((await t.run((ctx) => ctx.db.query('settings').first()))!.max_parcelas).toBe(2)
    // o id foi mantido (editou, não duplicou)
    expect(await t.run(async (ctx) => (await ctx.db.query('taxasParcelamento').collect()).length)).toBe(2)
  })

  it('filial: Mercado Pago começa desligado e o painel abre com o máximo de parcelas atual da loja', async () => {
    const t = novoBanco(); await semear(t)
    const { como: adm } = await equipe(t, 'admin')
    await adm.mutation(api.admin.salvarConfiguracoes, { config: { max_parcelas: 6 } })
    const p = await adm.query(api.parcelamento.painel, {})
    expect(p.bancos.map((b) => [b.banco, b.ativo])).toEqual([['Infinity', true], ['Mercado Pago', false]])
    expect(p.maxParcelas).toBe(6)
    expect((await t.query(api.parcelamento.regras, {})).regras.maxParcelas).toBe(6)
  })

  it('regras públicas não mostram o nome dos bancos', async () => {
    const t = novoBanco(); await semear(t)
    const { como: adm } = await equipe(t, 'admin')
    await adm.mutation(api.parcelamento.salvar, salvarArgs())
    const r = await t.query(api.parcelamento.regras, {})
    expect(JSON.stringify(r)).not.toMatch(/Infinity|Mercado/)
    expect(r.taxas[0]).toBe(5)
    expect(simular(10000, r.taxas, r.regras)).toEqual(await t.query(api.parcelamento.simularParcelas, { totalCentavos: 10000 }))
  })

  it('só ADM edita e vê as taxas por banco', async () => {
    const t = novoBanco(); await semear(t)
    const { como: vend } = await equipe(t, 'vendedor')
    await expect(vend.mutation(api.parcelamento.salvar, salvarArgs())).rejects.toThrow('Sem permissão')
    await expect(t.mutation(api.parcelamento.salvar, salvarArgs())).rejects.toThrow('Sem permissão')
    await expect(vend.query(api.parcelamento.painel, {})).rejects.toThrow('Sem permissão')
  })

  it('mutation recusa taxa acima de 30%, parcela mínima zero e máximo fora de 1..12', async () => {
    const t = novoBanco(); await semear(t)
    const { como: adm } = await equipe(t, 'admin')
    const alta = salvarArgs(); alta.bancos[0].taxas[0] = 31
    await expect(adm.mutation(api.parcelamento.salvar, alta)).rejects.toThrow('30%')
    await expect(adm.mutation(api.parcelamento.salvar, salvarArgs({ parcelaMinimaCentavos: 0 }))).rejects.toThrow('Parcela mínima')
    await expect(adm.mutation(api.parcelamento.salvar, salvarArgs({ maxParcelas: 13 }))).rejects.toThrow('Máximo')
    await expect(t.query(api.parcelamento.simularParcelas, { totalCentavos: -5 })).rejects.toThrow('Total inválido')
  })
})
