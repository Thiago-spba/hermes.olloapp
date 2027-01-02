import test from "node:test";
import assert from "node:assert/strict";
import { modoHumanizarValido, textoHumanizar } from "./humanizar.js";

test("migra liga/desliga antigo para gratuito", () => {
  assert.equal(modoHumanizarValido(null, "1"), "free");
  assert.equal(modoHumanizarValido(null, "0"), "off");
  assert.equal(modoHumanizarValido("same", "0"), "same");
  assert.equal(modoHumanizarValido("x", null), "off");
});

test("texto explica custo e privacidade de cada modo", () => {
  assert.match(textoHumanizar("same", "thiago-doutor"), /mesma IA/);
  assert.match(textoHumanizar("same", "thiago-doutor"), /crédito/);
  assert.match(textoHumanizar("free", "thiago-doutor"), /mesmo se a IA escolhida for paga/);
  assert.match(textoHumanizar("same", "thiago-quebra-galho"), /desligado/);
});
