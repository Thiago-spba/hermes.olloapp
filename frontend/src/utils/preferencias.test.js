import test from "node:test";
import assert from "node:assert/strict";
import { lerBooleano, lerBooleanoSalvo, modosSemConflito, salvarBooleano } from "./preferencias.js";

test("preferência salva volta igual ao reabrir", () => {
  const dados = new Map();
  const storage = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v) };
  salvarBooleano(storage, "ajudante", true);
  assert.equal(lerBooleano(storage, "ajudante"), true);
  salvarBooleano(storage, "ajudante", false);
  assert.equal(lerBooleano(storage, "ajudante", true), false);
});

test("valor antigo ou quebrado usa padrão seguro", () => {
  assert.equal(lerBooleanoSalvo(null), false);
  assert.equal(lerBooleanoSalvo("talvez", true), true);
  assert.equal(lerBooleano(null, "x", true), true);
});

test("Aula desliga Ajudante restaurado, sem apagar Estudo", () => {
  assert.deepEqual(modosSemConflito({ estudo: true, aula: true, ajudante: true }),
    { estudo: true, aula: true, ajudante: false });
});
