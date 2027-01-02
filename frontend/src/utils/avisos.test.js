import { test } from "node:test";
import assert from "node:assert/strict";
import { assinarAvisos, confirmarHermes, avisarHermes, sucessoHermes, responderAviso } from "./avisos.js";

test("confirmar enfileira e resolve true/false", async () => {
  let fila = [];
  const sair = assinarAvisos((f) => { fila = f; });
  const p1 = confirmarHermes({ titulo: "Excluir?", perigo: true });
  assert.equal(fila[0].titulo, "Excluir?");
  responderAviso(fila[0].id, true);
  assert.equal(await p1, true);
  const p2 = confirmarHermes({ titulo: "Excluir?" });
  responderAviso(fila[0].id, false);
  assert.equal(await p2, false);
  sair();
});

test("aviso e sucesso entram na fila em ordem", async () => {
  let fila = [];
  const sair = assinarAvisos((f) => { fila = f; });
  const p1 = avisarHermes({ titulo: "Erro", perigo: true });
  const p2 = sucessoHermes("Salvo");
  assert.deepEqual(fila.map((a) => a.tipo), ["aviso", "sucesso"]);
  responderAviso(fila[0].id, true);
  responderAviso(fila[0].id, true);
  await Promise.all([p1, p2]);
  assert.equal(fila.length, 0);
  sair();
});
