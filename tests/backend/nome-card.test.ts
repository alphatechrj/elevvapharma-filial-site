import { describe, expect, it } from 'vitest'
import { linhasDoCard } from '../../src/lib/nomeCard'

const l = (nome: string, apresentacao = '') => { const r = linhasDoCard({ nome, apresentacao }); return [r.marca, r.detalhe] }

describe('nome no card da vitrine: sempre marca + detalhe', () => {
  it('divide pelo traço, pela quantidade de ampolas ou pela dose', () => {
    expect(l('TG — 4 Ampolas de 15mg', 'Caixa com 4 ampolas de 15 mg.')).toEqual(['TG', '4 ampolas de 15 mg'])
    expect(l('R.T 4 Ampolas de 120MG')).toEqual(['R.T', '4 ampolas de 120 mg'])
    expect(l('Tesamorelin 20mg', 'outro texto')).toEqual(['Tesamorelin', '20 mg'])
  })
  it('sem detalhe no nome, usa a apresentação sem repetir o nome', () => {
    expect(l('Klow', 'Klow 80mg')).toEqual(['Klow', '80 mg'])
    expect(l('Hemogenin', '\u2060Hemogenin 50mg | 50 Comprimidos')).toEqual(['Hemogenin', '50 mg · 50 comprimidos'])
    expect(l('Deca Landerlan', 'DECANOATO DE NANDROLONA 10ML/200mg')).toEqual(['Deca Landerlan', '10 ml/200 mg · Decanoato de Nandrolona'])
  })
  it('sem apresentação, ou só repetida, fica sem detalhe', () => {
    expect(l('Klow')).toEqual(['Klow', ''])
    expect(l('Glow GHK-CU', 'glow ghk-cu')).toEqual(['Glow GHK-CU', ''])
  })
})
