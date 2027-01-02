// Botão Ouvir de cada resposta: o áudio vem pronto do servidor
// (Gemini TTS pt-BR, voz natural). Nada de voz do aparelho, que soava
// robotizada e arrastada: se o servidor falhar, a tela avisa o motivo e
// não cai em silêncio nem troca de voz sozinha.

// Símbolos e marcas que a voz leria de forma estranha viram palavras.
export function prepararParaFala(texto) {
  return String(texto || "")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/R\$\s*/g, "reais ")
    .replace(/(\d)\s*%/g, "$1 por cento")
    .replace(/\s*[→⇒]\s*/g, ", para ")
    .replace(/\s*[·×]\s*/g, " vezes ")
    .replace(/\s*÷\s*/g, " dividido por ")
    .replace(/\s*=\s*/g, " igual a ")
    .replace(/\s*\+\s*/g, " mais ")
    .replace(/[|_#*`~^<>[\]{}]/g, " ")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function mensagemErroVoz(codigo) {
  switch (codigo) {
    case "SEM_CHAVE":
      return "A voz do servidor não está configurada. Avise o Thiago.";
    case "LIMITE":
      return "A voz gratuita bateu o limite agora. Espere um pouco e toque em Ouvir de novo.";
    case "LIMITE_USO":
      return "Muitas leituras seguidas. Espere um pouco e toque em Ouvir de novo.";
    case "TEXTO_LONGO":
      return "Esta resposta é longa demais para ouvir de uma vez.";
    case "SEM_TEXTO":
      return "Não há texto nesta resposta para ouvir.";
    case "TEMPO_LIMITE":
      return "A voz demorou demais para gerar. Toque em Ouvir de novo.";
    case "REDE":
      return "Sem conexão com o servidor da voz. Confira a internet e toque em Ouvir de novo.";
    case "REPRODUCAO":
      return "O celular bloqueou a reprodução agora. Toque em Ouvir de novo, com o volume de mídia ligado.";
    default:
      return "Não consegui gerar a voz agora. Toque em Ouvir de novo.";
  }
}

// Um áudio por vez no app inteiro: tocar Ouvir em outra resposta para o
// anterior em vez de duas vozes juntas.
let reprodutorAtual = null;

export function pararAudioAtual() {
  reprodutorAtual?.parar();
}

// Toca o WAV gerado no servidor. Devolve controle com pausar/continuar/parar
// e avisa a tela em cada mudança (falando, pausado, fim, erro).
export function tocarAudioServidor(blob, {
  AudioImpl = typeof Audio !== "undefined" ? Audio : null,
  criarUrl = (b) => URL.createObjectURL(b),
  revogarUrl = (u) => URL.revokeObjectURL(u),
  onEstado,
  onErro,
} = {}) {
  if (!AudioImpl || !blob) {
    onErro?.("REPRODUCAO");
    return null;
  }
  pararAudioAtual();
  const url = criarUrl(blob);
  const audio = new AudioImpl(url);
  let encerrado = false;
  const encerrar = (estado) => {
    if (encerrado) return;
    encerrado = true;
    if (reprodutorAtual === controle) reprodutorAtual = null;
    try { audio.pause(); } catch { /* já parado */ }
    revogarUrl(url);
    onEstado?.(estado);
  };
  const controle = {
    pausar() { audio.pause(); onEstado?.("pausado"); },
    continuar() {
      const p = audio.play();
      if (p?.catch) p.catch(() => { onErro?.("REPRODUCAO"); encerrar("parado"); });
      onEstado?.("falando");
    },
    parar() { encerrar("parado"); },
    get encerrado() { return encerrado; },
  };
  audio.onended = () => encerrar("fim");
  audio.onerror = () => { onErro?.("REPRODUCAO"); encerrar("parado"); };
  reprodutorAtual = controle;
  onEstado?.("falando");
  const p = audio.play();
  if (p?.catch) p.catch(() => { onErro?.("REPRODUCAO"); encerrar("parado"); });
  return controle;
}
