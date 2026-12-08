import { CalendarDays, History, KeyRound, Lock, LockOpen, Pencil, Plus, Timer, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { brl } from '../../lib/format'
import { Button, Card, Field, Input, Select, Sheet, cx, toast } from '../../components/ui'
import type { AcaoDetalhe, AcaoDinamica, AcoesConfig } from '../../lib/types'
import { dataBR, diaSP } from '../../../convex/lib/regras'
import { Secao } from './pecas'
import { horaDe } from './Temporizador'

/** Temporizador no formulário: manter o atual, nenhum, N minutos a partir de agora ou um horário. */
type Tempo = 'manter' | 'sem' | '5' | '10' | '15' | '30' | '60' | '120' | 'hora'
const MINUTOS: Tempo[] = ['5', '10', '15', '30', '60', '120']
const rotuloMin = (m: string) => (Number(m) >= 60 ? `${Number(m) / 60} ${m === '60' ? 'hora' : 'horas'}` : `${m} minutos`)
const ativo = (d: { status: string; termina_em?: string | null }) => d.status === 'aberta' && !!d.termina_em && Date.parse(d.termina_em) > Date.now()

/** Converte a escolha do formulário no valor para o servidor (undefined = não mexe). */
export function terminaEm(tempo: Tempo, hora: string, agora = Date.now()): string | null | undefined {
  if (tempo === 'manter') return undefined
  if (tempo === 'sem') return null
  if (tempo === 'hora') {
    const [h, m] = hora.split(':').map(Number)
    if (!Number.isInteger(h) || !Number.isInteger(m)) throw new Error('Informe o horário do fim')
    const d = new Date(agora); d.setHours(h, m, 0, 0)
    if (d.getTime() <= agora) throw new Error('Esse horário já passou. Escolha um horário mais tarde.')
    return d.toISOString()
  }
  return new Date(agora + Number(tempo) * 60_000).toISOString()
}

type Form = { id?: string; nome: string; data: string; status: 'aberta' | 'encerrada'; tempo: Tempo; hora: string; atual?: string | null }

/** ADM: abrir, editar, encerrar e excluir dinâmicas; chave Pix da mensagem; vendas do histórico antigo. */
export function Dinamicas({ lista, atual, detalhe, cfg, onMudou, onAbrir }: {
  lista: AcaoDinamica[]; atual: string | null; detalhe: AcaoDetalhe | null; cfg: AcoesConfig | null
  onMudou: (abrir?: string) => void; onAbrir: (id: string) => void
}) {
  const [form, setForm] = useState<Form | null>(null)
  const [pix, setPix] = useState<AcoesConfig | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (cfg) setPix(cfg) }, [cfg])

  async function salvar() {
    if (!form) return
    setBusy(true)
    try {
      const termina_em = form.status === 'aberta' ? terminaEm(form.tempo, form.hora) : undefined
      const id = await api.arremates.saveDinamica({ id: form.id, nome: form.nome, data: form.data, status: form.status, termina_em })
      toast.ok(form.id ? 'Dinâmica atualizada' : 'Dinâmica criada')
      setForm(null); onMudou(form.id ? undefined : id)
    } catch (e) { toast.err(e) } finally { setBusy(false) }
  }
  async function alternar(d: AcaoDinamica) {
    const status = d.status === 'aberta' ? 'encerrada' : 'aberta'
    try { await api.arremates.saveDinamica({ id: d.id, nome: d.nome, data: d.data, status }); toast.ok(status === 'encerrada' ? 'Dinâmica encerrada' : 'Dinâmica reaberta'); onMudou() }
    catch (e) { toast.err(e) }
  }
  async function excluir(d: AcaoDinamica) {
    if (!confirm(`Excluir a dinâmica "${d.nome}"? Só é possível se ela não tiver pedidos.`)) return
    try { await api.arremates.deleteDinamica(d.id); toast.ok('Dinâmica excluída'); onMudou() } catch (e) { toast.err(e) }
  }
  async function salvarPix() {
    if (!pix) return
    setBusy(true)
    try { await api.arremates.salvarConfig(pix); toast.ok('Chave Pix salva'); onMudou() } catch (e) { toast.err(e) } finally { setBusy(false) }
  }

  const antigas = detalhe?.vendas_antigas ?? []
  return (
    <div className="flex flex-col gap-7">
      <Secao id="t-din" titulo="Dinâmicas"
        acao={<Button size="sm" onClick={() => setForm({ nome: '', data: diaSP(Date.now()), status: 'aberta', tempo: 'sem', hora: '' })}><Plus className="size-4" /> Nova</Button>}>
        {lista.length === 0 ? <Card className="py-6 text-center text-sm text-white/50">Nenhuma dinâmica ainda.</Card> : (
          <Card className="overflow-hidden !p-0">
            <ul className="divide-y divide-white/[0.06]">
              {lista.map((d) => (
                <li key={d.id} className={cx('flex items-center gap-2 py-2.5 pl-4 pr-2', d.id === atual && 'bg-gold/[0.06]')}>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onAbrir(d.id)}>
                    <span className="flex items-center gap-2">
                      <span className={cx('size-2 shrink-0 rounded-full', d.status === 'aberta' ? 'bg-emerald-400' : 'bg-white/25')} aria-label={d.status} />
                      <span className="truncate font-medium">{d.nome}</span>
                    </span>
                    <span className="flex items-center gap-1.5 pl-4 text-xs text-white/45">
                      <CalendarDays className="size-3.5" /> {dataBR(d.data)} · {d.pedidos ?? 0} {d.pedidos === 1 ? 'pedido' : 'pedidos'}
                      {(d.linhas ?? 0) > 0 && ` · ${d.linhas} antigas`} · <b className="font-medium text-gold/90">{brl(d.total ?? 0)}</b>
                      {ativo(d) && <span className="flex items-center gap-1 text-cyan-200/80">· <Timer className="size-3.5" aria-hidden /> até {horaDe(d.termina_em!)}</span>}
                    </span>
                  </button>
                  <div className="flex shrink-0">
                    <Button size="sm" variant="ghost" aria-label={`Editar ${d.nome}`} onClick={() => setForm({ id: d.id, nome: d.nome, data: d.data, status: d.status, tempo: ativo(d) ? 'manter' : 'sem', hora: '', atual: ativo(d) ? d.termina_em : null })}><Pencil className="size-4" /></Button>
                    <Button size="sm" variant="ghost" aria-label={d.status === 'aberta' ? `Encerrar ${d.nome}` : `Reabrir ${d.nome}`} title={d.status === 'aberta' ? 'Encerrar' : 'Reabrir'} onClick={() => alternar(d)}>
                      {d.status === 'aberta' ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
                    </Button>
                    {!d.pedidos && !d.linhas && <Button size="sm" variant="ghost" className="text-rose-300" aria-label={`Excluir ${d.nome}`} onClick={() => excluir(d)}><Trash2 className="size-4" /></Button>}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Secao>

      <section aria-labelledby="t-pix">
        <Card className="flex flex-col gap-3">
          <h2 id="t-pix" className="flex items-center gap-2 font-display text-lg"><KeyRound className="size-5 text-cyan-300" /> Pix da mensagem</h2>
          <p className="text-xs text-white/45">Vai no texto que a equipe copia para o privado do cliente.</p>
          {pix && (
            <>
              <Field label="Chave Pix"><Input maxLength={120} value={pix.pix_chave} onChange={(e) => setPix({ ...pix, pix_chave: e.target.value })} /></Field>
              <Field label="Recebedor (opcional)"><Input maxLength={120} value={pix.pix_recebedor} onChange={(e) => setPix({ ...pix, pix_recebedor: e.target.value })} /></Field>
              <Button className="self-start" size="sm" onClick={salvarPix} loading={busy}>Salvar Pix</Button>
            </>
          )}
        </Card>
      </section>

      {antigas.length > 0 && detalhe && (
        <section aria-labelledby="t-hist">
          <Card className="flex flex-col gap-2">
            <h2 id="t-hist" className="flex items-center gap-2 font-display text-lg"><History className="size-5 text-white/50" /> Histórico antigo · {detalhe.dinamica.nome}</h2>
            <p className="text-xs text-white/45">Vendas lançadas por folha, antes do controle de estoque. Só leitura.</p>
            <ul className="divide-y divide-white/5 text-sm">
              {antigas.map((v) => (
                <li key={v.id} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">{v.cliente} · {v.qtd}x {v.produto_nome}</span>
                  <b className="shrink-0">{brl(v.valor)}</b>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <Sheet open={!!form} onClose={() => !busy && setForm(null)} title={form?.id ? 'Editar dinâmica' : 'Nova dinâmica'}>
        {form && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); salvar() }}>
            <Field label="Nome"><Input autoFocus maxLength={80} placeholder="Ex.: Dinâmica de sexta" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></Field>
            <Field label="Data" hint="As vendas entram no dashboard e nas metas por esta data."><Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></Field>
            {form.status === 'aberta' && (
              <Field label="Temporizador" hint="Quando o tempo acaba, a dinâmica é encerrada sozinha e para de aceitar pedidos. A contagem aparece no topo da tela para toda a equipe.">
                <Select value={form.tempo} onChange={(e) => setForm({ ...form, tempo: e.target.value as Tempo })}>
                  {form.atual && <option value="manter">Manter: termina às {horaDe(form.atual)}</option>}
                  <option value="sem">{form.atual ? 'Tirar o temporizador' : 'Sem temporizador'}</option>
                  {MINUTOS.map((m) => <option key={m} value={m}>{form.atual ? 'Recomeçar: ' : ''}{rotuloMin(m)} a partir de agora</option>)}
                  <option value="hora">Até um horário…</option>
                </Select>
              </Field>
            )}
            {form.status === 'aberta' && form.tempo === 'hora' && (
              <Field label="Termina às"><Input type="time" required value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} /></Field>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" className="flex-1" onClick={() => setForm(null)} disabled={busy}>Cancelar</Button>
              <Button type="submit" className="flex-1" loading={busy}>Salvar</Button>
            </div>
          </form>
        )}
      </Sheet>
    </div>
  )
}
