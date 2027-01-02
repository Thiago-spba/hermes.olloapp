import test from "node:test";
import assert from "node:assert/strict";
import gerarTitulo from "./titulo.js";
import {
  precisaTituloResumo,
  primeiraTroca,
  tituloLocalParaSalvar,
  tituloPodeSerCorrigido,
} from "./tituloConversa.js";

const troca = (modelKey = "thiago-jr") => [
  { role: "assistant", content: "Não há problema sem solução. Apresente o seu?" },
  { role: "user", content: "Como estudo para o concurso de matemática?" },
  { role: "assistant", content: "Priorize os temas que mais caem.", modelKey },
];

test("titulo automatico antigo preso nas primeiras palavras pode ser corrigido", () => {
  const messages = troca();
  assert.equal(tituloPodeSerCorrigido({ title: gerarTitulo(messages), messages }), true);
  assert.equal(precisaTituloResumo({ title: gerarTitulo(messages), messages }), true);
});

test("manual, resumo e aula nunca sao sobrescritos", () => {
  const messages = troca();
  for (const titleSource of ["manual", "resumo", "aula"]) {
    assert.equal(tituloPodeSerCorrigido({ title: "Meu título", titleSource, messages }), false);
  }
  // Antiga sem fonte e titulo diferente do automatico: preserva.
  assert.equal(tituloPodeSerCorrigido({ title: "Assunto resumido", messages }), false);
});

test("todas as IAs usam resumo, menos Quebra-Galho e Modo Aula", () => {
  for (const key of ["thiago-jr", "thiago-senior", "thiago-analiza", "thiago-doutor", "thiago-especialista", "thiago-supremo"]) {
    assert.equal(precisaTituloResumo({ title: "Nova conversa", titleSource: "auto", messages: troca(key) }), true, key);
  }
  assert.equal(precisaTituloResumo({ title: "Nova conversa", titleSource: "auto", messages: troca("thiago-quebra-galho") }), false);
  const aula = [
    { role: "user", content: "Monte a aula" },
    { role: "assistant", content: "TITULO: 8º D - Monômios\nQuadro..." },
  ];
  assert.equal(precisaTituloResumo({ title: "Nova conversa", titleSource: "auto", messages: aula }), false);
  assert.deepEqual(tituloLocalParaSalvar(aula), { title: "8º D - Monômios", titleSource: "aula" });
});

test("segunda mensagem nao impede corrigir o titulo da primeira troca", () => {
  const messages = [...troca(), { role: "user", content: "E história?" }, { role: "assistant", content: "Também." }];
  assert.equal(precisaTituloResumo({ title: "Nova conversa", titleSource: "auto", messages }), true);
  assert.match(primeiraTroca(messages).pergunta, /concurso/);
});

test("audio e imagem sem texto nao viram titulo Audio", () => {
  const messages = [
    { role: "user", content: "🎙️ Audio" },
    { role: "assistant", content: "O fusível de 10A protege o circuito." },
  ];
  assert.notEqual(gerarTitulo(messages), "🎙️ Audio");
  assert.match(primeiraTroca(messages).pergunta, /imagem ou áudio/);
  assert.match(primeiraTroca(messages).resposta, /fusível/);
});
