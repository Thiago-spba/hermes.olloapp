import test from "node:test";
import assert from "node:assert/strict";
import { validarAssinaturaPush, payloadPushAgenda, enviarPushVencidos } from "./pushAgenda.js";

const compromisso = { id: 7, user_id: "u1", title: "segredo pessoal", starts_at: "2027-01-02T18:00:00.000Z", repeat: "none", status: "pending" };
const agora = new Date("2027-01-02T18:01:00.000Z");
test("valida assinatura e payload nao vaza titulo", () => {
  assert.ok(validarAssinaturaPush({ endpoint: "https://push.example/x", keys: { p256dh: "A".repeat(80), auth: "B".repeat(22) } }));
  assert.equal(validarAssinaturaPush({ endpoint: "http://x", keys: {} }), null);
  const p = payloadPushAgenda(compromisso);
  assert.ok(!p.includes("segredo pessoal"));
  assert.ok(p.includes("agenda=7"));
});
test("envia uma vez, reserva ocorrencia e apaga endpoint morto", async () => {
  const reservadas = new Set(); const apagados = []; let envios = 0;
  const opts = {
    agora, enviar: async (sub) => { envios++; if (sub.endpoint.endsWith("morto")) { const e = new Error("gone"); e.statusCode = 410; throw e; } },
    listar: () => [compromisso],
    assinaturas: () => [{ endpoint: "https://push.example/ok" }, { endpoint: "https://push.example/morto" }],
    reservar: (id, chave) => { const k = id + chave; if (reservadas.has(k)) return false; reservadas.add(k); return true; },
    liberar: () => {}, apagarEndpoint: (e) => apagados.push(e),
  };
  assert.equal((await enviarPushVencidos(opts)).enviados, 1);
  assert.equal((await enviarPushVencidos(opts)).enviados, 0);
  assert.equal(envios, 2);
  assert.deepEqual(apagados, ["https://push.example/morto"]);
});
test("sem aparelho nao reserva; falha total libera para nova tentativa", async () => {
  let reservas = 0, liberou = 0;
  const base = { agora, listar: () => [compromisso], reservar: () => { reservas++; return true; }, liberar: () => { liberou++; }, apagarEndpoint: () => {} };
  await enviarPushVencidos({ ...base, assinaturas: () => [], enviar: async () => {} });
  assert.equal(reservas, 0);
  await enviarPushVencidos({ ...base, assinaturas: () => [{ endpoint: "https://push.example/x" }], enviar: async () => { throw new Error("rede"); } });
  assert.equal(liberou, 1);
});
