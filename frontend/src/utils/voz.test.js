import test from "node:test";
import assert from "node:assert/strict";
import { prepararParaFala, mensagemErroVoz, tocarAudioServidor, pararAudioAtual } from "./voz.js";

test("prepara símbolos para a voz ler como palavras", () => {
  assert.equal(prepararParaFala("Custa R$ 20, 50% de 2 × 3 = 6"), "Custa reais 20, 50 por cento de 2 vezes 3 igual a 6");
  assert.equal(prepararParaFala("Veja https://exemplo.com agora"), "Veja agora");
});

test("erro de voz vira aviso claro, sem reserva de voz do aparelho", () => {
  assert.match(mensagemErroVoz("LIMITE"), /limite/);
  assert.match(mensagemErroVoz("SEM_CHAVE"), /não está configurada/);
  assert.match(mensagemErroVoz("REDE"), /internet/);
  assert.match(mensagemErroVoz("qualquer"), /Ouvir de novo/);
});

class AudioFake {
  constructor(url) { this.url = url; this.tocando = false; AudioFake.ultimo = this; }
  play() { this.tocando = true; return Promise.resolve(); }
  pause() { this.tocando = false; }
}
const opcoesFake = (extra = {}) => ({
  AudioImpl: AudioFake,
  criarUrl: () => "blob:teste",
  revogarUrl: () => {},
  ...extra,
});

test("toca áudio do servidor com pausar, continuar e parar", () => {
  const estados = [];
  const controle = tocarAudioServidor(new Blob(["wav"]), opcoesFake({ onEstado: (e) => estados.push(e) }));
  assert.equal(AudioFake.ultimo.tocando, true);
  controle.pausar();
  assert.equal(AudioFake.ultimo.tocando, false);
  controle.continuar();
  assert.equal(AudioFake.ultimo.tocando, true);
  controle.parar();
  assert.equal(AudioFake.ultimo.tocando, false);
  assert.deepEqual(estados, ["falando", "pausado", "falando", "parado"]);
});

test("ouvir outra resposta para o áudio anterior", () => {
  const primeiro = tocarAudioServidor(new Blob(["a"]), opcoesFake());
  const audio1 = AudioFake.ultimo;
  tocarAudioServidor(new Blob(["b"]), opcoesFake());
  assert.equal(primeiro.encerrado, true);
  assert.equal(audio1.tocando, false);
  pararAudioAtual();
});

test("fim do áudio avisa a tela", () => {
  const estados = [];
  tocarAudioServidor(new Blob(["wav"]), opcoesFake({ onEstado: (e) => estados.push(e) }));
  AudioFake.ultimo.onended();
  assert.deepEqual(estados, ["falando", "fim"]);
});
