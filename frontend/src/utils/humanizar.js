export const MODOS_HUMANIZAR = ["off", "free", "same"];

export const modoHumanizarValido = (valor, legado) => {
  if (MODOS_HUMANIZAR.includes(valor)) return valor;
  // Antes era liga/desliga: ligado significava humanizar gratuito.
  return legado === "1" || legado === true ? "free" : "off";
};

export const textoHumanizar = (modo, modelKey) => {
  if (modo === "same") {
    return modelKey === "thiago-quebra-galho"
      ? "Humanizar fica desligado no Quebra-Galho."
      : "A resposta é reescrita pela mesma IA escolhida. Se ela for paga, usa um pouco mais do crédito dela e não passa por IA gratuita.";
  }
  if (modo === "free") {
    return "A resposta é reescrita por IA gratuita (Groq ou Mistral), mesmo se a IA escolhida for paga. Consome cota gratuita e demora mais.";
  }
  return "A resposta chega como a IA escreveu, sem reescrita.";
};
