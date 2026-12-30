// Altura da tela no app instalado: a barra de baixo do painel não pode parar antes do fim (faixa vazia no iPhone)
import { alturaApp } from '../../src/lib/alturaApp'
let f = 0, t = 0
const eq = (n: string, a: number, b: number) => { t++; if (a !== b) { f++; console.log('FALHA', n, a, '!=', b) } }
const ip = { innerWidth: 390, screenWidth: 390, screenHeight: 844, iphone: true }
eq('tela curta: iOS mede 47 a menos', alturaApp({ ...ip, innerHeight: 797 }), 844)
eq('tela longa: medida certa', alturaApp({ ...ip, innerHeight: 844 }), 844)
eq('iPhone com ilha (62 a menos)', alturaApp({ innerWidth: 402, screenWidth: 402, screenHeight: 874, iphone: true, innerHeight: 812 }), 874)
eq('deitado', alturaApp({ ...ip, innerWidth: 844, innerHeight: 390 }), 390)
eq('iPad em janela dividida: fica a janela', alturaApp({ innerWidth: 500, innerHeight: 700, screenWidth: 820, screenHeight: 1180, iphone: true }), 700)
eq('Android: fica a janela', alturaApp({ ...ip, innerHeight: 800, iphone: false }), 800)
console.log(`TOTAL ${t - f}/${t}`); if (f) process.exit(1)
