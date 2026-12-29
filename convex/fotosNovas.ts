/**
 * TEMPORÁRIO: troca das fotos do catálogo pelo fundo padrão (roxo com a logo). Apagar depois da troca, junto com o cron
 * 'fotos-novas' e a pasta public/fotos-novas. Só mexe em foto cujo arquivo está na lista abaixo: foto trocada no painel fica como está.
 */
import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { internalAction, internalMutation, internalQuery } from './_generated/server'

const ORIGEM = 'https://elevvapharma.site/fotos-novas/'
/** arquivo antigo (fim da URL) -> foto nova */
export const TROCAS: Record<string, string> = {
  '57715fd6-54c2-4944-aba9-d9c57ee962a0': 'tg-1-ampola-de-15-mg',
  '055a545c-3eac-4425-8434-30ce95c3d214': 'lipoless-1-ampola-de-15-mg',
  'a206d19a-6a6d-47c8-97e4-7fac896a5f67': 'gluconex-1-ampola-de-15-mg',
  '070348f0-4bec-4b6c-a6c4-537a0ac62b72': 'lipoland-1-ampola-de-15-mg',
  '0f189319-785e-4b38-9c8f-99f6655799d3': 'tirzedral-1-ampola-de-15-mg',
  '9fff4227-5c03-43ec-aa5e-6d892acd42fc': 'tirzec-1-ampola-de-15-mg',
  '12f41c43-114a-412d-bb71-7149e3d34b5f': 'tirzec-4-ampolas-de-15-mg',
  '19fb83c4-f804-47eb-97e9-a3cdd3c419de': 'tg-4-ampolas-de-15-mg',
  'b3640e62-efd7-4efc-8b9a-adae291c1f2b': 'lipoless-4-ampolas-de-15-mg',
  '5167f37b-965f-4f08-a8d4-39653e8ca634': 'lipoland-4-ampolas-de-15-mg',
  '106e5346-b500-446e-ad0f-1412be3b0e24': 'gluconex-4-ampolas-de-15-mg',
  'ce9c9deb-a6af-4b27-bdae-3acb6bc5c4bd': 'tirzepatida-caixa-com-4-ampolas',
  '4decd02e-4da2-43b9-82fd-f658505c7cc3': 'r-t-4-ampolas-de-120mg',
  'fa9c2d8f-d526-4f66-873e-55bb7ef6c138': 'tz-gold',
  '6e0b160f-c122-44b1-9418-e733c6eb9fb4': 'tirzedral-4-ampolas-de-15-mg',
  '1e6fc9e2-8b0a-4a17-97d3-29eb9038a825': 'slimexx-4-ampolas-de-15-mg',
  'bdf9ceb4-f9f9-4992-a3f7-0f72acaa8321': 'glow-ghk-cu',
  'a73967fe-67f4-4e7a-ba21-98ba23f2d248': 'retatrutide-40mg',
  '7491f4e3-9925-4ea9-b944-623c3e9b9775': '1-ampola-de-120mg',
  'ad58bbf6-350d-46b3-8297-a9ed776a4cae': 'klow',
  'c75b58b7-64c9-4677-9184-6da53d15bf7e': 'dianabol-landerlan',
  '7071a0b1-0186-465d-bb8b-b190cd517335': 'oxandrolona-landerlan',
  '55c34ce4-dbd7-4955-961d-e2c2759b0a73': 'tesamorelin-20mg',
  '66d16a7e-8cc8-4813-b2a8-b5c8b6105fd6': 'botox',
  'd4fe7647-4d5f-407c-a28f-7420b48cea2f': 'deca-landerlan',
  'a1b2f1ef-2a99-4292-a311-1b8f915a8dbd': 'durateston-landerlan',
  'f6572f67-8b62-476b-a450-3fe2424fc53d': 'enantato-de-testosterona',
  'a5ee6bc2-0d8c-45fc-a3fb-5ba56db8f0fc': 'hemogenin',
  '99558fc5-ed8a-4377-828f-1ec9a303acfe': 'tz-gold-1-ampola-de-15-mg',
  '38cc55c0-c16c-48f6-a7eb-627b4e92d9e5': 'slimexx-1-ampola-de-15-mg',
  '50959dca-3812-446e-a2d9-24fc17e9ffec': 't-g-15mg',
}
const nova = (url: string) => TROCAS[url.split('/').pop() ?? '']

export const pendentes = internalQuery({
  args: {},
  handler: async (ctx) => (await ctx.db.query('product_images').collect()).filter((f) => nova(f.url)).map((f) => ({ id: f._id, url: f.url, foto: nova(f.url) })),
})

/** Troca o arquivo da foto; o antigo não é apagado aqui (páginas já abertas ainda podem usá-lo). */
export const trocar = internalMutation({
  args: { id: v.id('product_images'), urlAntiga: v.string(), storageId: v.id('_storage') },
  handler: async (ctx, a) => {
    const f = await ctx.db.get(a.id)
    const url = await ctx.storage.getUrl(a.storageId)
    if (!f || f.url !== a.urlAntiga || !url) return false
    await ctx.db.patch(f._id, { url, storage_id: a.storageId, storage_path: null })
    return true
  },
})

export const executar = internalAction({
  args: {},
  handler: async (ctx): Promise<number> => {
    const lista: { id: Id<'product_images'>; url: string; foto: string }[] = await ctx.runQuery(internal.fotosNovas.pendentes, {})
    let trocadas = 0
    for (const f of lista) {
      const r = await fetch(`${ORIGEM}${f.foto}.jpg`)
      // enquanto o site novo não está no ar, o endereço devolve a página inicial: tenta de novo na próxima rodada
      if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('image/jpeg')) continue
      const arquivo = await r.blob()
      if (arquivo.size < 20_000) continue
      const storageId = await ctx.storage.store(arquivo)
      if (await ctx.runMutation(internal.fotosNovas.trocar, { id: f.id, urlAntiga: f.url, storageId })) trocadas++
      else await ctx.storage.delete(storageId)
    }
    if (lista.length) console.log(`fotos novas: ${trocadas} de ${lista.length}`)
    return trocadas
  },
})
