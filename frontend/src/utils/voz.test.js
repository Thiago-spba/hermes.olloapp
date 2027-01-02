import test from "node:test";
import assert from "node:assert/strict";
import { dividirParaFala, escolherVozPtBr, filtrarVozesPtBr, falarTexto, desbloquearVoz, mensagemErroVoz } from "./voz.js";

test("divide texto longo em pedaços curtos sem perder conteúdo", () => {
  const texto = Array.from({ length: 30 }, (_, i) => `Frase número ${i} sobre a aula de matemática.`).join(" ");
  const pedacos = dividirParaFala(texto);
  assert.ok(pedacos.length > 3);
  assert.ok(pedacos.every((p) => p.length <= 180));
  assert.match(pedacos.join(" "), /Frase número 29/);
  assert.deepEqual(dividirParaFala("   "), []);
});

test("escolhe voz pt-BR local antes de voz de rede e respeita a salva", () => {
  const rede = { name: "Google português", lang: "pt-BR", localService: false };
  const local = { name: "Voz do aparelho", lang: "pt-BR", localService: true };
  const ingles = { name: "English", lang: "en-US", localService: true };
  assert.equal(escolherVozPtBr([ingles, rede, local]), local);
  assert.equal(escolherVozPtBr([rede, local], "Google português"), rede);
  assert.equal(escolherVozPtBr([]), null);
});

test("lista e escolha aceitam somente pt-BR, nunca pt-PT", () => {
  const portugal = { name: "Português de Portugal", lang: "pt-PT", localService: true };
  const brasil = { name: "Português do Brasil", lang: "pt_BR", localService: false };
  assert.deepEqual(filtrarVozesPtBr([portugal, brasil]), [brasil]);
  assert.equal(escolherVozPtBr([portugal, brasil], portugal.name), brasil);
  assert.equal(escolherVozPtBr([portugal]), null);
});

class UtteranceFake { constructor(texto) { this.texto = texto; } }

test("fala em fila de pedaços com voz e velocidade", () => {
  const faladas = [];
  const synth = { speaking: false, pending: false, speak: (u) => faladas.push(u), cancel: () => {} };
  const voz = { name: "Local", lang: "pt-BR", localService: true };
  const r = falarTexto("Olá, Thiago. ".repeat(30), { synth, Utterance: UtteranceFake, voz, velocidade: 1.2 });
  assert.equal(r.ok, true);
  assert.ok(faladas.length > 1);
  assert.ok(faladas.every((u) => u.voice === voz && u.lang === "pt-BR" && u.rate === 1.2));
});

test("após cancelar espera antes de falar (Chrome Android)", () => {
  const ordem = [];
  const synth = { speaking: true, pending: false, speak: () => ordem.push("speak"), cancel: () => ordem.push("cancel") };
  falarTexto("Oi", { synth, Utterance: UtteranceFake, agendar: (fn) => { ordem.push("espera"); fn(); } });
  assert.deepEqual(ordem, ["cancel", "espera", "speak"]);
});

test("sem suporte e erro do aparelho viram aviso claro", () => {
  let erro = "";
  const r = falarTexto("Oi", { synth: null, Utterance: null, onErro: (c) => { erro = c; } });
  assert.equal(r.ok, false);
  assert.equal(erro, "sem-suporte");
  assert.match(mensagemErroVoz("sem-suporte"), /não tem voz/);
  assert.match(mensagemErroVoz("network"), /internet/);
});

test("desbloqueio no toque fala quase mudo", () => {
  const faladas = [];
  const synth = { speak: (u) => faladas.push(u) };
  assert.equal(desbloquearVoz({ synth, Utterance: UtteranceFake }), true);
  assert.equal(faladas[0].volume, 0.01);
  assert.equal(desbloquearVoz({ synth: null, Utterance: null }), false);
});
