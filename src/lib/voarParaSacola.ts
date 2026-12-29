/**
 * Animação de "adicionar": a foto do produto salta do card e cai na sacola (do topo ou da barra de baixo).
 * Só Web Animations com `transform`/`opacity`, sem biblioteca. É enfeite: o item já foi adicionado antes de ela começar.
 */
export type Destino = 'topo' | 'cometa' | 'barra'
export const DURACAO = 760

const centro = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
function peca(css: string) {
  const e = document.createElement('span'); e.setAttribute('aria-hidden', 'true')
  e.style.cssText = `position:fixed;left:0;top:0;z-index:55;pointer-events:none;${css}`; document.body.append(e); return e
}
function anima(e: HTMLElement, k: Keyframe[], o: KeyframeAnimationOptions) { const a = e.animate(k, { fill: 'both', ...o }); a.onfinish = () => e.remove(); return a }

export function voarParaSacola(origem: Element, destino: Destino) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const foto = [...(origem.closest('article')?.querySelectorAll('img') ?? [])].sort((a, b) => b.offsetWidth - a.offsetWidth)[0]
  const alvo = document.querySelector<HTMLElement>(destino === 'barra' ? '[data-sacola=barra]' : '[data-sacola=topo]')
  if (!foto || !alvo) return
  const rf = foto.getBoundingClientRect(), a = centro(rf), b = centro(alvo.getBoundingClientRect())
  const barra = alvo.closest<HTMLElement>('[data-barra]')
  if (barra) b.y -= new DOMMatrix(getComputedStyle(barra).transform).m42 // a barra pode estar ainda subindo: mira na posição final
  const T = 92, s0 = Math.min(rf.width, rf.height) / T, s1 = 0.24
  // curva: sobe acima do ponto mais alto e desce para dentro da sacola
  const alto = destino === 'barra' ? Math.min(a.y, b.y) - 90 : Math.min(a.y, b.y) - 10
  const c = { x: a.x + (b.x - a.x) * (destino === 'barra' ? .5 : .25), y: destino === 'barra' ? alto - 60 : alto - (a.y - b.y) * .12 }
  const N = 26, ponto = (t: number) => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y })
  const giro = b.x > a.x ? 1 : -1
  const quadros = Array.from({ length: N + 1 }, (_, i) => {
    const u = i / N, t = u < .16 ? 0 : ((u - .16) / .84) ** 1.55, p = ponto(t)
    const s = u < .16 ? s0 * (.62 + .38 * (1 - u / .16)) : s0 * .62 + (s1 - s0 * .62) * t ** .8
    return { transform: `translate(${p.x - T / 2}px,${p.y - T / 2}px) scale(${s}) rotate(${giro * 14 * Math.sin(t * Math.PI)}deg)`, opacity: u === 0 ? .4 : i === N ? 0 : 1 }
  })
  const item = peca(`width:${T}px;height:${T}px;border-radius:50%;background:#36105c url("${foto.currentSrc || foto.src}") center/112%;box-shadow:0 0 0 3px #f5cd6b,0 10px 30px rgba(0,0,0,.55),0 0 34px rgba(255,190,60,.65)`)
  anima(item, quadros, { duration: DURACAO, easing: 'linear' })

  if (destino === 'cometa') for (let i = 0; i < 22; i++) {
    const u = .2 + (i / 22) * .76, p = ponto(((u - .16) / .84) ** 1.55), d = 4 + (i * 7) % 6, dx = ((i * 37) % 30) - 15, dy = 10 + (i * 13) % 26
    const f = peca(`width:${d}px;height:${d}px;border-radius:50%;background:${i % 3 ? '#ffd76a' : '#d98bff'};box-shadow:0 0 10px 2px ${i % 3 ? 'rgba(255,196,60,.9)' : 'rgba(190,90,255,.9)'}`)
    anima(f, [{ transform: `translate(${p.x}px,${p.y}px) scale(1.5)`, opacity: 1 }, { transform: `translate(${p.x + dx}px,${p.y + dy}px) scale(0)`, opacity: 0 }], { duration: 620, delay: u * DURACAO, easing: 'ease-out', fill: 'forwards' })
    f.style.opacity = '0'
  }
  // chegada: a sacola "engole" o item, com um anel de luz
  const fim = DURACAO - 40
  const engole = [{ transform: 'none' }, { transform: 'scale(1.4,.72) translateY(3px)', offset: .22 }, { transform: 'scale(.86,1.28) translateY(-4px)', offset: .5 }, { transform: 'scale(1.1,.94)', offset: .76 }, { transform: 'none' }]
  alvo.animate(engole, { duration: 520, delay: fim, easing: 'ease-out' })
  const anel = peca('width:44px;height:44px;border-radius:50%;border:2.5px solid #ffd76a;box-shadow:0 0 18px rgba(255,196,60,.8);opacity:0')
  anima(anel, [{ transform: `translate(${b.x - 22}px,${b.y - 22}px) scale(.4)`, opacity: 1 }, { transform: `translate(${b.x - 22}px,${b.y - 22}px) scale(2)`, opacity: 0 }], { duration: 520, delay: fim, easing: 'ease-out', fill: 'forwards' })
  if (destino === 'cometa') for (let i = 0; i < 12; i++) {
    const g = i / 12 * Math.PI * 2, r = 30 + (i % 3) * 11, f = peca(`width:6px;height:6px;border-radius:50%;background:${i % 2 ? '#ffe08a' : '#d98bff'};box-shadow:0 0 8px 1px currentColor;color:${i % 2 ? '#ffc53d' : '#b84dff'};opacity:0`)
    anima(f, [{ transform: `translate(${b.x - 3}px,${b.y - 3}px)`, opacity: 1 }, { transform: `translate(${b.x + Math.cos(g) * r}px,${b.y + Math.sin(g) * r}px) scale(.2)`, opacity: 0 }], { duration: 560, delay: fim, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' })
  }
  if (destino === 'barra') {
    barra?.animate([{ scale: '1' }, { scale: '1.035 .9', offset: .3 }, { scale: '.99 1.05', offset: .62 }, { scale: '1' }], { duration: 480, delay: fim, easing: 'ease-out' })
    const mais = peca('padding:3px 10px;border-radius:99px;background:#fff3cf;color:#3a1b00;font:800 15px Montserrat,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.45);opacity:0'); mais.textContent = '+1'
    const em = (y: number, s: number) => `translate(${b.x - 14}px,${b.y + y}px) scale(${s})`
    anima(mais, [{ transform: em(-20, .4), opacity: 0 }, { transform: em(-58, 1.15), opacity: 1, offset: .3 }, { transform: em(-60, 1), opacity: 1, offset: .7 }, { transform: em(-74, .9), opacity: 0 }], { duration: 900, delay: fim, easing: 'ease-out', fill: 'forwards' })
  }
}
