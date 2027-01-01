export const TIPOS_ANEXO = {
  "image/jpeg": "🖼️", "image/png": "🖼️", "image/gif": "🖼️", "image/webp": "🖼️",
  "application/pdf": "📄", "text/plain": "📄",
  "text/javascript": "💻", "text/typescript": "💻", "text/html": "💻",
  "text/css": "💻", "application/json": "💻", "text/x-python": "💻",
  "audio/wav": "🎙️", "audio/wave": "🎙️", "audio/x-wav": "🎙️",
  "audio/webm": "🎙️", "audio/mp4": "🎙️", "audio/m4a": "🎙️",
  "audio/x-m4a": "🎙️", "audio/mpeg": "🎙️", "audio/mp3": "🎙️",
  "audio/ogg": "🎙️", "audio/flac": "🎙️", "audio/x-flac": "🎙️",
};

const MIME_POR_EXTENSAO = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
  pdf: "application/pdf", txt: "text/plain", js: "text/javascript", ts: "text/typescript",
  html: "text/html", css: "text/css", json: "application/json", py: "text/x-python",
  wav: "audio/wav", webm: "audio/webm", mp3: "audio/mpeg", m4a: "audio/mp4",
  ogg: "audio/ogg", flac: "audio/flac",
};

// Android/arquivos baixados as vezes chegam sem MIME. A extensao conhecida
// continua aceita, principalmente audio para transcricao.
export const tipoAnexo = (arquivo) => {
  const tipo = String(arquivo?.type || "").split(";")[0].trim().toLowerCase();
  if (TIPOS_ANEXO[tipo]) return tipo;
  const ext = String(arquivo?.name || "").split(".").pop()?.toLowerCase();
  return MIME_POR_EXTENSAO[ext] || "";
};

export const ACEITAR_ANEXOS = [
  ...Object.keys(TIPOS_ANEXO),
  "audio/*", ".wav", ".webm", ".mp3", ".m4a", ".ogg", ".flac",
].join(",");
