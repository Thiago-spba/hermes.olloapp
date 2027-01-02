import test from "node:test"
import assert from "node:assert/strict"
import { mergeTranscript } from "./transcription.js"

test("transcricao entra editavel sem apagar texto existente", () => {
  assert.equal(mergeTranscript("Oi", "tudo bem?"), "Oi tudo bem?")
  assert.equal(mergeTranscript("", "  pergunta falada  "), "pergunta falada")
  assert.equal(mergeTranscript("texto", "  "), "texto")
})

import { deveUsarReconhecimentoNavegador, ehArquivoAudio, erroAudioArquivo, mensagemErroTranscricao, mimeAudioArquivo, podeEnviarAudio } from "./transcription.js"

test("anexo de audio reconhece tipo e extensao", () => {
  assert.equal(ehArquivoAudio({ name: "aula.m4a", type: "" }), true)
  assert.equal(mimeAudioArquivo("aula.mp3", ""), "audio/mpeg")
  assert.equal(ehArquivoAudio({ name: "foto.png", type: "image/png" }), false)
  assert.match(erroAudioArquivo({ name: "x.wav", type: "audio/wav", size: 9_000_000 }), /muito grande/)
})


test("celular nao usa reconhecimento do navegador junto do gravador", () => {
  assert.equal(deveUsarReconhecimentoNavegador("Mozilla/5.0 (Linux; Android 14; moto g04s)", true), false)
  assert.equal(deveUsarReconhecimentoNavegador("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)", true), false)
  assert.equal(deveUsarReconhecimentoNavegador("Mozilla/5.0 (Windows NT 10.0) Chrome/140", true), true)
  assert.equal(deveUsarReconhecimentoNavegador("Mozilla/5.0 (Windows NT 10.0)", false), false)
})

test("erro de transcricao vira mensagem clara por causa", () => {
  assert.match(mensagemErroTranscricao({ code: "SEM_FALA" }), /Não ouvi fala/)
  assert.match(mensagemErroTranscricao({ status: 429 }), /limite/)
  assert.match(mensagemErroTranscricao(new Error("rede")), /Transcrever de novo/)
})

test("audio sem transcricao nao e enviado vazio", () => {
  assert.equal(podeEnviarAudio("", { transcriptionFailed: true }), false)
  assert.equal(podeEnviarAudio("contexto", { transcriptionFailed: true }), true)
  assert.equal(podeEnviarAudio("", { transcriptionFailed: false }), true)
  assert.equal(podeEnviarAudio("oi", null), true)
})
