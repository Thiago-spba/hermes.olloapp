// Botão Ouvir de cada resposta: lê o texto do Hermes em pt-BR usando a
// voz do aparelho. Sem menu de voz: a voz pt-BR é escolhida aqui, na hora
// do toque, preferindo voz local (não depende de internet). No Android/PWA
// fala longa numa utterance só para ou nem começa, e cancel()+speak() no
// mesmo instante engole a fala: por isso pedaços curtos e pequena espera
// após cancelar. Erro volta para a tela avisar, nunca falha em silêncio.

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

const ehPtBr = (v) => /^pt[-_]BR(?:$|[-_])/i.test(v?.lang || "");

// Só pt-BR, nunca pt-PT nem outra língua; local antes de voz de rede.
export function escolherVozPtBr(vozes = []) {
  const lista = Array.isArray(vozes) ? vozes.filter((v) => v && ehPtBr(v)) : [];
  return lista.find((v) => v.localService) || lista[0] || null;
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
  velocidade = 1,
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
