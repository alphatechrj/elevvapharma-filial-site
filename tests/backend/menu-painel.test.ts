import { describe, expect, it } from 'vitest'
import { api } from '../../convex/_generated/api'
import { levarPara, montarMenu, moverGrupo } from '../../src/lib/menuPainel'
import { equipe, novoBanco } from './base'

const menu = [{ grupo: 'Loja', itens: ['produtos', 'pedidos'] }, { grupo: 'Vendas', itens: [] }]

describe('ordem do menu do painel', () => {
  it('cada pessoa salva a sua, sem mexer na dos outros; null volta ao padrão', async () => {
    const t = novoBanco(), ana = await equipe(t, 'admin'), outra = await equipe(t, 'admin', 'Outra')
    await ana.como.mutation(api.equipe.definirMenu, { menu })
    expect((await ana.como.query(api.equipe.atual))?.menu).toEqual(menu)
    expect((await outra.como.query(api.equipe.atual))?.menu).toBeUndefined()
    await ana.como.mutation(api.equipe.definirMenu, { menu: null })
    expect((await ana.como.query(api.equipe.atual))?.menu).toBeUndefined()
  })
  it('visitante não salva; repetido, vazio ou exagerado é recusado', async () => {
    const t = novoBanco(), ana = await equipe(t, 'admin')
    await expect(t.mutation(api.equipe.definirMenu, { menu })).rejects.toThrow(/permissão/i)
    for (const itens of [['a', 'a'], [''], ['x'.repeat(41)], Array.from({ length: 81 }, (_, i) => 't' + i)]) await expect(ana.como.mutation(api.equipe.definirMenu, { menu: [{ grupo: 'Loja', itens }] })).rejects.toThrow(/inválida/i)
  })
})

describe('montagem do menu', () => {
  const telas = [{ to: 'a', grupo: 'X' }, { to: 'b', grupo: 'X' }, { to: 'c', grupo: 'Y' }, { to: 'nova', grupo: 'Y' }]
  it('sem ordem salva, usa a padrão', () => { expect(montarMenu(telas, ['X', 'Y'])).toEqual([{ grupo: 'X', itens: ['a', 'b'] }, { grupo: 'Y', itens: ['c', 'nova'] }]) })
  it('tela nova entra no grupo de origem, tela que saiu some e nada se repete ou se perde', () => {
    expect(montarMenu(telas, ['X', 'Y'], [{ grupo: 'Y', itens: ['b', 'c', 'sumiu', 'b'] }, { grupo: 'Antigo', itens: ['a'] }])).toEqual([{ grupo: 'Y', itens: ['b', 'c', 'nova'] }, { grupo: 'X', itens: ['a'] }])
  })
  it('levar para outro grupo e trocar grupos de lugar', () => {
    const m = montarMenu(telas, ['X', 'Y'])
    expect(levarPara(m, 'a', 'Y', 1)).toEqual([{ grupo: 'X', itens: ['b'] }, { grupo: 'Y', itens: ['c', 'a', 'nova'] }])
    expect(moverGrupo(m, 'Y', -1).map((g) => g.grupo)).toEqual(['Y', 'X']); expect(moverGrupo(m, 'X', -1)).toBe(m)
  })
})
