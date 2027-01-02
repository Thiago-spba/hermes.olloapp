import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { garantirVapid } from "./vapid.js";

const tmpEnv = (conteudo) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vapid-"));
  const envPath = path.join(dir, ".env");
  if (conteudo !== undefined) fs.writeFileSync(envPath, conteudo);
  return envPath;
};
const gerarFake = () => ({ publicKey: "PUB_TESTE", privateKey: "PRIV_TESTE" });

test("gera par no .env preservando outras variaveis, sem duplicar", () => {
  const envPath = tmpEnv("GROQ_API_KEY=abc\nHERMES_VAPID_PUBLIC_KEY=velha\n");
  const env = {};
  const r = garantirVapid({ envPath, env, gerar: gerarFake });
  assert.equal(r.gerado, true);
  const texto = fs.readFileSync(envPath, "utf8");
  assert.match(texto, /GROQ_API_KEY=abc/);
  assert.equal((texto.match(/HERMES_VAPID_PUBLIC_KEY=/g) || []).length, 1);
  assert.match(texto, /HERMES_VAPID_PUBLIC_KEY=PUB_TESTE/);
  assert.equal(env.HERMES_VAPID_PRIVATE_KEY, "PRIV_TESTE");
  assert.equal(fs.statSync(envPath).mode & 0o777, 0o600);
});

test("par existente e mantido (nao rotaciona)", () => {
  const envPath = tmpEnv("HERMES_VAPID_PUBLIC_KEY=P1\nHERMES_VAPID_PRIVATE_KEY=P2\n");
  const env = {};
  const r = garantirVapid({ envPath, env, gerar: () => { throw new Error("nao gerar"); } });
  assert.equal(r.gerado, false);
  assert.equal(env.HERMES_VAPID_PUBLIC_KEY, "P1");
  assert.match(env.HERMES_VAPID_SUBJECT, /^mailto:/);
});

test("env ja configurado nao toca no arquivo", () => {
  const envPath = tmpEnv("X=1\n");
  const env = { HERMES_VAPID_PUBLIC_KEY: "A", HERMES_VAPID_PRIVATE_KEY: "B" };
  garantirVapid({ envPath, env, gerar: gerarFake });
  assert.equal(fs.readFileSync(envPath, "utf8"), "X=1\n");
});
