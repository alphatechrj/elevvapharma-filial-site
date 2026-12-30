import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { alturaApp } from './lib/alturaApp'
import App from './App'
// fontes servidas pelo próprio site (antes vinham do Google Fonts e atrasavam a primeira pintura)
import '@fontsource/cinzel/latin-500.css'
import '@fontsource/cinzel/latin-600.css'
import '@fontsource/cinzel/latin-700.css'
import '@fontsource/cinzel/latin-800.css'
import '@fontsource/montserrat/latin-400.css'
import '@fontsource/montserrat/latin-500.css'
import '@fontsource/montserrat/latin-600.css'
import '@fontsource/montserrat/latin-700.css'
import './index.css'

// Depois de uma publicação, quem estava com a página aberta pode pedir um arquivo de tela que não existe mais
// (o nome muda a cada versão). Em vez de mostrar "Algo deu errado", recarrega a página uma vez para pegar a versão nova.
window.addEventListener('vite:preloadError', (e) => {
  const CHAVE = 'elevva:recarregou-versao'
  const ultima = Number(sessionStorage.getItem(CHAVE) ?? 0)
  if (Date.now() - ultima < 30_000) return   // já recarregou agora há pouco: deixa a tela de erro aparecer (evita laço)
  sessionStorage.setItem(CHAVE, String(Date.now()))
  e.preventDefault()
  location.reload()
})

// Atualização automática: quando sai versão nova no site, o app recarrega sozinho (uma vez)
// e procura novidades sempre que volta a ficar visível na tela.
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return
    reloading = true
    location.reload()
  })
  const check = () => navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {})
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
  setInterval(check, 5 * 60_000)
}

// App instalado no iPhone: ao abrir, o iOS às vezes calcula a altura da tela errado e sobra uma faixa vazia
// até a pessoa arrastar. Aqui a página volta ao topo e recalcula o tamanho sozinha logo depois de abrir.
const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
if (standalone) {
  const medir = () => document.documentElement.style.setProperty('--app-h', `${alturaApp({
    innerWidth: window.innerWidth, innerHeight: window.innerHeight, screenWidth: screen.width, screenHeight: screen.height,
    iphone: (navigator as any).standalone === true, // só o iOS tem esta propriedade
  })}px`)
  // só na abertura volta ao topo (ao voltar de outro app, mantém onde a pessoa estava)
  let abriuEm = Date.now()
  const ajustar = () => { medir(); if (Date.now() - abriuEm < 1500 && window.scrollY !== 0) window.scrollTo(0, 0) }
  const aoAbrir = () => { abriuEm = Date.now(); [0, 120, 400, 900].forEach((ms) => setTimeout(ajustar, ms)) }
  window.addEventListener('load', aoAbrir)
  window.addEventListener('pageshow', (e) => { if (!e.persisted) aoAbrir(); else medir() })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') [0, 300].forEach((ms) => setTimeout(medir, ms)) })
  window.addEventListener('resize', medir)
  window.addEventListener('orientationchange', () => setTimeout(medir, 300))
  aoAbrir()
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
