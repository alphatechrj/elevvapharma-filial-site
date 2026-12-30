/**
 * Desenho da loja com os espaços no lugar, mostrado antes de o programa e os produtos chegarem (antes: tela vazia e um círculo girando).
 * É HTML puro porque serve a dois lugares: scripts/prerender.mjs põe na página pronta (aparece antes do JavaScript) e a HomePage usa
 * enquanto os produtos não chegam. As classes e medidas são as do PublicLayout e da HomePage: mudou lá, mude aqui, senão a tela pula.
 */
const bloco = 'rounded-3xl bg-white/[.07] ring-1 ring-inset ring-white/10'
const cartao = `<div class="${bloco} aspect-[173/304]"></div>`

export const VITRINE = '<div class="relative -mt-2 h-[50px] rounded-2xl busca-brilho"></div>'
  + '<div class="-mx-4 mb-4 mt-2 flex h-[45px] items-center gap-6 overflow-hidden border-b border-white/10 px-4 sm:mx-0 sm:mb-5 sm:px-0">'
  + [43, 100, 86, 88, 61].map((w) => `<div class="h-3 shrink-0 rounded-full bg-white/10" style="width:${w}px"></div>`).join('') + '</div>'
  + '<div class="grid animate-pulse grid-cols-2 gap-3 max-md:pt-[15%] sm:gap-5 md:grid-cols-3 md:pt-10 lg:grid-cols-4">'
  + `<div class="${bloco} col-span-2 max-md:mb-[7.5%] max-md:aspect-[358/214]"></div>` + cartao.repeat(8) + '</div>'

const icone = (tam, d) => `<svg width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`

/** Página inteira: arte de fundo, topo com a marca e, na home e nas categorias, os espaços da vitrine. */
export const pagina = (comVitrine) => '<div aria-hidden="true"><div class="bg-cyber bg-loja"></div><div class="loja mx-auto min-h-dvh max-w-6xl">'
  + `<div class="veu-catalogo${comVitrine ? '' : ' veu-texto'}"></div>`
  + '<div class="site-header sticky top-0 z-40 safe-top topo-faixa"><div class="topo-caixa relative flex h-[60px] items-center gap-2">'
  + '<div class="min-w-0 flex-1 origin-left max-[349px]:scale-[.86]"><div class="flex items-center gap-2.5">'
  + '<span class="relative shrink-0"><img src="/elevva-512.webp" alt="" width="40" height="40" class="relative size-10 rounded-full ring-2 ring-[#f5cd6b]"></span>'
  + '<span class="flex flex-col leading-none"><span class="font-display text-xl font-bold tracking-[0.14em]"><span class="text-[#ffd977]">ELE</span><span class="text-[#d7b4ff]">VVA</span></span> '
  + '<span class="mt-1 whitespace-nowrap text-[8px] font-semibold tracking-[0.5em] text-[#ffe7a8]">PHARMA RIO</span></span></div></div>'
  + '<div class="btn-ouro cta-brilho relative flex h-10 min-w-10 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-[11px] text-[13px] font-bold max-[379px]:text-xs min-[380px]:px-3">'
  + `<span class="max-[349px]:hidden">${icone(18, '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>')}</span>`
  + '<span class="ml-1.5 max-[349px]:ml-0">Calcular frete</span></div>'
  + `<div class="relative -mr-1.5 grid size-11 shrink-0 place-items-center">${icone(23, '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>')}</div>`
  + `</div></div><div class="min-h-[100svh] px-4 pt-6 pb-6">${comVitrine ? VITRINE : ''}</div></div></div>`
