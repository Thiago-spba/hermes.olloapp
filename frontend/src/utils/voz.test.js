import test from "node:test";
import assert from "node:assert/strict";
import { dividirParaFala, escolherVozPtBr, falarTexto, mensagemErroVoz, prepararParaFala, VELOCIDADE_FALA, TOM_FALA } from "./voz.js";

test("divide texto longo em pedaços curtos sem perder conteúdo", () => {
  const texto = Array.from({ length: 30 }, (_, i) => `Frase número ${i} sobre a aula de matemática.`).join(" ");
  const pedacos = dividirParaFala(texto);
  assert.ok(pedacos.length > 3);
  assert.ok(pedacos.every((p) => p.length <= 140));
  assert.match(pedacos.join(" "), /Frase número 29/);
  assert.deepEqual(dividirParaFala("   "), []);
});

test("escolhe pt-BR mais natural (Google), nunca pt-PT", () => {
  const portugal = { name: "Português de Portugal", lang: "pt-PT", localService: true };
  const rede = { name: "Google português do Brasil", lang: "pt-BR", localService: false };
  const local = { name: "Voz do aparelho", lang: "pt_BR", localService: true };
  assert.equal(escolherVozPtBr([portugal, local, rede]), rede);
  assert.equal(escolherVozPtBr([portugal, local]), local);
  assert.equal(escolherVozPtBr([portugal]), null);
  assert.equal(escolherVozPtBr([]), null);
});

test("prepara símbolos para a voz ler como palavras", () => {
  assert.equal(prepararParaFala("Custa R$ 20, 50% de 2 × 3 = 6"), "Custa reais 20, 50 por cento de 2 vezes 3 igual a 6");
  assert.deepEqual(dividirParaFala("Primeira frase. Segunda frase!"), ["Primeira frase.", "Segunda frase!"]);
});

class UtteranceFake { constructor(texto) { this.texto = texto; } }
const vozLocal = { name: "Local", lang: "pt-BR", localService: true };

test("fala em fila de pedaços com voz pt-BR", () => {
  const faladas = [];
  const synth = { speaking: false, pending: false, getVoices: () => [vozLocal], speak: (u) => faladas.push(u), cancel: () => {} };
  const r = falarTexto("Olá, Thiago. ".repeat(30), { synth, Utterance: UtteranceFake });
  assert.equal(r.ok, true);
  assert.ok(faladas.length > 1);
  assert.ok(faladas.every((u) => u.voice === vozLocal && u.lang === "pt-BR" && u.rate === VELOCIDADE_FALA && u.pitch === TOM_FALA));
});

test("após cancelar espera antes de falar (Chrome Android)", () => {
  const ordem = [];
  const synth = { speaking: true, pending: false, getVoices: () => [vozLocal], speak: () => ordem.push("speak"), cancel: () => ordem.push("cancel") };
  falarTexto("Oi", { synth, Utterance: UtteranceFake, agendar: (fn) => { ordem.push("espera"); fn(); } });
  assert.deepEqual(ordem, ["cancel", "espera", "speak"]);
});

test("sem voz pt-BR avisa em vez de falar em outra língua", () => {
  let erro = "";
  const synth = { speaking: false, pending: false, getVoices: () => [{ name: "PT", lang: "pt-PT" }], speak: () => assert.fail("não devia falar"), cancel: () => {} };
  falarTexto("Oi", { synth, Utterance: UtteranceFake, onErro: (c) => { erro = c; } });
  assert.equal(erro, "sem-voz");
  assert.match(mensagemErroVoz("sem-voz"), /português do Brasil/);
});

test("lista de vozes vazia espera voiceschanged e depois fala", () => {
  const faladas = [];
  let vozes = [];
  const synth = { speaking: false, pending: false, onvoiceschanged: null, getVoices: () => vozes, speak: (u) => faladas.push(u), cancel: () => {} };
  falarTexto("Oi", { synth, Utterance: UtteranceFake, agendar: () => {} });
  assert.equal(faladas.length, 0);
  vozes = [vozLocal];
  synth.onvoiceschanged();
  assert.equal(faladas.length, 1);
});

test("sem suporte vira aviso claro", () => {
  let erro = "";
  const r = falarTexto("Oi", { synth: null, Utterance: null, onErro: (c) => { erro = c; } });
  assert.equal(r.ok, false);
  assert.equal(erro, "sem-suporte");
});
