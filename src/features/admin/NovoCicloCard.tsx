import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../lib/api'
import type { NovoCicloPrevia } from '../../lib/api/types'
import { Button, Card, Input, Sheet, toast } from '../../components/ui'

const FRASE = 'NOVO CICLO'

/** Grupos mostrados na prévia (soma das tabelas de cada um). */
const GRUPOS: [string, string[]][] = [
  ['Pedidos do site (com itens, histórico e pagamentos)', ['orders']],
  ['Movimentos de estoque do site', ['stock_movements']],
  ['Pedidos das dinâmicas', ['arremate_pedidos']],
  ['Dinâmicas (e o histórico antigo)', ['arremate_dinamicas', 'arremate_vendas', 'arremate_folhas']],
  ['Entradas de estoque do grupo', ['grupo_entradas']],
  ['Números da rifinha (reservados, pagos e expirados)', ['rifinha_numeros', 'rifinha_expiradas']],
  ['Inscritos da lista misteriosa', ['sorteio_participantes']],
  ['Avisos, cotações de frete e propostas da IA', ['notifications_outbox', 'shipping_quotes', 'shipping_errors', 'ia_propostas', 'ia_anexos']],
]

/** ADM: apaga o movimento e zera os estoques para começar um novo ciclo. Só roda com a frase digitada. */
export function NovoCicloCard() {
  const [prev, setPrev] = useState<NovoCicloPrevia | null>(null)
  const [aberto, setAberto] = useState(false)
  const [frase, setFrase] = useState('')
  const [busy, setBusy] = useState(false)

  async function abrir() {
    setBusy(true)
    try { setPrev(await api.novoCicloPrevia()); setFrase(''); setAberto(true) } catch (e) { toast.err(e) } finally { setBusy(false) }
  }
  async function confirmar() {
    setBusy(true)
    try {
      await api.novoCicloIniciar(frase)
      toast.ok('Novo ciclo iniciado: a limpeza termina em alguns segundos')
      setAberto(false)
    } catch (e) { toast.err(e) } finally { setBusy(false) }
  }
  const n = (ts: string[]) => {
    const total = ts.reduce((s, t) => s + (prev?.tabelas[t] ?? 0), 0)
    return ts.some((t) => (prev?.tabelas[t] ?? 0) > (prev?.limite ?? Infinity)) ? `${prev!.limite}+` : String(total)
  }

  // a janela fica FORA do Card: o efeito de vidro do Card prende elementos "fixed" dentro dele
  return (
    <>
    <Card className="text-sm">
      <h2 className="mb-2 flex items-center gap-2 font-display text-sm tracking-wider text-white/80"><RotateCcw className="size-4" /> Novo ciclo</h2>
      <p className="mb-3 text-white/60">
        Apaga pedidos do site, das dinâmicas e da rifinha, as entradas de estoque e zera todos os estoques. Ficam a equipe, os clientes,
        os produtos (preços, fotos e custos), as configurações, as metas e o registro de auditoria.
      </p>
      <Button variant="danger" size="sm" loading={busy && !aberto} onClick={abrir}>Começar novo ciclo…</Button>
    </Card>

      <Sheet open={aberto} onClose={() => !busy && setAberto(false)} title="Começar um novo ciclo?">
        <p className="text-sm text-white/75">Isto será apagado:</p>
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {GRUPOS.map(([rotulo, ts]) => (
            <li key={rotulo} className="flex justify-between gap-3"><span className="text-white/70">{rotulo}</span><b className="tabular-nums">{n(ts)}</b></li>
          ))}
          <li className="flex justify-between gap-3"><span className="text-white/70">Produtos do site com estoque (vão a 0)</span><b className="tabular-nums">{prev?.produtos_com_estoque ?? 0}</b></li>
          <li className="flex justify-between gap-3"><span className="text-white/70">Produtos do grupo com estoque (vão a 0)</span><b className="tabular-nums">{prev?.grupo_com_estoque ?? 0}</b></li>
        </ul>
        <p className="mt-3 text-sm text-rose-200"><strong>Não dá para desfazer.</strong> Faça antes o backup no Convex (Settings › Snapshot Export).</p>
        <label className="mt-4 block">
          <span className="mb-2 block text-sm font-medium text-white/75">Para confirmar, digite {FRASE}</span>
          <Input value={frase} onChange={(e) => setFrase(e.target.value)} autoComplete="off" aria-label={`Digite ${FRASE}`} />
        </label>
        <div className="mt-5 flex gap-2">
          <Button variant="ghost" className="flex-1" onClick={() => setAberto(false)} disabled={busy}>Voltar</Button>
          <Button variant="danger" className="flex-1" onClick={confirmar} loading={busy} disabled={frase.trim().toUpperCase() !== FRASE}>Apagar e zerar</Button>
        </div>
      </Sheet>
    </>
  )
}
