import { Router } from "express"
import auth from "../middleware/auth.js"
import { transcribeAudio } from "../services/whisper.js"

const router = Router()
const MAX_AUDIO_BASE64 = 5_000_000
const ALLOWED_MIME = /^audio\/(wav|wave|webm|mp4|m4a|mpeg|mp3|ogg|flac)(;.*)?$/i

router.post("/", auth, async (req, res) => {
  const audio = typeof req.body?.audio === "string" ? req.body.audio : ""
  const audioMime = typeof req.body?.audioMime === "string" ? req.body.audioMime : "audio/wav"
  if (!audio || audio.length > MAX_AUDIO_BASE64 || !ALLOWED_MIME.test(audioMime)) {
    return res.status(400).json({ error: "Audio invalido ou muito grande." })
  }
  try {
    const text = (await transcribeAudio(audio, audioMime)).trim()
    if (!text) return res.status(422).json({ error: "Nao foi possivel transcrever o audio." })
    return res.json({ text })
  } catch (error) {
    console.error("Transcricao ERRO:", error.message)
    return res.status(502).json({ error: "Transcricao indisponivel no momento." })
  }
})

export default router
