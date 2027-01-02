import test from "node:test"
import assert from "node:assert/strict"
import { audioExtensionForMime } from "./whisper.js"

test("WAV nao e enviado ao Whisper com extensao WebM", () => {
  assert.equal(audioExtensionForMime("audio/wav"), "wav")
  assert.equal(audioExtensionForMime("audio/webm;codecs=opus"), "webm")
  assert.equal(audioExtensionForMime("audio/mp4"), "m4a")
})

import { transcribeAudio, wavSilencioso } from "./whisper.js"

const wav = (amplitude) => {
  const amostras = 16000
  const buf = Buffer.alloc(44 + amostras * 2)
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + amostras * 2, 4); buf.write("WAVE", 8)
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(16000, 24); buf.writeUInt32LE(32000, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34)
  buf.write("data", 36); buf.writeUInt32LE(amostras * 2, 40)
  for (let i = 0; i < amostras; i++) buf.writeInt16LE(Math.round(amplitude * 32767 * Math.sin(i / 10)), 44 + i * 2)
  return buf
}

test("WAV mudo e detectado antes de gastar cota", async () => {
  assert.equal(wavSilencioso(wav(0)), true)
  assert.equal(wavSilencioso(wav(0.3)), false)
  await assert.rejects(
    transcribeAudio(wav(0).toString("base64"), "audio/wav", { apiKey: "teste", fetchImpl: async () => { throw new Error("nao deveria chamar") } }),
    (e) => e.code === "SEM_FALA"
  )
})

test("falha do modelo rapido tenta o modelo completo", async () => {
  const modelos = []
  const fetchImpl = async (_url, opts) => {
    const corpo = opts.body.toString("latin1")
    modelos.push(corpo.includes("whisper-large-v3-turbo") ? "turbo" : "completo")
    if (modelos.length === 1) return { ok: false, status: 500, json: async () => ({}) }
    return { ok: true, status: 200, json: async () => ({ text: "  pergunta transcrita  " }) }
  }
  const texto = await transcribeAudio(wav(0.3).toString("base64"), "audio/wav", { apiKey: "teste", fetchImpl })
  assert.equal(texto, "pergunta transcrita")
  assert.deepEqual(modelos, ["turbo", "completo"])
})

test("limite do provedor vira codigo claro sem vazar corpo", async () => {
  const fetchImpl = async () => ({ ok: false, status: 429, json: async () => ({}) })
  await assert.rejects(
    transcribeAudio(wav(0.3).toString("base64"), "audio/wav", { apiKey: "teste", fetchImpl }),
    (e) => e.code === "LIMITE" && !/teste/.test(e.message)
  )
})

test("sem chave e audio vazio nao chamam provedor", async () => {
  await assert.rejects(transcribeAudio(wav(0.3).toString("base64"), "audio/wav", { apiKey: "" }), (e) => e.code === "SEM_CHAVE")
  await assert.rejects(transcribeAudio("", "audio/wav", { apiKey: "teste" }), (e) => e.code === "AUDIO_VAZIO")
})
