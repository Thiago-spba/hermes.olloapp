import { Router } from "express"
import auth from "../middleware/auth.js"
import { listCompromissos, getCompromisso, createCompromisso, updateCompromisso, deleteCompromisso, limparPushAgenda } from "../services/database.js"
import { validarCompromisso, compromissoVencido, aplicarAcaoAgenda } from "../services/agenda.js"

const router = Router()

router.get("/", auth, (req, res) => {
  const itens = listCompromissos(req.user.id)
  const agora = new Date()
  res.json({ itens, vencidos: itens.filter(c => compromissoVencido(c, agora)) })
})

router.post("/", auth, (req, res) => {
  const v = validarCompromisso(req.body)
  if (v.erro) return res.status(400).json({ error: v.erro })
  const r = createCompromisso(req.user.id, v)
  res.json({ ok: true, item: getCompromisso(req.user.id, r.lastInsertRowid) })
})

router.put("/:id", auth, (req, res) => {
  if (!getCompromisso(req.user.id, req.params.id)) return res.status(404).json({ error: "Compromisso não encontrado." })
  const v = validarCompromisso(req.body)
  if (v.erro) return res.status(400).json({ error: v.erro })
  updateCompromisso(req.user.id, req.params.id, { ...v, status: "pending", snooze_until: null, ignored_on: null })
  limparPushAgenda(req.params.id)
  res.json({ ok: true, item: getCompromisso(req.user.id, req.params.id) })
})

router.post("/:id/acao", auth, (req, res) => {
  const atual = getCompromisso(req.user.id, req.params.id)
  if (!atual) return res.status(404).json({ error: "Compromisso não encontrado." })
  const campos = aplicarAcaoAgenda(atual, req.body?.acao)
  if (!campos) return res.status(400).json({ error: "Ação inválida." })
  updateCompromisso(req.user.id, req.params.id, campos)
  res.json({ ok: true, item: getCompromisso(req.user.id, req.params.id) })
})

router.delete("/:id", auth, (req, res) => {
  deleteCompromisso(req.user.id, req.params.id); limparPushAgenda(req.params.id)
  res.json({ ok: true })
})

export default router
