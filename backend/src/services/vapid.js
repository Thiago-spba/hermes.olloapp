import fs from "fs";
import path from "path";
import webpush from "web-push";

// Garante o par VAPID do push da agenda sem ninguem precisar gerar/copiar
// chave: na primeira subida em producao o servidor gera o par e guarda no
// proprio .env (permissao 600). Valores nunca sao impressos. Se ja existe
// par completo, mantem (trocar invalidaria assinaturas dos aparelhos).
const NOMES = ["HERMES_VAPID_PUBLIC_KEY", "HERMES_VAPID_PRIVATE_KEY", "HERMES_VAPID_SUBJECT"];
const SUBJECT_PADRAO = "mailto:contato@olloapp.com.br";

const lerEnv = (texto) => {
  const mapa = {};
  for (const linha of texto.split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) mapa[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return mapa;
};

export const garantirVapid = ({
  envPath = path.resolve(process.cwd(), ".env"),
  env = process.env,
  gerar = () => webpush.generateVAPIDKeys(),
} = {}) => {
  if (env.HERMES_VAPID_PUBLIC_KEY && env.HERMES_VAPID_PRIVATE_KEY) {
    env.HERMES_VAPID_SUBJECT ||= SUBJECT_PADRAO;
    return { gerado: false, configurado: true };
  }
  let texto = "";
  try { texto = fs.readFileSync(envPath, "utf8"); } catch { /* .env novo */ }
  const atual = lerEnv(texto);
  if (atual.HERMES_VAPID_PUBLIC_KEY && atual.HERMES_VAPID_PRIVATE_KEY) {
    env.HERMES_VAPID_PUBLIC_KEY = atual.HERMES_VAPID_PUBLIC_KEY;
    env.HERMES_VAPID_PRIVATE_KEY = atual.HERMES_VAPID_PRIVATE_KEY;
    env.HERMES_VAPID_SUBJECT = atual.HERMES_VAPID_SUBJECT || SUBJECT_PADRAO;
    return { gerado: false, configurado: true };
  }
  const { publicKey, privateKey } = gerar();
  const valores = {
    HERMES_VAPID_PUBLIC_KEY: publicKey,
    HERMES_VAPID_PRIVATE_KEY: privateKey,
    HERMES_VAPID_SUBJECT: atual.HERMES_VAPID_SUBJECT || SUBJECT_PADRAO,
  };
  const linhas = texto.split(/\r?\n/).filter((l) => !NOMES.some((n) => new RegExp(`^\\s*${n}\\s*=`).test(l)));
  while (linhas.length && linhas[linhas.length - 1] === "") linhas.pop();
  for (const nome of NOMES) linhas.push(`${nome}=${valores[nome]}`);
  const tmp = `${envPath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, linhas.join("\n") + "\n", { mode: 0o600 });
  fs.renameSync(tmp, envPath);
  try { fs.chmodSync(envPath, 0o600); } catch { /* sistema sem chmod */ }
  Object.assign(env, valores);
  return { gerado: true, configurado: true };
};
