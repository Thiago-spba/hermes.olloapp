import { configPush, salvarAssinaturaPush } from "../services/api";

export const chavePublicaParaBytes = (base64) => {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const bruto = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bruto, (c) => c.charCodeAt(0));
};
export const suportePush = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

// Estados: ativo | bloqueado | sem-servidor | sem-suporte | inativo
export const estadoPush = async () => {
  if (!suportePush()) return "sem-suporte";
  if (Notification.permission === "denied") return "bloqueado";
  try {
    const cfg = await configPush();
    if (!cfg.configurado) return "sem-servidor";
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    return sub && Notification.permission === "granted" ? "ativo" : "inativo";
  } catch { return "inativo"; }
};
// Se ja havia assinatura, garante que ela esta ligada a conta atual.
export const sincronizarPushExistente = async () => {
  if (!suportePush() || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return false;
    await salvarAssinaturaPush(sub.toJSON());
    return true;
  } catch { return false; }
};
export const ativarPushAgenda = async () => {
  if (!suportePush()) return "sem-suporte";
  const permissao = await Notification.requestPermission();
  if (permissao !== "granted") return "bloqueado";
  const cfg = await configPush();
  if (!cfg.configurado || !cfg.publicKey) return "sem-servidor";
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: chavePublicaParaBytes(cfg.publicKey),
    });
  }
  await salvarAssinaturaPush(sub.toJSON());
  return "ativo";
};
