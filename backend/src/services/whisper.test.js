import test from "node:test"
import assert from "node:assert/strict"
import { audioExtensionForMime } from "./whisper.js"

test("WAV nao e enviado ao Whisper com extensao WebM", () => {
  assert.equal(audioExtensionForMime("audio/wav"), "wav")
  assert.equal(audioExtensionForMime("audio/webm;codecs=opus"), "webm")
  assert.equal(audioExtensionForMime("audio/mp4"), "m4a")
})
