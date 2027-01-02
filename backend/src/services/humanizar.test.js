import test from "node:test";
import assert from "node:assert/strict";
import { tentativasHumanizar, normalizeStyle } from "./ollama.js";

test("modo gratis mantem Groq e Mistral", () => {
  assert.deepEqual(
    tentativasHumanizar("free", "thiago-doutor").map((t) => t.provider),
    ["groq", "mistral"]
  );
});

test("mesma IA paga usa Anthropic e nunca cai para gratis", () => {
  for (const key of ["thiago-doutor", "thiago-especialista", "thiago-supremo"]) {
    const tentativas = tentativasHumanizar("same", key);
    assert.equal(tentativas.length, 1);
    assert.equal(tentativas[0].provider, "anthropic");
  }
});

test("mesma IA gratuita usa o proprio provedor sem custo pago", () => {
  assert.equal(tentativasHumanizar("same", "thiago-jr")[0].provider, "groq");
  assert.equal(tentativasHumanizar("same", "thiago-analiza")[0].provider, "cohere");
  assert.deepEqual(tentativasHumanizar("same", "thiago-quebra-galho"), []);
});

test("texto curto nao chama provedor e volta original", async () => {
  let saida = "";
  for await (const token of normalizeStyle("curto", { mode: "same", modelKey: "thiago-doutor" })) saida += token;
  assert.equal(saida, "curto");
});
