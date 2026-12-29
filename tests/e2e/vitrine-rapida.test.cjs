// Teste de navegador (Playwright), modo demonstração: os produtos aparecem rápido na abertura, no celular em 4G.
// Mede, com a rede limitada (4G lenta), quanto tempo leva até o 1º produto e a medalha estarem visíveis. Veja tests/e2e/README.md.
const E2E_OUT = (process.env.E2E_OUT || require('os').tmpdir() + '/elevva-e2e') + '/'; require('fs').mkdirSync(E2E_OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://127.0.0.1:5199'
const { chromium, devices } = require('playwright')
const R = []; const ok = (n, c, x = '') => R.push([c ? 'OK ' : 'FALHA', n, x])
const LIMITE_MS = Number(process.env.VITRINE_LIMITE_MS || 3000)

async function medir(br) {
  const c = await br.newContext({ ...devices['iPhone 13'], locale: 'pt-BR' }); const p = await c.newPage()
  const cdp = await c.newCDPSession(p)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })   // cada rodada como primeira visita
  // 4G lenta: 1,6 Mbit/s, 150 ms de latência
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 })
  const bytes = {}; p.on('response', async (r) => { if (/\.(png|webp)$/.test(r.url())) { try { bytes[r.url().replace(B, '')] = (await r.body()).length } catch {} } })
  const t0 = Date.now()
  await p.goto(B + '/', { waitUntil: 'commit' })
  const medalha = p.locator('#catalogo img[src="/medalha-1.webp"]')
  await medalha.waitFor({ state: 'attached', timeout: 20000 })
  await p.waitForFunction(() => {
    const i = document.querySelector('#catalogo img[src="/medalha-1.webp"]')
    if (!i || !i.complete || !i.naturalWidth) return false
    for (let e = i; e; e = e.parentElement) if (Number(getComputedStyle(e).opacity) < 0.99) return false
    return true
  }, null, { timeout: 20000, polling: 30 })
  const ms = Date.now() - t0
  const src = await medalha.getAttribute('src')
  await p.screenshot({ path: E2E_OUT + 'vitrine-inicio.png' })
  await c.close()
  return { ms, src, bytes }
}

;(async () => {
  const br = await chromium.launch()
  try {
    // 3 medidas, vale a mediana (a rede simulada varia entre rodadas)
    const ms = []
    let m
    for (let i = 0; i < 3; i++) { m = await medir(br); ms.push(m.ms) }
    m.ms = ms.sort((a, b) => a - b)[1]
    const peso = m.bytes[m.src] ?? null
    console.log('MEDIDA', JSON.stringify({ ...m, rodadas: ms }))
    ok('vitrine visível em até ' + LIMITE_MS + ' ms na 4G lenta', m.ms <= LIMITE_MS, m.ms + ' ms')
    ok('medalha com menos de 40 KB', peso !== null && peso < 40_000, String(peso))
  } catch (e) { console.log('ERRO', e.message) }
  await br.close()
  for (const [s, n, x] of R) console.log(s, n, x ? '— ' + x : '')
  const f = R.filter((r) => r[0] === 'FALHA').length
  console.log(`TOTAL ${R.length - f}/${R.length}`)
  process.exit(f ? 1 : 0)
})()
