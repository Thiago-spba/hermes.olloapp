import test from "node:test";
import assert from "node:assert/strict";
import { PRIVACIDADE_IA, avisoPrivacidadeIA } from "./privacidadeIA.js";

test("todas as IAs do seletor tem aviso de privacidade", () => {
  for (const key of [
    "thiago-analiza", "thiago-jr", "thiago-senior", "thiago-doutor",
    "thiago-especialista", "thiago-supremo", "thiago-quebra-galho",
  ]) assert.ok(PRIVACIDADE_IA[key]?.texto, key);
});

test("Quebra-Galho avisa para nao enviar dado pessoal importante", () => {
  const aviso = avisoPrivacidadeIA("thiago-quebra-galho");
  assert.match(aviso.nivel, /Não use/);
  assert.match(aviso.cuidado, /CPF|senha/);
  assert.match(aviso.texto, /Base, projeto, grade, memória salva e Humanizar ficam desligados/);
});

test("card informa quem le imagem e quem e so texto", () => {
  assert.match(avisoPrivacidadeIA("thiago-jr").imagem, /Não lê imagem/);
  assert.match(avisoPrivacidadeIA("thiago-senior").imagem, /só texto/);
  assert.match(avisoPrivacidadeIA("thiago-analiza").imagem, /Lê imagem grátis/);
  assert.match(avisoPrivacidadeIA("thiago-quebra-galho").imagem, /reservas com visão/);
  assert.match(avisoPrivacidadeIA("thiago-doutor").imagem, /usando crédito/);
});
