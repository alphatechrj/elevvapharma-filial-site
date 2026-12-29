/**
 * Animação de "adicionar": a foto do produto salta do card, deixa um rastro de luz e cai na sacola do topo.
 * Só Web Animations com `transform`/`opacity`, sem biblioteca. É enfeite: o item já foi adicionado antes de ela começar.
 */
const VOO = 760

/** Quanto o número da sacola espera para mudar junto com a chegada da foto. */
export const esperaDoVoo = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : VOO)

function peca(css: string) {
  const e = document.createElement('span')
  e.setAttribute('aria-hidden', 'true')
  e.style.cssText = `position:fixed;left:0;top:0;z-index:55;pointer-events:none;opacity:0;${css}`
  document.body.append(e)
  return e
}
function anima(e: HTMLElement, quadros: Keyframe[], opcoes: KeyframeAnimationOptions) {
  const a = e.animate(quadros, { fill: 'forwards', easing: 'ease-out', ...opcoes })
  a.onfinish = a.oncancel = () => e.remove()
}

/** `origem`: o botão tocado, dentro de um `article` ou `[data-voo]` que tenha a foto. */
export function voarParaSacola(origem: Element) {
  if (!esperaDoVoo()) return
  const fotos = [...(origem.closest('article,[data-voo]')?.querySelectorAll('img') ?? [])]
  const foto = fotos.sort((a, b) => b.offsetWidth - a.offsetWidth)[0]
  const sacola = document.querySelector<HTMLElement>('[data-sacola]')
  if (!foto || !sacola?.animate) return
  const rf = foto.getBoundingClientRect(), rs = sacola.getBoundingClientRect()
  const a = { x: rf.left + rf.width / 2, y: rf.top + rf.height / 2 }, b = { x: rs.left + rs.width / 2, y: rs.top + rs.height / 2 }

  const LADO = 92, inicio = Math.min(rf.width, rf.height) / LADO, meio = Math.min(inicio * 0.62, 1.4), fim = 0.24
  const c = { x: a.x + (b.x - a.x) * 0.25, y: Math.min(a.y, b.y) - 10 - (a.y - b.y) * 0.12 }
  const ponto = (t: number) => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y })
  const SAIDA = 0.16 // parte do tempo em que a foto encolhe em moeda antes de saltar
  const andar = (u: number) => (u < SAIDA ? 0 : ((u - SAIDA) / (1 - SAIDA)) ** 1.55)

  const N = 26
  const quadros = Array.from({ length: N + 1 }, (_, i) => {
    const u = i / N, t = andar(u), p = ponto(t)
    const escala = u < SAIDA ? inicio + (meio - inicio) * (u / SAIDA) : meio + (fim - meio) * t ** 0.8
    return { transform: `translate(${p.x - LADO / 2}px,${p.y - LADO / 2}px) scale(${escala}) rotate(${14 * Math.sin(t * Math.PI)}deg)`, opacity: i === 0 ? 0.4 : i === N ? 0 : 1 }
  })
  const moeda = peca(`width:${LADO}px;height:${LADO}px;border-radius:50%;background:#36105c center/112%;box-shadow:0 0 0 3px #f5cd6b,0 10px 30px rgba(0,0,0,.55),0 0 34px rgba(255,190,60,.65)`)
  moeda.style.backgroundImage = `url(${JSON.stringify(foto.currentSrc || foto.src)})`
  anima(moeda, quadros, { duration: VOO, easing: 'linear' })

  // rastro de luz pelo caminho
  for (let i = 0; i < 22; i++) {
    const u = 0.2 + (i / 22) * 0.76, p = ponto(andar(u)), d = 4 + ((i * 7) % 6), dx = ((i * 37) % 30) - 15, dy = 10 + ((i * 13) % 26)
    const [cor, luz] = i % 3 ? ['#ffd76a', 'rgba(255,196,60,.9)'] : ['#d98bff', 'rgba(190,90,255,.9)']
    anima(peca(`width:${d}px;height:${d}px;border-radius:50%;background:${cor};box-shadow:0 0 10px 2px ${luz}`),
      [{ transform: `translate(${p.x}px,${p.y}px) scale(1.5)`, opacity: 1 }, { transform: `translate(${p.x + dx}px,${p.y + dy}px) scale(0)`, opacity: 0 }], { duration: 620, delay: u * VOO })
  }

  // chegada: a sacola "engole" o item, com um anel e faíscas
  const delay = VOO - 40
  sacola.animate([{ transform: 'none' }, { transform: 'scale(1.4,.72) translateY(3px)', offset: 0.22 }, { transform: 'scale(.86,1.28) translateY(-4px)', offset: 0.5 }, { transform: 'scale(1.1,.94)', offset: 0.76 }, { transform: 'none' }], { duration: 520, delay, easing: 'ease-out' })
  anima(peca('width:44px;height:44px;border-radius:50%;border:2.5px solid #ffd76a;box-shadow:0 0 18px rgba(255,196,60,.8)'),
    [{ transform: `translate(${b.x - 22}px,${b.y - 22}px) scale(.4)`, opacity: 1 }, { transform: `translate(${b.x - 22}px,${b.y - 22}px) scale(2)`, opacity: 0 }], { duration: 520, delay })
  for (let i = 0; i < 12; i++) {
    const g = (i / 12) * Math.PI * 2, r = 30 + (i % 3) * 11, [cor, luz] = i % 2 ? ['#ffe08a', '#ffc53d'] : ['#d98bff', '#b84dff']
    anima(peca(`width:6px;height:6px;border-radius:50%;background:${cor};box-shadow:0 0 8px 1px ${luz}`),
      [{ transform: `translate(${b.x - 3}px,${b.y - 3}px)`, opacity: 1 }, { transform: `translate(${b.x + Math.cos(g) * r}px,${b.y + Math.sin(g) * r}px) scale(.2)`, opacity: 0 }], { duration: 560, delay, easing: 'cubic-bezier(.1,.7,.3,1)' })
  }
}
