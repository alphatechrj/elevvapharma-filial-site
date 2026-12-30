/**
 * Altura real da tela no app instalado (iPhone). O iOS, em telas com pouco conteúdo, informa a altura SEM a barra de status
 * (47 a 62 pontos a menos): a barra de baixo do painel parava antes do fim e pulava ao trocar para uma tela longa.
 * Quando a diferença é só essa, vale a altura do aparelho; diferença maior é outra coisa (iPad em janela dividida) e fica a medida da janela.
 */
export function alturaApp(j: { innerWidth: number; innerHeight: number; screenWidth: number; screenHeight: number; iphone: boolean }): number {
  if (!j.iphone) return j.innerHeight
  // o iOS informa largura e altura do aparelho sempre em pé, mesmo deitado
  const deitado = j.innerWidth > j.innerHeight
  const aparelho = deitado ? Math.min(j.screenWidth, j.screenHeight) : Math.max(j.screenWidth, j.screenHeight)
  const falta = aparelho - j.innerHeight
  return falta > 0 && falta <= 70 ? aparelho : j.innerHeight
}
