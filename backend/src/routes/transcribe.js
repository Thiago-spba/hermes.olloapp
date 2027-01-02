import { Router } from "express"
import auth from "../middleware/auth.js"
import { transcribeAudio } from "../services/whisper.js"

const router = Router()
const MAX_AUDIO_BASE64 = 5_000_000
const ALLOWED_MIME = /^audio\/(wav|wave|webm|mp4|m4a|mpeg|mp3|ogg|flac)(;.*)?$/i

const MENSAGENS = {
  AUDIO_VAZIO: "A gravação ficou vazia ou inválida. Grave de novo.",
  SEM_FALA: "Não ouvi fala nesse áudio. Grave de novo, falando perto do microfone.",
  LIMITE: "A transcrição gratuita bateu o limite agora. Espere um pouco e tente de novo.",
  SEM_CHAVE: "A transcrição do servidor não está configurada.",
  FORMATO: "Formato de áudio não aceito para transcrição.",
  TEMPO_LIMITE: "A transcrição demorou demais. Tente de novo.",
}

router.post("/", auth, async (req, res) => {
  const audio = typeof req.body?.audio === "string" ? req.body.audio : ""
  const audioMime = typeof req.body?.audioMime === "string" ? req.body.audioMime : "audio/wav"
  if (!audio || audio.length > MAX_AUDIO_BASE64 || !ALLOWED_MIME.test(audioMime)) {
    return res.status(400).json({ error: MENSAGENS.AUDIO_VAZIO, code: "AUDIO_VAZIO" })
  }
  try {
    const text = (await transcribeAudio(audio, audioMime)).trim()
    if (!text) return res.status(422).json({ error: MENSAGENS.SEM_FALA, code: "SEM_FALA" })
    return res.json({ text })
  } catch (error) {
    const code = error.code || "PROVEDOR"
    // Diagnostico sem dado pessoal: so formato, tamanho aproximado e causa.
    console.error("Transcricao ERRO:", code, audioMime.split(";")[0], Math.round(audio.length * 0.75), "bytes")
    const status = [400, 422, 429, 503, 504].includes(error.status) ? error.status : 502
    return res.status(status).json({ error: MENSAGENS[code] || "Transcrição indisponível no momento. Tente de novo.", code })
  }
})

export default router
