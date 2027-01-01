import test from "node:test";
import assert from "node:assert/strict";
import {
  devePersistirModelo,
  modeloInicial,
  modeloValido,
} from "./modeloIA.js";

test("abre no Jr sem escolha, com paga salva ou valor invalido", () => {
  assert.equal(modeloInicial(null), "thiago-jr");
  assert.equal(modeloInicial("thiago-doutor"), "thiago-jr");
  assert.equal(modeloInicial("lixo"), "thiago-jr");
  assert.equal(modeloInicial("thiago-quebra-galho"), "thiago-quebra-galho");
});

test("paga pode ser escolhida na sessao, mas nao persiste", () => {
  assert.equal(modeloValido("thiago-supremo"), "thiago-supremo");
  assert.equal(modeloValido("auto"), "thiago-jr");
  assert.equal(devePersistirModelo("thiago-doutor"), false);
  assert.equal(devePersistirModelo("thiago-jr"), true);
});
