import { Router } from "express";
import auth from "../middleware/auth.js";
import { savePushSubscription, deletePushSubscription } from "../services/database.js";
import { configPush, pushConfigurado, validarAssinaturaPush } from "../services/pushAgenda.js";

const router = Router();
router.get("/config", auth, (req, res) => {
  res.json({ configurado: pushConfigurado(), publicKey: pushConfigurado() ? configPush().publicKey : null });
});
router.post("/assinatura", auth, (req, res) => {
  const sub = validarAssinaturaPush(req.body);
  if (!sub) return res.status(400).json({ error: "Assinatura de notificação inválida." });
  savePushSubscription(req.user.id, sub, req.headers["user-agent"]);
  res.json({ ok: true });
});
router.delete("/assinatura", auth, (req, res) => {
  if (typeof req.body?.endpoint === "string") deletePushSubscription(req.user.id, req.body.endpoint);
  res.json({ ok: true });
});
export default router;
