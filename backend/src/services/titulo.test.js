import test from "node:test";
import assert from "node:assert/strict";
import { gerarTituloResumo, limparTituloResumo, montarPedidoTitulo } from "./ollama.js";

test("pedido de titulo da margem ao modelo de raciocinio do Jr", () => {
  const pedido = montarPedidoTitulo("Pergunta", "Resposta");
  assert.equal(pedido.reasoning_effort, "low");
  assert.ok(pedido.max_tokens >= 256);
});

test("limpa titulo e limita palavras", () => {
  assert.equal(limparTituloResumo('Título: "Prioridades de estudo para o concurso."'), "Prioridades de estudo para o concurso");
  assert.equal(limparTituloResumo(""), null);
});

test("content vazio por corte repete uma vez com mais margem", async () => {
  const corpos = [];
  const fetchImpl = async (_url, opts) => {
    corpos.push(JSON.parse(opts.body));
    const primeira = corpos.length === 1;
    return {
      ok: true,
      json: async () => ({
        choices: [{
          finish_reason: primeira ? "length" : "stop",
          message: { content: primeira ? "" : "Estudo para o concurso" },
        }],
      }),
    };
  };
  const titulo = await gerarTituloResumo("Como estudo?", "Priorize temas.", { fetchImpl, apiKey: "teste" });
  assert.equal(titulo, "Estudo para o concurso");
  assert.deepEqual(corpos.map((c) => c.max_tokens), [256, 512]);
});

test("erro do provedor nao repete chamada", async () => {
  let chamadas = 0;
  const fetchImpl = async () => { chamadas++; return { ok: false, json: async () => ({}) }; };
  assert.equal(await gerarTituloResumo("Oi", "Olá", { fetchImpl, apiKey: "teste" }), null);
  assert.equal(chamadas, 1);
});
