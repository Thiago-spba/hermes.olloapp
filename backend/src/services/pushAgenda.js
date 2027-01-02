import webpush from "web-push";
import { compromissoVencido, chaveOcorrenciaAgenda } from "./agenda.js";
// Banco importado sob demanda: testes das regras puras nao precisam do
// modulo nativo do SQLite.
const banco = () => import("./database.js");

export const configPush = (env = process.env) => ({
  publicKey: env.HERMES_VAPID_PUBLIC_KEY || "",
  privateKey: env.HERMES_VAPID_PRIVATE_KEY || "",
  subject: env.HERMES_VAPID_SUBJECT || "mailto:contato@olloapp.com.br",
});
export const pushConfigurado = (env = process.env) => {
  const c = configPush(env);
  return Boolean(c.publicKey && c.privateKey && c.subject);
};
export const validarAssinaturaPush = (sub) => {
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh : "";
  const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth : "";
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== "https:" || endpoint.length > 2000) return null;
  if (!/^[A-Za-z0-9_-]{40,200}$/.test(p256dh) || !/^[A-Za-z0-9_-]{10,100}$/.test(auth)) return null;
  return { endpoint, keys: { p256dh, auth } };
};
// Privacidade: a notificacao nao leva o titulo do compromisso (pode ser
// pessoal e aparece na tela bloqueada); o titulo so aparece no pop-up logado.
export const payloadPushAgenda = (c) => JSON.stringify({
  title: "Hermes · compromisso",
  body: "Você tem um compromisso agora. Toque para abrir.",
  url: `/?agenda=${encodeURIComponent(c.id)}`,
  tag: `hermes-agenda-${c.id}`,
});

export const enviarPushVencidos = async ({
  agora = new Date(), env = process.env, enviar = null,
  listar = null, assinaturas = null, reservar = null, liberar = null, apagarEndpoint = null,
} = {}) => {
  if (!listar || !assinaturas || !reservar || !liberar || !apagarEndpoint) {
    const db = await banco();
    listar ||= db.listCompromissosPendentes;
    assinaturas ||= db.listPushSubscriptions;
    reservar ||= db.reservarPushAgenda;
    liberar ||= db.liberarPushAgenda;
    apagarEndpoint ||= db.deletePushEndpoint;
  }
  if (!pushConfigurado(env) && !enviar) return { configurado: false, enviados: 0 };
  const cfg = configPush(env);
  const send = enviar || ((sub, payload) => {
    webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
    return webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      payload, { TTL: 3600, urgency: "high" },
    );
  });
  let enviados = 0;
  for (const c of listar()) {
    if (!compromissoVencido(c, agora)) continue;
    const subs = assinaturas(c.user_id);
    if (!subs.length) continue; // sem aparelho: nao reserva, avisa ao ativar
    const chave = chaveOcorrenciaAgenda(c);
    if (!reservar(c.id, chave)) continue;
    let algum = false;
    for (const sub of subs) {
      try { await send(sub, payloadPushAgenda(c)); algum = true; enviados++; }
      catch (e) {
        if (e?.statusCode === 404 || e?.statusCode === 410) apagarEndpoint(sub.endpoint);
      }
    }
    if (!algum) liberar(c.id, chave); // falha temporaria pode tentar de novo
  }
  return { configurado: true, enviados };
};

let timer = null;
export const iniciarPushAgenda = () => {
  if (timer) return timer;
  const rodar = () => enviarPushVencidos().catch(() => {});
  rodar();
  timer = setInterval(rodar, 30000);
  timer.unref?.();
  return timer;
};
