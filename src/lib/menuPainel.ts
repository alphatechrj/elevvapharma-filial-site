/** Ordem do menu do painel: junta a ordem salva pela pessoa com as telas que existem hoje. */
export interface GrupoMenu { grupo: string; itens: string[] }
interface Tela { to: string; grupo: string }

/** Tela nova (ou que faltar na ordem salva) entra no fim do grupo de origem; tela que não existe mais sai. */
export function montarMenu(telas: Tela[], grupos: readonly string[], salvo?: GrupoMenu[] | null): GrupoMenu[] {
  const existe = new Set(telas.map((t) => t.to)), usados = new Set<string>()
  const menu: GrupoMenu[] = (salvo ?? []).filter((g, i, l) => grupos.includes(g.grupo) && l.findIndex((x) => x.grupo === g.grupo) === i)
    .map((g) => ({ grupo: g.grupo, itens: g.itens.filter((t) => existe.has(t) && !usados.has(t) && usados.add(t)) }))
  for (const g of grupos) if (!menu.some((m) => m.grupo === g)) menu.push({ grupo: g, itens: [] })
  for (const t of telas) if (!usados.has(t.to)) menu.find((m) => m.grupo === t.grupo)!.itens.push(t.to)
  return menu
}

/** Leva uma tela para a posição `indice` do grupo (contada sem ela). */
export function levarPara(menu: GrupoMenu[], tela: string, grupo: string, indice: number): GrupoMenu[] {
  return menu.map((g) => {
    const itens = g.itens.filter((t) => t !== tela)
    if (g.grupo === grupo) itens.splice(Math.max(0, Math.min(itens.length, indice)), 0, tela)
    return { ...g, itens }
  })
}

export function moverGrupo(menu: GrupoMenu[], grupo: string, dir: -1 | 1): GrupoMenu[] {
  const i = menu.findIndex((g) => g.grupo === grupo), j = i + dir
  if (i < 0 || j < 0 || j >= menu.length) return menu
  const n = [...menu]; [n[i], n[j]] = [n[j], n[i]]; return n
}

export const mesmoMenu = (a: GrupoMenu[], b: GrupoMenu[]) => JSON.stringify(a.map((g) => [g.grupo, g.itens])) === JSON.stringify(b.map((g) => [g.grupo, g.itens]))
