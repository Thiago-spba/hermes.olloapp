export const mergeTranscript = (current, transcript) => {
  const base = String(current || "").trimEnd()
  const next = String(transcript || "").trim()
  if (!next) return base
  return base ? `${base} ${next}` : next
}

// Formatos que o backend aceita em /api/transcribe.
export const MIMES_AUDIO = [
  "audio/wav",
  "audio/wave",
  "audio/webm",
  "audio/mp4",
  "audio/m4a",
  "audio/mpeg",
  "audio/mp3",
  "audio/ogg",
  "audio/flac",
]

const MIME_POR_EXTENSAO = {
  wav: "audio/wav",
  wave: "audio/wav",
  webm: "audio/webm",
  mp4: "audio/mp4",
  m4a: "audio/m4a",
  mp3: "audio/mpeg",
  mpeg: "audio/mpeg",
  ogg: "audio/ogg",
  flac: "audio/flac",
}

export const mimeAudioArquivo = (nome = "", tipo = "") => {
  const limpo = String(tipo || "").split(";")[0].trim().toLowerCase()
  if (MIMES_AUDIO.includes(limpo)) return limpo
  const ext = String(nome || "").split(".").pop()?.toLowerCase()
  return MIME_POR_EXTENSAO[ext] || ""
}

export const ehArquivoAudio = (arquivo) =>
  Boolean(mimeAudioArquivo(arquivo?.name, arquivo?.type))

// Backend aceita ate 5 milhoes de caracteres base64 (~3,7 MB de arquivo).
export const MAX_AUDIO_BYTES = 3_700_000

export const erroAudioArquivo = (arquivo) => {
  if (!ehArquivoAudio(arquivo)) {
    return "Formato de áudio não aceito. Use WAV, WebM, MP3, M4A, OGG ou FLAC."
  }
  if (Number(arquivo?.size) > MAX_AUDIO_BYTES) {
    return "Áudio muito grande para transcrever. Envie um áudio menor ou grave pelo microfone."
  }
  return ""
}


// No Android/iOS o reconhecimento do navegador disputa o microfone com o
// MediaRecorder: a gravacao pode sair muda e o reconhecimento nao entrega
// texto. No celular, quem transcreve e o servidor (Groq), a partir do
// arquivo gravado. No desktop o reconhecimento gratuito continua valendo.
export const deveUsarReconhecimentoNavegador = (userAgent = "", temReconhecimento = false) =>
  Boolean(temReconhecimento) && !/Android|iPhone|iPad|iPod|Mobile/i.test(String(userAgent || ""))

export const mensagemErroTranscricao = (erro) => {
  const codigo = String(erro?.code || erro?.codigo || "")
  const status = Number(erro?.status || 0)
  if (codigo === "SEM_FALA" || status === 422)
    return "Não ouvi fala nesse áudio. Grave de novo, falando perto do microfone."
  if (codigo === "AUDIO_VAZIO" || status === 400)
    return "A gravação ficou vazia ou inválida. Grave de novo."
  if (codigo === "LIMITE" || status === 429)
    return "A transcrição gratuita bateu o limite agora. Espere um pouco e toque em “Transcrever de novo”."
  if (codigo === "SEM_CHAVE" || status === 503)
    return "A transcrição do servidor não está configurada. Avise o responsável pelo Hermes."
  return "Não consegui transcrever agora (servidor ou conexão). O áudio ficou guardado: toque em “Transcrever de novo” ou escreva a pergunta."
}

// Audio cuja transcricao ja falhou nao vai sozinho para a IA: ela receberia
// um "Audio" vazio. Com texto de contexto escrito, o envio continua liberado.
export const podeEnviarAudio = (texto = "", audio = null) =>
  !audio || !audio.transcriptionFailed || Boolean(String(texto || "").trim())
