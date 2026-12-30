import { PresenceContext, motion } from 'framer-motion'
import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'
import { cx } from '../../components/ui'
import { levarPara, moverGrupo, type GrupoMenu } from '../../lib/menuPainel'

interface Tela { to: string; label: string; icon: LucideIcon }
interface Arraste { tela: string; x: number; y: number; largura: number; altura: number }
const SEGURAR_MS = 220        // toque rápido ou deslizar continua rolando a tela
const PAUSA_MS = 230          // espera os quadrinhos terminarem de abrir espaço antes de mover de novo

/** Organiza o menu como na tela inicial do celular: segura o quadrinho e arrasta (também entre grupos). No teclado, setas. */
export function OrganizarMenu({ menu, telas, onMudar }: { menu: GrupoMenu[]; telas: Tela[]; onMudar: (m: GrupoMenu[]) => void }) {
  const atual = useRef(menu); atual.current = menu
  const mudar = useRef(onMudar); mudar.current = onMudar
  const [arraste, setArraste] = useState<Arraste | null>(null)
  const [aviso, setAviso] = useState('')
  const focar = useRef<string | null>(null), raiz = useRef<HTMLDivElement>(null), parar = useRef<(() => void) | null>(null)
  useEffect(() => () => parar.current?.(), [])
  // ao trocar de grupo o quadrinho é recriado: o foco do teclado vai junto
  useEffect(() => { if (focar.current) { raiz.current?.querySelector<HTMLElement>(`[data-tela="${focar.current}"]`)?.focus(); focar.current = null } }, [menu])

  function aplicar(novo: GrupoMenu[]) { atual.current = novo; mudar.current(novo) }

  /** Onde o dedo está: em cima de outro quadrinho, ou no espaço livre depois do último do grupo. */
  function acomodar(tela: string, x: number, y: number) {
    if (!raiz.current) return false
    const el = document.elementFromPoint(x, y), alvo = el?.closest<HTMLElement>('[data-tela]')
    // fora de todos os grupos (entre dois, ou abaixo do último), vale o mais próximo
    const longe = (g: HTMLElement) => { const b = g.getBoundingClientRect(); return Math.max(b.top - y, y - b.bottom, 0) }
    const area = el?.closest<HTMLElement>('[data-grupo]') ?? [...raiz.current.querySelectorAll<HTMLElement>('[data-grupo]')].sort((a, b) => longe(a) - longe(b))[0]
    const grupo = area.dataset.grupo!, itens = atual.current.find((g) => g.grupo === grupo)!.itens
    let indice: number
    if (alvo) {
      if (alvo.dataset.tela === tela) return false
      indice = itens.indexOf(alvo.dataset.tela!)
      if (!itens.includes(tela)) { const r = alvo.getBoundingClientRect(); if (x > r.left + r.width / 2) indice++ }
    } else {
      const ultimo = [...area.querySelectorAll('[data-tela]')].pop()?.getBoundingClientRect()
      if (ultimo && !(y > ultimo.bottom || (y > ultimo.top && x > ultimo.right))) return false
      if (itens[itens.length - 1] === tela) return false
      indice = itens.length
    }
    aplicar(levarPara(atual.current, tela, grupo, indice)); return true
  }

  function comecar(tela: string, el: HTMLElement, x: number, y: number) {
    const r = el.getBoundingClientRect(), rolagem = el.closest<HTMLElement>('.overflow-y-auto')
    let px = x, py = y, ultima = 0, quadro = 0
    const mostrar = () => setArraste({ tela, x: px, y: py, largura: r.width, altura: r.height })
    const passo = (t: number) => {
      if (rolagem) {   // perto da borda, a lista rola sozinha
        const b = rolagem.getBoundingClientRect(), cima = b.top + 90 - py, baixo = py - (Math.min(b.bottom, innerHeight) - 70)
        if (cima > 0) rolagem.scrollTop -= Math.min(12, cima / 5); else if (baixo > 0) rolagem.scrollTop += Math.min(12, baixo / 5)
      }
      if (t - ultima > PAUSA_MS && acomodar(tela, px, py)) ultima = t
      quadro = requestAnimationFrame(passo)
    }
    mostrar(); quadro = requestAnimationFrame(passo)
    return {
      mover: (nx: number, ny: number) => { px = nx; py = ny; mostrar() },
      soltar: () => { cancelAnimationFrame(quadro); acomodar(tela, px, py); setArraste(null) },
    }
  }

  function toque(tela: string, e: TouchEvent<HTMLElement>) {
    if (e.touches.length !== 1 || parar.current) return
    // os ouvintes ficam no próprio quadrinho: o iPhone continua avisando nele mesmo se ele mudar de grupo no meio do gesto
    const el = e.currentTarget, x0 = e.touches[0].clientX, y0 = e.touches[0].clientY
    let ativo: ReturnType<typeof comecar> | null = null
    const espera = setTimeout(() => { ativo = comecar(tela, el, x0, y0) }, SEGURAR_MS)
    const mover = (ev: globalThis.TouchEvent) => {
      const { clientX: x, clientY: y } = ev.touches[0]
      if (ativo) { if (ev.cancelable) ev.preventDefault(); ativo.mover(x, y) } else if (Math.hypot(x - x0, y - y0) > 8) fim()
    }
    const fim = (ev?: globalThis.TouchEvent) => {
      clearTimeout(espera); if (ativo && ev?.cancelable) ev.preventDefault(); ativo?.soltar(); ativo = null; parar.current = null
      el.removeEventListener('touchmove', mover); el.removeEventListener('touchend', fim); el.removeEventListener('touchcancel', fim)
    }
    parar.current = fim
    el.addEventListener('touchmove', mover, { passive: false }); el.addEventListener('touchend', fim); el.addEventListener('touchcancel', fim)
  }

  function mouse(tela: string, e: MouseEvent<HTMLElement>) {
    if (e.button !== 0 || parar.current) return
    const el = e.currentTarget, x0 = e.clientX, y0 = e.clientY
    let ativo: ReturnType<typeof comecar> | null = null
    const mover = (ev: globalThis.MouseEvent) => { if (!ativo && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 5) ativo = comecar(tela, el, x0, y0); ativo?.mover(ev.clientX, ev.clientY) }
    const fim = () => { ativo?.soltar(); ativo = null; parar.current = null; removeEventListener('mousemove', mover); removeEventListener('mouseup', fim) }
    parar.current = fim; addEventListener('mousemove', mover); addEventListener('mouseup', fim)
  }

  function tecla(tela: string, nome: string, e: KeyboardEvent) {
    const dir = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (!dir) return
    e.preventDefault()
    const g = menu.findIndex((x) => x.itens.includes(tela)), i = menu[g].itens.indexOf(tela)
    const lateral = e.key === 'ArrowLeft' || e.key === 'ArrowRight', destino = lateral ? menu[g] : menu[g + dir]
    if (!destino || (lateral && (i + dir < 0 || i + dir >= destino.itens.length))) return
    const novo = levarPara(menu, tela, destino.grupo, lateral ? i + dir : destino.itens.length)
    focar.current = tela; aplicar(novo)
    const d = novo.find((x) => x.grupo === destino.grupo)!
    setAviso(`${nome}: ${d.itens.indexOf(tela) + 1} de ${d.itens.length} em ${d.grupo}`)
  }

  const arrastada = arraste && telas.find((t) => t.to === arraste.tela)
  return (
    // sem isto, a janela do menu esperaria a saída de quadrinhos que já não existem e nunca fecharia
    <PresenceContext.Provider value={null}>
    <div ref={raiz} className="flex select-none flex-col gap-4 [-webkit-touch-callout:none]">
      {menu.map((g, n) => (
        <div key={g.grupo} data-grupo={g.grupo} role="group" aria-label={g.grupo}>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold text-white/65">{g.grupo}</p>
            <div className="flex gap-1">
              <SetaGrupo rotulo={`Subir o grupo ${g.grupo}`} travada={n === 0} onClick={() => aplicar(moverGrupo(menu, g.grupo, -1))}><ChevronUp className="size-4" /></SetaGrupo>
              <SetaGrupo rotulo={`Descer o grupo ${g.grupo}`} travada={n === menu.length - 1} onClick={() => aplicar(moverGrupo(menu, g.grupo, 1))}><ChevronDown className="size-4" /></SetaGrupo>
            </div>
          </div>
          <div className={cx('grid grid-cols-3 gap-2', g.itens.length === 0 && 'min-h-[74px] rounded-2xl border border-dashed border-white/20')}>
            {g.itens.length === 0 && <p className="col-span-3 grid place-items-center text-xs text-white/60">Vazio: este grupo não aparece no menu</p>}
            {g.itens.map((to) => {
              const t = telas.find((x) => x.to === to)!
              return (
                <motion.button key={to} layout="position" transition={{ duration: 0.18 }} type="button" data-tela={to} aria-label={`Mover ${t.label}`}
                  onTouchStart={(e) => toque(to, e)} onMouseDown={(e) => mouse(to, e)} onKeyDown={(e) => tecla(to, t.label, e)} onContextMenu={(e) => e.preventDefault()}
                  className={cx('flex min-h-[74px] cursor-grab flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed px-0.5 py-2 text-center text-xs leading-tight',
                    arraste?.tela === to ? 'border-cyan-300 bg-cyan-400/10 text-transparent' : 'border-white/25 bg-white/5 text-white/90')}>
                  <t.icon className="size-5 shrink-0" />{t.label}
                </motion.button>
              )
            })}
          </div>
        </div>
      ))}
      <p className="sr-only" role="status">{aviso}</p>
      {arraste && arrastada && createPortal(
        <div aria-hidden="true" style={{ left: arraste.x - arraste.largura / 2, top: arraste.y - arraste.altura / 2, width: arraste.largura, height: arraste.altura }}
          className="pointer-events-none fixed z-[70] flex scale-110 flex-col items-center justify-center gap-1.5 rounded-2xl bg-[#3a2550] px-1 text-center text-xs leading-tight text-white shadow-2xl ring-2 ring-cyan-300">
          <arrastada.icon className="size-5 shrink-0" />{arrastada.label}
        </div>, document.body)}
    </div>
    </PresenceContext.Provider>
  )
}

function SetaGrupo({ rotulo, travada, onClick, children }: { rotulo: string; travada: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-label={rotulo} title={rotulo} disabled={travada} onClick={onClick} className="grid h-9 w-11 place-items-center rounded-lg text-white/70 ring-1 ring-white/10 hover:bg-white/10 disabled:opacity-25">{children}</button>
}
