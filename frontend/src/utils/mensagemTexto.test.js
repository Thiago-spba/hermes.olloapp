import test from "node:test";
import assert from "node:assert/strict";
import { textoDaMensagem } from "./mensagemTexto.js";

test("content string continua igual", () => {
  assert.equal(textoDaMensagem("Resposta normal"), "Resposta normal");
  assert.equal(textoDaMensagem(""), "");
  assert.equal(textoDaMensagem(null), "");
  assert.equal(textoDaMensagem(undefined), "");
});

test("content em array de blocos vira texto (conversa antiga retomada)", () => {
  assert.equal(
    textoDaMensagem([{ type: "text", text: "Resposta em array" }]),
    "Resposta em array",
  );
  assert.equal(textoDaMensagem([{ type: "image" }]), "[imagem]");
});

test("content objeto/outro formato nunca quebra includes/match/replace", () => {
  for (const content of [{ texto: "x" }, { text: "oi" }, 42, true]) {
    const texto = textoDaMensagem(content);
    assert.equal(typeof texto, "string");
    assert.doesNotThrow(() => texto.includes("a") && texto.match(/a/) && texto.replace(/a/g, ""));
  }
  assert.equal(textoDaMensagem({ text: "oi" }), "oi");
});
