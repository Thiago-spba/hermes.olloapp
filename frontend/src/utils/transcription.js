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
