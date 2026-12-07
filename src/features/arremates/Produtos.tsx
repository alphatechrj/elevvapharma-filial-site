import { ChevronRight, PackagePlus, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { brl, parseBRL, toInputBRL } from '../../lib/format'
import { Button, Card, Field, Input, Select, Sheet, Spinner, cx, toast } from '../../components/ui'
import type { GrupoEntrada, GrupoProduto } from '../../lib/types'
import { dataBR, diaSP } from '../../../convex/lib/regras'
import { Secao, pct } from './pecas'

type FormProduto = { id?: string; nome: string; unidades_por_caixa: string; preco: string; estoque_minimo: string; ativo: boolean }
type FormEntrada = { data: string; produto_id: string; caixas: string; avulsas: string; custo: string }
const int = (t: string) => (t.trim() === '' ? 0 : Number(t))

/** ADM: cadastro de produtos do grupo (preço, mínimo) e registro de compras (custo médio calculado). */
export function Produtos({ produtos, onMudou }: { produtos: GrupoProduto[]; onMudou: () => void }) {
  const [entradas, setEntradas] = useState<GrupoEntrada[] | null>(null)
  const [fp, setFp] = useState<FormProduto | null>(null)
  const [fe, setFe] = useState<FormEntrada | null>(null)
  const [busy, setBusy] = useState(false)
  const carregar = () => api.arremates.listEntradas().then(setEntradas).catch((e) => { toast.err(e); setEntradas([]) })
  useEffect(() => { carregar() }, [])

  async function salvarProduto() {
    if (!fp) return
    setBusy(true)
    try {
      await api.arremates.saveProduto({ id: fp.id, nome: fp.nome, unidades_por_caixa: int(fp.unidades_por_caixa), preco_venda: parseBRL(fp.preco),
        estoque_minimo: int(fp.estoque_minimo), ativo: fp.ativo })
      toast.ok('Produto salvo'); setFp(null); onMudou()
    } catch (e) { toast.err(e) } finally { setBusy(false) }
  }
  async function salvarEntrada() {
    if (!fe) return
    setBusy(true)
    try {
      await api.arremates.registrarEntrada({ data: fe.data, produto_id: fe.produto_id, caixas: int(fe.caixas), unidades_avulsas: int(fe.avulsas), custo_caixa: parseBRL(fe.custo) })
      toast.ok('Entrada registrada'); setFe(null); onMudou(); carregar()
    } catch (e) { toast.err(e) } finally { setBusy(false) }
  }
  async function excluirEntrada(e: GrupoEntrada) {
    if (!confirm(`Excluir a entrada de ${e.unidades} un de ${e.produto_nome} (${dataBR(e.data)})?`)) return
    try { await api.arremates.excluirEntrada(e.id); toast.ok('Entrada excluída'); onMudou(); carregar() } catch (err) { toast.err(err) }
  }

  const prodEntrada = produtos.find((p) => p.id === fe?.produto_id)
  const previa = prodEntrada && fe ? { un: int(fe.caixas) * prodEntrada.unidades_por_caixa + int(fe.avulsas), cu: parseBRL(fe.custo) / prodEntrada.unidades_por_caixa } : null

  return (
    <div className="flex flex-col gap-7">
      <Secao id="t-prod" titulo="Produtos do grupo"
        acao={<Button size="sm" onClick={() => setFp({ nome: '', unidades_por_caixa: '4', preco: '', estoque_minimo: '0', ativo: true })}><Plus className="size-4" /> Produto</Button>}>
        <p className="-mt-1 text-xs text-white/45">Estoque próprio das dinâmicas, separado do estoque do site. Toque para editar.</p>
        {produtos.length === 0 ? <Card className="py-6 text-center text-sm text-white/50">Cadastre o primeiro produto.</Card> : (
          <Card className="overflow-hidden !p-0">
            <ul className="divide-y divide-white/[0.06]">
              {produtos.map((p) => (
                <li key={p.id}>
                  <button type="button" className={cx('flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.03]', !p.ativo && 'opacity-50')}
                    onClick={() => setFp({ id: p.id, nome: p.nome, unidades_por_caixa: String(p.unidades_por_caixa), preco: toInputBRL(p.preco_venda), estoque_minimo: String(p.estoque_minimo), ativo: p.ativo })}>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-medium">{p.nome}</span>
                        {!p.ativo && <span className="shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-[10px] uppercase tracking-wider text-white/50 ring-1 ring-white/10">inativo</span>}
                      </span>
                      <span className="mt-1 grid grid-cols-3 gap-2 text-xs">
                        <span><span className="block text-[10px] uppercase tracking-wider text-white/40">Venda</span><b className="tabular-nums">{brl(p.preco_venda)}</b></span>
                        <span><span className="block text-[10px] uppercase tracking-wider text-white/40">Custo méd.</span><b className="tabular-nums text-white/80">{brl(p.custo_medio ?? 0)}</b></span>
                        <span><span className="block text-[10px] uppercase tracking-wider text-white/40">Lucro/un</span>
                          <b className={cx('tabular-nums', (p.lucro_unidade ?? 0) < 0 ? 'text-rose-300' : 'text-emerald-200')}>{brl(p.lucro_unidade ?? 0)}</b>
                          {p.margem != null && <span className="text-white/40"> {pct(p.margem)}</span>}</span>
                      </span>
                    </span>
                    <span className="w-14 shrink-0 text-right">
                      <span className="block font-display text-xl leading-none tabular-nums">{p.estoque}</span>
                      <span className="text-[10px] uppercase tracking-wider text-white/40">cx {p.unidades_por_caixa}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-white/25" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Secao>

      <Secao id="t-ent" titulo="Entradas (compras)"
        acao={<Button size="sm" disabled={!produtos.some((p) => p.ativo)}
          onClick={() => setFe({ data: diaSP(Date.now()), produto_id: produtos.find((p) => p.ativo)?.id ?? '', caixas: '1', avulsas: '', custo: '' })}>
          <PackagePlus className="size-4" /> Compra
        </Button>}>
        {!entradas ? <Spinner /> : entradas.length === 0 ? <Card className="py-6 text-center text-sm text-white/50">Nenhuma compra registrada.</Card> : (
          <Card className="overflow-hidden !p-0">
            <ul className="divide-y divide-white/[0.06]">
              {entradas.map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-3 pl-4 pr-2">
                  <span className="w-11 shrink-0 text-center">
                    <span className="block font-display text-lg leading-none tabular-nums text-cyan-200">{e.unidades}</span>
                    <span className="text-[10px] uppercase tracking-wider text-white/40">un</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.produto_nome}</span>
                    <span className="block truncate text-xs text-white/50">
                      {dataBR(e.data)} · {e.caixas} cx{e.unidades_avulsas ? ` + ${e.unidades_avulsas} avulsa${e.unidades_avulsas === 1 ? '' : 's'}` : ''} · {brl(e.custo_unitario)}/un
                    </span>
                  </span>
                  <b className="shrink-0 tabular-nums">{brl(e.custo_total)}</b>
                  <button type="button" className="grid size-9 shrink-0 place-items-center rounded-full text-white/35 hover:bg-white/10 hover:text-rose-300" aria-label={`Excluir entrada de ${e.produto_nome}`} onClick={() => excluirEntrada(e)}>
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Secao>

      <Sheet open={!!fp} onClose={() => !busy && setFp(null)} title={fp?.id ? 'Editar produto' : 'Novo produto'}>
        {fp && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); salvarProduto() }}>
            <Field label="Nome"><Input autoFocus maxLength={120} value={fp.nome} onChange={(e) => setFp({ ...fp, nome: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Preço de venda (un)" hint="Mudar o preço não altera pedidos já lançados."><Input inputMode="decimal" placeholder="80,00" value={fp.preco} onChange={(e) => setFp({ ...fp, preco: e.target.value })} /></Field>
              <Field label="Unidades por caixa"><Input inputMode="numeric" value={fp.unidades_por_caixa} onChange={(e) => setFp({ ...fp, unidades_por_caixa: e.target.value.replace(/\D/g, '') })} /></Field>
            </div>
            <Field label="Estoque mínimo" hint="Abaixo disso o produto aparece em destaque no Estoque."><Input inputMode="numeric" value={fp.estoque_minimo} onChange={(e) => setFp({ ...fp, estoque_minimo: e.target.value.replace(/\D/g, '') })} /></Field>
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-cyan-400" checked={fp.ativo} onChange={(e) => setFp({ ...fp, ativo: e.target.checked })} /> Ativo (aparece para lançar pedidos)</label>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" className="flex-1" onClick={() => setFp(null)} disabled={busy}>Cancelar</Button>
              <Button type="submit" className="flex-1" loading={busy}>Salvar</Button>
            </div>
          </form>
        )}
      </Sheet>

      <Sheet open={!!fe} onClose={() => !busy && setFe(null)} title="Registrar compra">
        {fe && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); salvarEntrada() }}>
            <Field label="Produto">
              <Select value={fe.produto_id} onChange={(e) => setFe({ ...fe, produto_id: e.target.value })}>
                {produtos.filter((p) => p.ativo).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </Select>
            </Field>
            <Field label="Data"><Input type="date" value={fe.data} onChange={(e) => setFe({ ...fe, data: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Caixas"><Input inputMode="numeric" value={fe.caixas} onChange={(e) => setFe({ ...fe, caixas: e.target.value.replace(/\D/g, '') })} /></Field>
              <Field label="Unidades avulsas" hint="Caixa aberta ou estoque inicial."><Input inputMode="numeric" placeholder="0" value={fe.avulsas} onChange={(e) => setFe({ ...fe, avulsas: e.target.value.replace(/\D/g, '') })} /></Field>
            </div>
            <Field label="Custo da caixa"><Input inputMode="decimal" placeholder="200,00" value={fe.custo} onChange={(e) => setFe({ ...fe, custo: e.target.value })} /></Field>
            {previa && previa.un > 0 && Number.isFinite(previa.cu) && (
              <p className="rounded-xl bg-gold/[0.07] p-3 text-sm text-white/75 ring-1 ring-gold/25">
                Entram <b className="text-white">{previa.un} un</b> · <b className="text-white">{brl(previa.cu)}</b> por unidade · total <b className="text-gold">{brl(previa.un * previa.cu)}</b>
              </p>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" className="flex-1" onClick={() => setFe(null)} disabled={busy}>Cancelar</Button>
              <Button type="submit" className="flex-1" loading={busy}>Registrar</Button>
            </div>
          </form>
        )}
      </Sheet>
    </div>
  )
}
