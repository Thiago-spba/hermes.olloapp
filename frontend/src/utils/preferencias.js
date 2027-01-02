export const CHAVES_PREFERENCIAS = {
  ajudante: "hermes-ajudante",
  estudo: "hermes-modo-estudo",
  aula: "hermes-modo-aula",
  base: "hermes-base-conhecimento",
  telaAtiva: "hermes-tela-ativa",
  vozAutomatica: "hermes-voz-automatica",
  rascunho: "hermes-rascunho",
  rolagem: "hermes-rolagem-conversa",
};

export const lerBooleanoSalvo = (valor, padrao = false) => {
  if (valor === "1" || valor === "true" || valor === true) return true;
  if (valor === "0" || valor === "false" || valor === false) return false;
  return padrao;
};

export const salvarBooleano = (storage, chave, valor) => {
  try { storage?.setItem(chave, valor ? "1" : "0"); } catch { /* aparelho sem armazenamento */ }
};

export const lerBooleano = (storage, chave, padrao = false) => {
  try { return lerBooleanoSalvo(storage?.getItem(chave), padrao); }
  catch { return padrao; }
};

// Aula e Ajudante não trabalham juntos: o último ligado vence, como já era.
export const modosSemConflito = ({ estudo = false, aula = false, ajudante = false } = {}) => ({
  estudo: Boolean(estudo),
  aula: Boolean(aula),
  ajudante: aula ? false : Boolean(ajudante),
});
