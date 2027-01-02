import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Guarda da atualização do PWA: o menu antigo (títulos "••• Mais")
// ficou preso no aparelho do Thiago mesmo após publicar e limpar o
// cache, porque o sw.js não mudou entre publicações, a busca de
// atualização tinha trava de 6 horas e só rodava ao voltar à tela, e
// o HTML guardado antigo era mostrado sem avisar a tela.

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), 'utf8')
const sw = ler('../../public/sw.js')
const main = ler('../main.jsx')
const header = ler('../components/Header.jsx')
const firebase = JSON.parse(ler('../../firebase.json'))

test('menu não tem mais os títulos Mais', () => {
  assert.equal(header.includes('••• Mais'), false)
  assert.equal(header.includes('Mais: texto, voz e tela'), false)
})

test('service worker ativa já e força a versão nova sem apagar dados', () => {
  assert.match(sw, /hermes-ai-v7/)
  assert.match(sw, /skipWaiting\(\)/)
  assert.match(sw, /clients\.claim\(\)/)
  assert.match(sw, /cliente\.navigate/)
  // Só Cache Storage é trocado: nada de apagar login/dados guardados.
  assert.equal(sw.includes('localStorage.'), false)
  assert.equal(sw.includes('indexedDB.'), false)
  assert.equal(sw.includes('deleteDatabase'), false)
})

test('publicação só de JavaScript também entra (HTML novo avisa a tela)', () => {
  assert.match(sw, /cache: 'no-store'/)
  assert.match(sw, /hermes-nova-versao/)
  assert.match(main, /hermes-nova-versao/)
  assert.match(main, /controllerchange/)
  assert.match(main, /updateViaCache: "none"/)
  // Procura atualização ao abrir, não só ao voltar para a tela.
  assert.match(main, /procurarAtualizacao\(\);\s*\n\s*document\.addEventListener\("visibilitychange"/)
})

test('Firebase não guarda HTML nem sw.js em cache HTTP', () => {
  const cabecalhos = Object.fromEntries(
    firebase.hosting.headers.map((h) => [h.source, h.headers[0].value]),
  )
  assert.match(cabecalhos['/sw.js'], /no-store/)
  assert.match(cabecalhos['/index.html'], /no-store/)
  assert.match(cabecalhos['/'], /no-store/)
  assert.match(cabecalhos['/assets/**'], /immutable/)
})
