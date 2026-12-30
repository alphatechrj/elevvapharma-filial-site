/** Preço do motoboy: regras puras (sem banco nem rede), usadas pelo servidor e pelo modo demonstração. */
import { cent } from './regras'

/** Margem fixa por corrida, somada à cotação da Uber para cobrir variações (o cliente não vê a divisão). */
export const MARGEM_MOTOBOY = 5
/**
 * Preço estimado quando a Uber não dá um valor (fora da área dela, fora do ar ou sem credenciais): base + valor por km,
 * com o km já multiplicado pelo fator de rota. Já é o valor do cliente (não soma a margem).
 * Valores definidos para a filial (a matriz usa base 15): para mudar o preço, ajuste aqui.
 */
export const ESTIMATIVA_BASE = 10
export const ESTIMATIVA_POR_KM = 2
export const estimarMotoboy = (km: number) => cent(ESTIMATIVA_BASE + ESTIMATIVA_POR_KM * km)

/** 'uber' = cotação em tempo real; 'estimado' = conta por km, que a equipe confirma no atendimento. */
export type ValorMotoboy = { valor: number; prazo_min: number | null; provedor: 'uber' | 'estimado' }
