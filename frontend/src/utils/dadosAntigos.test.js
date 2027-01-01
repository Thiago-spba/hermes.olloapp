import test from "node:test";
import assert from "node:assert/strict";
import {
  jsonSeguro,
  mensagensSeguras,
  numeroSeguro,
  projetosSeguros,
} from "./dadosAntigos.js";

test("dados antigos quebrados viram valores seguros", () => {
  assert.equal(numeroSeguro("lixo", 15, 12, 22), 15);
  assert.equal(numeroSeguro(99, 15, 12, 22), 22);
  assert.deepEqual(jsonSeguro("{quebrado", []), []);
  assert.deepEqual(projetosSeguros("nao-lista"), []);
  assert.equal(projetosSeguros([{ context: 123 }])[0].name, "Projeto sem nome");
  const msgs = mensagensSeguras([
    { role: "user", content: [{ type: "text", text: "oi" }] },
    { role: "estranho", content: { text: "resposta" } },
    null,
  ]);
  assert.equal(msgs[0].content, "oi");
  assert.equal(msgs[1].role, "assistant");
  assert.equal(msgs[1].content, "resposta");
});
