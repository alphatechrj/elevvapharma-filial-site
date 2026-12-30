/** Saudação do painel: primeiro nome de quem está logado e o período do dia no horário de Brasília (não no do aparelho). */
export function saudacao(nome: string | null | undefined, agora: Date = new Date()): string {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(agora))
  const periodo = h >= 5 && h < 12 ? 'bom dia' : h >= 12 && h < 18 ? 'boa tarde' : 'boa noite'
  const primeiro = (nome ?? '').trim().split(/\s+/)[0]
  return primeiro ? `Olá, ${primeiro}, ${periodo}!` : `Olá, ${periodo}!`
}
