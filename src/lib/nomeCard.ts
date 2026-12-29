import type { Product } from './types'

// Nomes e apresentações chegam escritos de vários jeitos; no card todos saem no mesmo padrão ("4 Ampolas de 15MG" → "4 ampolas de 15 mg").
const semAcento = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const palavras = (t: string) => semAcento(t).match(/[a-z0-9]+/g) ?? []
const padrao = (t: string) => t.replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim()
  .replace(/\p{Lu}{8,}/gu, (w) => w[0] + w.slice(1).toLowerCase()).replace(/ DE (?=\p{Lu}\p{Ll})/gu, ' de ')
  .replace(/(\d)\s*(mg|ml|mcg|ui)\b/gi, (_, n, u) => `${n} ${u.toLowerCase()}`)
  .replace(/(\d) (ampolas?|comprimidos?|c[áa]psulas?)\b/gi, (_, n, u) => `${n} ${u.toLowerCase()}`)
  .replace(/ \| /g, ' · ')

/** Divide o nome em marca (1ª linha) e detalhe (2ª linha): todo card fica com as mesmas duas linhas.
 *  O detalhe vem do próprio nome ("TG — 4 ampolas de 15 mg", "R.T 4 Ampolas de 120MG", "Tesamorelin 20mg") ou, se o nome não tiver, da
 *  apresentação sem as palavras que repetem o nome ("Klow" + "Klow 80mg" → "80 mg"). O texto completo fica na página do produto. */
export function linhasDoCard(p: Pick<Product, 'nome' | 'apresentacao'>): { marca: string; detalhe: string } {
  const nome = padrao(p.nome)
  const m = nome.match(/^(.+?)\s+[—–-]\s+(.+)$/) ?? nome.match(/^(.+?)\s+(\d+\s+ampolas?\b.*)$/i) ?? nome.match(/^(.+?)\s+(\d[\d.,]*\s*(?:mg|ml|mcg|ui|g|kg)\b.*)$/i)
  if (m) return { marca: m[1], detalhe: m[2] }
  const doNome = new Set(palavras(nome))
  const resto = padrao(p.apresentacao ?? '').split(' ')
  while (resto.length && palavras(resto[0]).every((w) => doNome.has(w))) resto.shift()
  const d = resto.join(' ').replace(/^(.{16,}?) (\d.*)$/, '$2 · $1')   // detalhe longo: a dose vem antes, para nunca ser cortada
  return { marca: nome, detalhe: d && d[0].toUpperCase() + d.slice(1) }
}
