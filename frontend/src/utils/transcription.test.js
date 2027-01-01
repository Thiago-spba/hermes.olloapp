import test from "node:test"
import assert from "node:assert/strict"
import { mergeTranscript } from "./transcription.js"

test("transcricao entra editavel sem apagar texto existente", () => {
  assert.equal(mergeTranscript("Oi", "tudo bem?"), "Oi tudo bem?")
  assert.equal(mergeTranscript("", "  pergunta falada  "), "pergunta falada")
  assert.equal(mergeTranscript("texto", "  "), "texto")
})

import { ehArquivoAudio, erroAudioArquivo, mimeAudioArquivo } from "./transcription.js"

test("anexo de audio reconhece tipo e extensao", () => {
  assert.equal(ehArquivoAudio({ name: "aula.m4a", type: "" }), true)
  assert.equal(mimeAudioArquivo("aula.mp3", ""), "audio/mpeg")
  assert.equal(ehArquivoAudio({ name: "foto.png", type: "image/png" }), false)
  assert.match(erroAudioArquivo({ name: "x.wav", type: "audio/wav", size: 9_000_000 }), /muito grande/)
})
