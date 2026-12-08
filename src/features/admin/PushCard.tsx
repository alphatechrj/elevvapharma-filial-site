import { Bell, BellOff, Smartphone, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, isDemo } from '../../lib/api'
import { Button, Card, toast } from '../../components/ui'

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

function b64ToBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}
/** No Dashboard o aviso pode ser fechado; fica guardado neste aparelho (em Configurações ele continua aparecendo). */
const CHAVE_OCULTO = 'elevva:aviso-push-oculto'
const lerOculto = () => { try { return localStorage.getItem(CHAVE_OCULTO) === '1' } catch { return false } }

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true

/** Push só para ADM e só no PWA instalado na tela inicial. */
export function PushCard({ compact }: { compact?: boolean }) {
  const [state, setState] = useState<'checking' | 'on' | 'off' | 'unsupported' | 'not-installed' | 'denied'>('checking')
  const [oculto, setOculto] = useState(lerOculto)
  function fechar() {
    try { localStorage.setItem(CHAVE_OCULTO, '1') } catch { /* sem armazenamento: fecha só agora */ }
    setOculto(true)
  }

  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return setState(isStandalone() ? 'unsupported' : 'not-installed')
      if (!isStandalone()) return setState('not-installed')
      if (Notification.permission === 'denied') return setState('denied')
      const reg = await navigator.serviceWorker.ready
      setState((await reg.pushManager.getSubscription()) ? 'on' : 'off')
    })()
  }, [])

  async function enable() {
    try {
      if (isDemo) throw new Error('Push precisa do backend (Convex) configurado (não funciona no modo demonstração)')
      if (!VAPID) throw new Error('Falta VITE_VAPID_PUBLIC_KEY no .env')
      const perm = await Notification.requestPermission()
      if (perm !== 'granted') { setState('denied'); return }
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID) })
      await api.savePushSubscription(sub.toJSON())
      setState('on')
      toast.ok('Notificações ativadas neste aparelho')
    } catch (e) { toast.err(e) }
  }

  if (state === 'checking' || (compact && (state === 'on' || oculto))) return null
  return (
    <Card className="flex items-center gap-3">
      {state === 'on' ? <Bell className="size-6 text-emerald-300" /> : state === 'not-installed' ? <Smartphone className="size-6 text-cyan-300" /> : <BellOff className="size-6 text-amber-300" />}
      <div className="flex-1 text-sm">
        {state === 'on' && 'Notificações ativas neste aparelho.'}
        {state === 'off' && 'Ative as notificações de vendas neste aparelho.'}
        {state === 'denied' && 'Notificações bloqueadas. Libere nas configurações do aparelho.'}
        {state === 'unsupported' && 'Este navegador não suporta push.'}
        {state === 'not-installed' && (
          <>Para receber notificações, <b>instale o app na tela inicial</b>: no iPhone, Safari › Compartilhar › “Adicionar à Tela de Início”. No Android, menu › “Instalar app”. Depois abra pelo ícone.</>
        )}
      </div>
      {state === 'off' && <Button size="sm" onClick={enable}>Ativar</Button>}
      {compact && (
        <button type="button" onClick={fechar} aria-label="Fechar aviso" title="Não mostrar mais aqui (continua em Configurações)"
          className="-mr-1 grid size-9 shrink-0 place-items-center self-start rounded-full text-white/45 hover:bg-white/10 hover:text-white/80">
          <X className="size-4" />
        </button>
      )}
    </Card>
  )
}
