// Botão Ouvir de cada resposta: lê o texto do Hermes em pt-BR usando a
// voz do aparelho. Sem menu de voz: a voz pt-BR é escolhida aqui, na hora
// do toque, preferindo a voz natural do Google quando o aparelho oferece
// (a voz local genérica costuma soar robotizada e arrastada). Frases vão
// separadas, com pontuação, para a voz respirar entre elas. No Android/PWA
// fala longa numa utterance só para ou nem começa, e cancel()+speak() no
// mesmo instante engole a fala: por isso pedaços curtos e pequena espera
// após cancelar. Erro volta para a tela avisar, nunca falha em silêncio.

export const MAX_PEDACO_FALA = 140;
export const VELOCIDADE_FALA = 1.04;
export const TOM_FALA = 1;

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

export function dividirParaFala(texto, max = MAX_PEDACO_FALA) {
  const limpo = prepararParaFala(texto);
  if (!limpo) return [];
  const frases = limpo.match(/[^.!?…]+[.!?…]+["”)]?\s*|[^.!?…]+$/g) || [limpo];
  const pedacos = [];
  for (const fraseBruta of frases) {
    let frase = fraseBruta.trim();
    // Uma frase por pedaço: juntar frases achata a entonação e arrasta.
    while (frase.length > max) {
      const corte = Math.max(frase.lastIndexOf(", ", max), frase.lastIndexOf("; ", max), frase.lastIndexOf(" ", max));
      const fim = corte > 40 ? corte + 1 : max;
      const parte = frase.slice(0, fim).trim();
      pedacos.push(/[.!?…:,;]$/.test(parte) ? parte : `${parte},`);
      frase = frase.slice(fim).trim();
    }
    if (frase) pedacos.push(/[.!?…]$/.test(frase) ? frase : `${frase}.`);
  }
  return pedacos;
}

const ehPtBr = (v) => /^pt[-_]BR(?:$|[-_])/i.test(v?.lang || "");

// Só pt-BR, nunca pt-PT nem outra língua. Entre as pt-BR, a mais natural:
// voz do Google/rede e nomes "natural/neural" antes da local genérica,
// que é a que soa robotizada; voz local continua como reserva.
export function escolherVozPtBr(vozes = []) {
  const lista = Array.isArray(vozes) ? vozes.filter((v) => v && ehPtBr(v)) : [];
  if (!lista.length) return null;
  const pontos = (v) => {
    const nome = String(v.name || "").toLowerCase();
    let p = 0;
    if (nome.includes("google")) p += 50;
    if (/natural|neural|premium|enhanced|wavenet/.test(nome)) p += 40;
    if (!v.localService) p += 10;
    if (v.default) p += 5;
    if (/espeak|compact|robot/.test(nome)) p -= 60;
    return p;
  };
  return [...lista].sort((a, b) => pontos(b) - pontos(a))[0];
}

export function mensagemErroVoz(codigo) {
  switch (codigo) {
    case "sem-suporte":
      return "Este aparelho/navegador não tem voz de saída. Abra o Hermes no Chrome atualizado.";
    case "sem-voz":
      return "Nenhuma voz em português do Brasil encontrada. Nas configurações do Android, instale a voz pt-BR do Google e toque em Ouvir de novo.";
    case "not-allowed":
    case "audio-busy":
      return "O Android bloqueou a voz agora. Toque em Ouvir de novo, com o volume de mídia ligado.";
    case "network":
      return "A voz do aparelho precisa de internet e falhou. Confira a conexão e toque em Ouvir de novo.";
    case "synthesis-failed":
    case "synthesis-unavailable":
      return "O aparelho não conseguiu falar. Confira se há voz em português do Brasil instalada no Android.";
    default:
      return "Não consegui falar agora. Toque em Ouvir de novo; se repetir, confira a voz em português do Brasil nas configurações do Android.";
  }
}

const synthPadrao = () => (typeof window !== "undefined" ? window.speechSynthesis : null);
const utterancePadrao = () => (typeof SpeechSynthesisUtterance !== "undefined" ? SpeechSynthesisUtterance : null);

export function falarTexto(texto, {
  synth = synthPadrao(),
  Utterance = utterancePadrao(),
  velocidade = VELOCIDADE_FALA,
  onInicio,
  onFim,
  onErro,
  agendar = (fn, ms) => setTimeout(fn, ms),
} = {}) {
  const pedacos = dividirParaFala(texto);
  if (!pedacos.length) return { ok: false, erro: "sem-texto" };
  if (!synth?.speak || !Utterance) {
    onErro?.("sem-suporte");
    return { ok: false, erro: "sem-suporte" };
  }
  // Vozes chegam aos poucos no Android: se a lista ainda está vazia, espera
  // o voiceschanged (com limite) antes de decidir; sem voz pt-BR, avisa.
  const tentar = (esperou) => {
    const todas = synth.getVoices?.() || [];
    const voz = escolherVozPtBr(todas);
    if (!voz && todas.length === 0 && !esperou && "onvoiceschanged" in synth) {
      let feito = false;
      const seguir = () => { if (!feito) { feito = true; tentar(true); } };
      synth.onvoiceschanged = seguir;
      agendar(seguir, 800);
      return;
    }
    if (!voz) { onErro?.("sem-voz"); return; }
    let restantes = pedacos.length;
    let falhou = false;
    const falarPedacos = () => {
      for (const pedaco of pedacos) {
        const u = new Utterance(pedaco);
        u.voice = voz;
        u.lang = "pt-BR";
        u.rate = velocidade;
        u.pitch = TOM_FALA;
        u.volume = 1;
        u.onstart = () => onInicio?.();
        u.onend = () => { restantes -= 1; if (restantes <= 0 && !falhou) onFim?.(); };
        u.onerror = (e) => {
          const codigo = e?.error || "desconhecido";
          if (codigo === "interrupted" || codigo === "canceled") return;
          if (!falhou) { falhou = true; onErro?.(codigo); }
        };
        synth.speak(u);
      }
    };
    // Cancelar e falar no mesmo instante engole a fala no Chrome Android.
    if (synth.speaking || synth.pending) {
      synth.cancel();
      agendar(falarPedacos, 80);
    } else {
      falarPedacos();
    }
  };
  tentar(false);
  return { ok: true, pedacos: pedacos.length };
}

export function pararFala(synth = synthPadrao()) {
  try { synth?.cancel(); } catch { /* sem voz */ }
}
