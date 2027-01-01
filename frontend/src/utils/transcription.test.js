import test from "node:test"
import assert from "node:assert/strict"
import { mergeTranscript } from "./transcription.js"

test("transcricao entra editavel sem apagar texto existente", () => {
  assert.equal(mergeTranscript("Oi", "tudo bem?"), "Oi tudo bem?")
  assert.equal(mergeTranscript("", "  pergunta falada  "), "pergunta falada")
  assert.equal(mergeTranscript("texto", "  "), "texto")
})
