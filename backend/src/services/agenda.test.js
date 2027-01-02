import test from "node:test";
import assert from "node:assert/strict";
import { validarCompromisso, compromissoVencido, aplicarAcaoAgenda } from "./agenda.js";

const agora = new Date("2027-01-02T15:00:00.000Z"); // sábado 12h em SP
const base = { title: "Igreja", starts_at: "2027-01-02T14:00:00.000Z", repeat: "weekly", status: "pending" };

test("valida compromisso e rejeita vazio/data ruim", () => {
  assert.equal(validarCompromisso({ title: " Igreja ", starts_at: base.starts_at, repeat: "weekly" }).title, "Igreja");
  assert.ok(validarCompromisso({ title: "", starts_at: base.starts_at }).erro);
  assert.ok(validarCompromisso({ title: "x", starts_at: "nada" }).erro);
});
test("vencido só quando chegou a hora e não foi adiado/ignorado/feito", () => {
  assert.equal(compromissoVencido(base, agora), true);
  assert.equal(compromissoVencido({ ...base, starts_at: "2027-01-02T16:00:00.000Z" }, agora), false);
  assert.equal(compromissoVencido({ ...base, snooze_until: "2027-01-02T16:00:00.000Z" }, agora), false);
  assert.equal(compromissoVencido({ ...base, ignored_on: "2027-01-02" }, agora), false);
  assert.equal(compromissoVencido({ ...base, status: "done" }, agora), false);
});
test("feito em semanal avança para a próxima semana; único encerra", () => {
  assert.equal(aplicarAcaoAgenda(base, "feito", agora).starts_at, "2027-01-09T14:00:00.000Z");
  assert.equal(aplicarAcaoAgenda({ ...base, repeat: "none" }, "feito", agora).status, "done");
});
test("adiar soma 1 hora e ignorar marca hoje (SP)", () => {
  assert.equal(aplicarAcaoAgenda(base, "adiar", agora).snooze_until, "2027-01-02T16:00:00.000Z");
  assert.equal(aplicarAcaoAgenda(base, "ignorar", agora).ignored_on, "2027-01-02");
  assert.equal(aplicarAcaoAgenda(base, "outra", agora), null);
});
