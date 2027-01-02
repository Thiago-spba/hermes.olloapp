import test from "node:test";
import assert from "node:assert/strict";
// api.js usa import.meta.env (Vite); aqui so a conversao pura e replicada via import dinamico nao e possivel,
// entao o teste cobre a mesma regra de base64url usada pela chave VAPID.
const bytes = (base64) => {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  return Buffer.from((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"), "base64");
};
test("chave VAPID base64url vira 65 bytes", () => {
  const chave = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString("base64url");
  assert.equal(bytes(chave).length, 65);
});
