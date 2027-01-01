import test from "node:test";
import assert from "node:assert/strict";
import { ACEITAR_ANEXOS, tipoAnexo } from "./anexos.js";

test("anexar arquivo aceita audio por MIME e por extensao sem MIME", () => {
  assert.equal(tipoAnexo({ name: "fala.mp3", type: "audio/mpeg" }), "audio/mpeg");
  assert.equal(tipoAnexo({ name: "fala.m4a", type: "" }), "audio/mp4");
  assert.equal(tipoAnexo({ name: "fala.wav", type: "application/octet-stream" }), "audio/wav");
  assert.match(ACEITAR_ANEXOS, /audio\/\*/);
  assert.match(ACEITAR_ANEXOS, /\.mp3/);
});
