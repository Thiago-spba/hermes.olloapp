import { Router } from "express"
import auth from "../middleware/auth.js"
import { gerarAudioVoz, MAX_CARACTERES_VOZ } from "../services/geminiTts.js"

const router = Router()

const MENSAGENS = {
  SEM_TEXTO: "Não há texto nesta resposta para ouvir.",
  TEXTO_LONGO: `Esta resposta é longa demais para ouvir de uma vez (limite de ${MAX_CARACTERES_VOZ} caracteres).`,
  SEM_CHAVE: "A voz do servidor não está configurada. Avise o Thiago.",
  LIMITE: "A voz gratuita bateu o limite agora. Espere um pouco e toque em Ouvir de novo.",
  LIMITE_USO: "Muitas leituras seguidas. Espere um pouco e toque em Ouvir de novo.",
  TEMPO_LIMITE: "A voz demorou demais para gerar. Toque em Ouvir de novo.",
  PROVEDOR: "Não consegui gerar a voz agora. Toque em Ouvir de novo.",
}

// Ouvir: gera o áudio no servidor (Gemini TTS pt-BR) e devolve WAV.
// Sem voz do aparelho e sem reserva silenciosa: erro volta claro para a tela.
router.post("/", auth, async (req, res) => {
  const texto = typeof req.body?.texto === "string" ? req.body.texto : ""
  try {
    const { wav, cache } = await gerarAudioVoz(texto, { usuarioId: req.user.id })
    res.setHeader("Content-Type", "audio/wav")
    res.setHeader("Content-Length", wav.length)
    res.setHeader("Cache-Control", "private, no-store")
    res.setHeader("X-Hermes-Voz-Cache", cache ? "sim" : "nao")
    return res.send(wav)
  } catch (error) {
    const code = error.code || "PROVEDOR"
    // Diagnóstico sem dado pessoal e sem chave: só causa e tamanho do texto.
    console.error("Voz ERRO:", code, texto.length, "caracteres")
    const status = [400, 413, 429, 502, 503, 504].includes(error.status) ? error.status : 502
    return res.status(status).json({ error: MENSAGENS[code] || MENSAGENS.PROVEDOR, code })
  }
})

export default router
