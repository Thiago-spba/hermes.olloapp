import test from "node:test"
import assert from "node:assert/strict"
import {
  gerarAudioVoz, limparEstadoVoz, prepararTextoVoz, dividirTextoVoz,
  pcmParaWav, diagnosticoVozGemini, MODELO_TTS_PADRAO, VOZ_TTS_PADRAO,
  CONCORRENCIA_PEDACOS_VOZ,
} from "./geminiTts.js"

const PCM = Buffer.alloc(4800, 7) // 0,1s de PCM 24kHz 16-bit mono
const respostaAudio = () => ({
  ok: true,
  status: 200,
  json: async () => ({ steps: [{ type: "model_output", content: [{ type: "audio", data: PCM.toString("base64") }] }] }),
})
const ENV = { GEMINI_API_KEY: "chave-de-teste" }

test("gera WAV pelo Gemini TTS com chave no cabeçalho, sem voz do aparelho", async () => {
  limparEstadoVoz()
  let pedido
  const fetchImpl = async (url, opcoes) => { pedido = { url, opcoes }; return respostaAudio() }
  const { wav, cache, modelo, voz } = await gerarAudioVoz("Olá, Thiago. Custa R$ 20.", { usuarioId: "u1", env: ENV, fetchImpl })
  assert.equal(cache, false)
  assert.equal(modelo, MODELO_TTS_PADRAO)
  assert.equal(voz, VOZ_TTS_PADRAO)
  assert.equal(wav.subarray(0, 4).toString(), "RIFF")
  assert.equal(wav.length, 44 + PCM.length)
  assert.match(pedido.url, /v1beta\/interactions$/)
  assert.equal(pedido.opcoes.headers["x-goog-api-key"], "chave-de-teste")
  assert.ok(!pedido.url.includes("chave-de-teste"))
  const corpo = JSON.parse(pedido.opcoes.body)
  assert.equal(corpo.model, MODELO_TTS_PADRAO)
  assert.deepEqual(corpo.generation_config.speech_config, [{ voice: VOZ_TTS_PADRAO }])
  assert.equal(corpo.response_format.mime_type, "audio/l16")
  assert.match(corpo.input[0].content[0].text, /reais 20/)
  assert.match(corpo.input[0].content[0].annotations[0].style, /Brazilian Portuguese/)
})

test("cache por usuário: repetir não chama o provedor; outro usuário gera o dele", async () => {
  limparEstadoVoz()
  let chamadas = 0
  const fetchImpl = async () => { chamadas += 1; return respostaAudio() }
  await gerarAudioVoz("Mesma resposta.", { usuarioId: "u1", env: ENV, fetchImpl })
  const repetido = await gerarAudioVoz("Mesma resposta.", { usuarioId: "u1", env: ENV, fetchImpl })
  assert.equal(repetido.cache, true)
  assert.equal(chamadas, 1)
  await gerarAudioVoz("Mesma resposta.", { usuarioId: "u2", env: ENV, fetchImpl })
  assert.equal(chamadas, 2)
})

test("texto longo em pedaços junta num WAV só", async () => {
  limparEstadoVoz()
  let chamadas = 0
  const fetchImpl = async () => { chamadas += 1; return respostaAudio() }
  const texto = Array.from({ length: 80 }, (_, i) => `Frase número ${i} da explicação da aula.`).join(" ")
  const { wav } = await gerarAudioVoz(texto, { usuarioId: "u1", env: ENV, fetchImpl })
  assert.ok(chamadas > 1)
  assert.equal(wav.length, 44 + PCM.length * chamadas)
  assert.ok(dividirTextoVoz(texto).every((p) => p.length <= 1600))
})

test("sem chave, texto vazio e texto longo falham com código claro sem chamar provedor", async () => {
  limparEstadoVoz()
  const fetchImpl = async () => assert.fail("não devia chamar")
  await assert.rejects(gerarAudioVoz("Oi", { env: {}, fetchImpl }), (e) => e.code === "SEM_CHAVE" && e.status === 503)
  await assert.rejects(gerarAudioVoz("   ", { env: ENV, fetchImpl }), (e) => e.code === "SEM_TEXTO")
  await assert.rejects(gerarAudioVoz("a".repeat(9000), { env: ENV, fetchImpl }), (e) => e.code === "TEXTO_LONGO" && e.status === 413)
})

test("limite do provedor e tempo limite viram códigos claros", async () => {
  limparEstadoVoz()
  await assert.rejects(
    gerarAudioVoz("Oi", { env: ENV, fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({}) }) }),
    (e) => e.code === "LIMITE" && e.status === 429,
  )
  limparEstadoVoz()
  const fetchLento = (url, opcoes) => new Promise((_, reject) => {
    opcoes.signal.addEventListener("abort", () => { const e = new Error("abort"); e.name = "AbortError"; reject(e) })
  })
  await assert.rejects(
    gerarAudioVoz("Oi", { env: ENV, fetchImpl: fetchLento, timeoutMs: 10 }),
    (e) => e.code === "TEMPO_LIMITE" && e.status === 504,
  )
})

test("diagnóstico só nomes sim/não, nunca valor da chave", () => {
  const d = diagnosticoVozGemini({ GEMINI_API_KEY: "segredo", GEMINI_TTS_VOICE: "Kore" })
  assert.equal(d.configurado, true)
  assert.equal(d.voz, "Kore")
  assert.equal(d.variaveis.GEMINI_API_KEY, true)
  assert.ok(!JSON.stringify(d).includes("segredo"))
  assert.equal(diagnosticoVozGemini({}).configurado, false)
})

test("prepara símbolos e monta WAV válido", () => {
  assert.equal(prepararTextoVoz("Custa R$ 20, 50% de 2 × 3 = 6"), "Custa reais 20, 50 por cento de 2 vezes 3 igual a 6")
  const wav = pcmParaWav(PCM)
  assert.equal(wav.readUInt32LE(24), 24000)
  assert.equal(wav.readUInt32LE(40), PCM.length)
})

// Cinco frases de ~900 caracteres: cada uma vira um trecho próprio.
const textoCincoTrechos = () =>
  Array.from({ length: 5 }, (_, i) => `Trecho ${i} ${"palavra ".repeat(110)}fim.`).join(" ")
const indiceDoPedido = (opcoes) => {
  const corpo = JSON.parse(opcoes.body)
  return Number(corpo.input[0].content[0].text.match(/Trecho (\d)/)[1])
}
const respostaAudioDoTrecho = (indice) => {
  const pcm = Buffer.alloc(4800, indice + 1)
  return {
    ok: true,
    status: 200,
    json: async () => ({ steps: [{ type: "model_output", content: [{ type: "audio", data: pcm.toString("base64") }] }] }),
  }
}
const ordemNoWav = (wav, total) =>
  Array.from({ length: total }, (_, i) => wav[44 + i * 4800] - 1)

test("trechos em paralelo com teto de 3, WAV na ordem do texto", async () => {
  limparEstadoVoz()
  assert.equal(CONCORRENCIA_PEDACOS_VOZ, 3)
  assert.equal(dividirTextoVoz(textoCincoTrechos()).length, 5)
  let ativas = 0
  let maxAtivas = 0
  const fetchImpl = async (url, opcoes) => {
    const indice = indiceDoPedido(opcoes)
    ativas += 1
    maxAtivas = Math.max(maxAtivas, ativas)
    // Trechos de trás terminam antes: a ordem do WAV não pode seguir o fim.
    await new Promise((r) => setTimeout(r, (5 - indice) * 10))
    ativas -= 1
    return respostaAudioDoTrecho(indice)
  }
  const { wav } = await gerarAudioVoz(textoCincoTrechos(), { usuarioId: "u1", env: ENV, fetchImpl })
  assert.equal(maxAtivas, 3)
  assert.deepEqual(ordemNoWav(wav, 5), [0, 1, 2, 3, 4])
})

test("limite no paralelo refaz só os trechos que falharam, em série", async () => {
  limparEstadoVoz()
  let chamadas = 0
  let ativas = 0
  let maxAtivasNaSerie = 0
  const fetchImpl = async (url, opcoes) => {
    const indice = indiceDoPedido(opcoes)
    chamadas += 1
    const minhaChamada = chamadas
    ativas += 1
    if (minhaChamada > 5) maxAtivasNaSerie = Math.max(maxAtivasNaSerie, ativas)
    await new Promise((r) => setTimeout(r, 5))
    ativas -= 1
    // Na primeira rodada paralela, dois trechos batem no limite do provedor.
    if (minhaChamada <= 3 && indice !== 0) return { ok: false, status: 429, json: async () => ({}) }
    return respostaAudioDoTrecho(indice)
  }
  const { wav } = await gerarAudioVoz(textoCincoTrechos(), { usuarioId: "u1", env: ENV, fetchImpl })
  assert.equal(chamadas, 7) // 5 em paralelo + 2 refeitos em série
  assert.equal(maxAtivasNaSerie, 1)
  assert.deepEqual(ordemNoWav(wav, 5), [0, 1, 2, 3, 4])
})

test("limite também na série sobe erro LIMITE sem loop", async () => {
  limparEstadoVoz()
  let chamadas = 0
  const fetchImpl = async () => { chamadas += 1; return { ok: false, status: 429, json: async () => ({}) } }
  await assert.rejects(
    gerarAudioVoz(textoCincoTrechos(), { usuarioId: "u1", env: ENV, fetchImpl }),
    (e) => e.code === "LIMITE" && e.status === 429,
  )
  assert.equal(chamadas, 6) // 5 em paralelo + 1 tentativa em série
})
