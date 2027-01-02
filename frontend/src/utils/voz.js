// Voz de saída do Hermes (speechSynthesis do aparelho).
// No Android/PWA a fala longa numa utterance só costuma parar ou nem começar,
// e cancel()+speak() no mesmo instante pode engolir a fala. Por isso:
// texto dividido em pedaços curtos, voz pt-BR preferindo voz local do
// aparelho, pequena espera após cancelar e erro devolvido para a tela avisar.

export const MAX_PEDACO_FALA = 180;

export function dividirParaFala(texto, max = MAX_PEDACO_FALA) {
  const limpo = String(texto || "").replace(/\s+/g, " ").trim();
  if (!limpo) return [];
  const frases = limpo.match(/[^.!?…]+[.!?…]+["”)]?\s*|[^.!?…]+$/g) || [limpo];
  const pedacos = [];
  let atual = "";
  const empurrar = () => { if (atual.trim()) pedacos.push(atual.trim()); atual = ""; };
  for (const fraseBruta of frases) {
    let frase = fraseBruta.trim();
    while (frase.length > max) {
      const corte = Math.max(frase.lastIndexOf(", ", max), frase.lastIndexOf(" ", max));
      const fim = corte > 40 ? corte + 1 : max;
      if (atual) empurrar();
      pedacos.push(frase.slice(0, fim).trim());
      frase = frase.slice(fim).trim();
    }
    if (!frase) continue;
    if (atual && (atual + " " + frase).length > max) empurrar();
    atual = atual ? `${atual} ${frase}` : frase;
  }
  empurrar();
  return pedacos;
}

const ehPtBr = (v) => /^pt[-_]BR/i.test(v?.lang || "");
const ehPt = (v) => /^pt/i.test(v?.lang || "");

export function escolherVozPtBr(vozes = [], nomeSalvo = "") {
  const lista = Array.isArray(vozes) ? vozes.filter(Boolean) : [];
  if (!lista.length) return null;
  return (
    lista.find((v) => nomeSalvo && v.name === nomeSalvo) ||
    lista.find((v) => ehPtBr(v) && v.localService) ||
    lista.find(ehPtBr) ||
    lista.find((v) => ehPt(v) && v.localService) ||
    lista.find(ehPt) ||
    lista.find((v) => v.default) ||
    lista[0]
  );
}

export function mensagemErroVoz(codigo) {
  switch (codigo) {
    case "sem-suporte":
      return "Este aparelho/navegador não tem voz de saída. Abra o Hermes no Chrome atualizado.";
    case "sem-voz":
      return "Nenhuma voz em português encontrada. Nas configurações do Android, instale a voz em português do Google e tente de novo.";
    case "not-allowed":
    case "audio-busy":
      return "O Android bloqueou a voz agora. Toque em Ouvir de novo, com o volume de mídia ligado.";
    case "network":
      return "A voz escolhida precisa de internet e falhou. Escolha outra voz no menu Mais: texto, voz e tela.";
    case "synthesis-failed":
    case "synthesis-unavailable":
      return "O aparelho não conseguiu falar. Confira se há voz em português instalada no Android.";
    default:
      return "Não consegui falar agora. Toque em Ouvir de novo; se repetir, confira a voz em português nas configurações do Android.";
  }
}

const synthPadrao = () => (typeof window !== "undefined" ? window.speechSynthesis : null);
const utterancePadrao = () => (typeof SpeechSynthesisUtterance !== "undefined" ? SpeechSynthesisUtterance : null);

// Destrava a voz dentro de um toque do usuário (exigência de autoplay):
// sem isso, a fala automática da resposta pode ser bloqueada em silêncio.
export function desbloquearVoz({ synth = synthPadrao(), Utterance = utterancePadrao() } = {}) {
  if (!synth?.speak || !Utterance) return false;
  try {
    const u = new Utterance(".");
    u.volume = 0.01;
    u.lang = "pt-BR";
    synth.speak(u);
    return true;
  } catch { return false; }
}

export function falarTexto(texto, {
  synth = synthPadrao(),
  Utterance = utterancePadrao(),
  voz = null,
  velocidade = 1.1,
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
  let restantes = pedacos.length;
  let falhou = false;
  const falarPedacos = () => {
    for (const pedaco of pedacos) {
      const u = new Utterance(pedaco);
      if (voz) { u.voice = voz; u.lang = voz.lang || "pt-BR"; }
      else u.lang = "pt-BR";
      u.rate = velocidade;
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
  return { ok: true, pedacos: pedacos.length };
}

export function pararFala(synth = synthPadrao()) {
  try { synth?.cancel(); } catch { /* sem voz */ }
}
