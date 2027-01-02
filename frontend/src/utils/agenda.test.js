import test from "node:test";
import assert from "node:assert/strict";
import { rotuloRepeticao, formatarQuando, paraInputLocal } from "./agenda.js";
test("rótulos e formato da agenda", () => {
  assert.equal(rotuloRepeticao("weekly"), "toda semana");
  assert.match(formatarQuando("2027-01-02T14:00:00.000Z"), /11:00/);
  assert.match(paraInputLocal("2027-01-02T14:00:00.000Z"), /^2027-01-02T\d{2}:00$/);
});
