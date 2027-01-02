import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Guarda da abertura Órbita Veloz e da volta ao app:
// - abertura com animação leve (inline, sem requisição) por pelo
//   menos 3 segundos, com o app carregando por trás;
// - sair para outro app e voltar mantém a mesma página: nada procura
//   atualização ao voltar/reconectar e nada recarrega a tela aberta;
// - versão nova entra na abertura seguinte, sem apagar login/dados;
// - ações da resposta só com ícones, nome da IA e hora continuam.

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), 'utf8')
const sw = ler('../../public/sw.js')
const main = ler('../main.jsx')
const header = ler('../components/Header.jsx')
const chat = ler('../components/ChatMessage.jsx')
const indice = ler('../../index.html')
const firebase = JSON.parse(ler('../../firebase.json'))
const app = ler('../App.jsx')
const manifesto = JSON.parse(ler('../../public/site.webmanifest'))

test('menu não tem mais os títulos Mais', () => {
  assert.equal(header.includes('••• Mais'), false)
  assert.equal(header.includes('Mais: texto, voz e tela'), false)
})

test('abertura Órbita Veloz inline, leve e por pelo menos 3 segundos', () => {
  assert.match(indice, /id="hermes-abertura"/)
  assert.match(indice, /hermes-orbita/)
  assert.match(indice, /Preparando tudo para você/)
  // sem imagem externa na abertura: só CSS/SVG inline
  const abertura = indice.slice(indice.indexOf('hermes-abertura'))
  assert.equal(/<img|https?:\/\//.test(abertura), false)
  assert.match(main, /tempoRestanteAbertura\(window\.__hermesAberturaInicio\)/)
  assert.match(ler('./reabertura.js'), /TEMPO_MINIMO_ABERTURA_MS = 3000/)
})

test('voltar de outro app mantém a mesma página, sem atualizar nem recarregar', () => {
  // busca de atualização só ao abrir: sem voltar/reconectar
  assert.equal(main.includes('visibilitychange'), false)
  assert.equal(main.includes('"online"'), false)
  assert.equal(main.includes('location.reload'), false)
  assert.equal(main.includes('controllerchange'), false)
  assert.match(main, /updateViaCache: "none"/)
  // service worker nunca navega/recarrega a tela aberta
  assert.equal(sw.includes('cliente.navigate'), false)
  assert.equal(sw.includes('hermes-nova-versao'), false)
  assert.match(sw, /hermes-ai-v9-so-orbita/)
  // só Cache Storage é trocado: nada de apagar login/dados guardados
  assert.equal(sw.includes('localStorage.'), false)
  assert.equal(sw.includes('indexedDB.'), false)
  assert.equal(sw.includes('deleteDatabase'), false)
})

test('ações da resposta só com ícones, nome e hora continuam', () => {
  for (const rotulo of ['📋 Copiar', '🔊 Ouvir', '📄 PDF', '⏹ Parar', 'Gerando voz...']) {
    assert.equal(chat.includes(rotulo), false, rotulo)
  }
  assert.match(chat, /aria-label=\{copiedMsg \? "Resposta copiada" : "Copiar resposta"\}/)
  assert.match(chat, /"Ouvir resposta"/)
  assert.match(chat, /aria-label="Baixar PDF"/)
  assert.match(chat, /message\.time/)
  assert.match(chat, /MODELS_LABEL\[message\.modelKey\]/)
  // alvo de toque grande, lado a lado
  assert.match(chat, /width: "58px"/)
  assert.match(chat, /height: "54px"/)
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

test('só a Órbita Veloz na abertura: sem logotipo, sem </> antigo, sem outro loading', () => {
  // nenhum loading antigo no app
  assert.equal(app.includes('LoadingScreen'), false)
  assert.equal(app.includes('Inicializando HERMES'), false)
  assert.equal(app.includes('codeAnimation'), false)
  assert.equal(app.includes('&lt;'), false)
  // Órbita espera os 3 segundos E o app pronto (login resolvido)
  assert.match(main, /hermes-pronto/)
  assert.match(app, /window\.__hermesPronto = true/)
  assert.match(main, /if \(!tempoMinimoPassou \|\| !appPronto\) return/)
})

test('manifest/splash PWA do Hermes, sem globo do Chrome', () => {
  assert.equal(manifesto.id, '/')
  assert.equal(manifesto.name, 'Hermes')
  assert.equal(manifesto.short_name, 'Hermes')
  assert.equal(manifesto.display, 'standalone')
  assert.equal(manifesto.start_url, '/')
  assert.equal(manifesto.scope, '/')
  // splash nativo na mesma cor da Órbita Veloz
  assert.equal(manifesto.background_color, '#062f3a')
  assert.equal(manifesto.theme_color, '#062f3a')
  const tamanhos = manifesto.icons.map((i) => i.sizes)
  assert.ok(tamanhos.includes('192x192'))
  assert.ok(tamanhos.includes('512x512'))
  assert.ok(manifesto.icons.some((i) => i.purpose === 'maskable'))
  assert.ok(manifesto.icons.every((i) => i.src.startsWith('/')))
  // favicon da Órbita no HTML, sem depender do ícone genérico do navegador
  assert.match(indice, /rel="icon" type="image\/svg\+xml" href="\/hermes-orbita\.svg"/)
  assert.match(indice, /rel="manifest" href="\/site\.webmanifest"/)
})
