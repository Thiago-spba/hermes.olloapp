import { textoDaMensagem } from "./mensagemTexto.js";

// Normaliza dados salvos em versoes antigas para nunca derrubar a tela.
export const numeroSeguro = (valor, padrao, min, max) => {
  const n = Number(valor);
  if (!Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, n));
};

export const listaSegura = (valor) => (Array.isArray(valor) ? valor : []);

export const projetosSeguros = (valor) =>
  listaSegura(valor)
    .filter((p) => p && typeof p === "object")
    .map((p, i) => ({
      ...p,
      id: p.id ?? `projeto-antigo-${i}`,
      name: typeof p.name === "string" && p.name.trim() ? p.name : "Projeto sem nome",
      context: typeof p.context === "string" ? p.context : "",
    }));

export const mensagensSeguras = (valor) =>
  listaSegura(valor)
    .filter((m) => m && typeof m === "object")
    .map((m, i) => ({
      ...m,
      id: m.id ?? `mensagem-antiga-${i}`,
      role: ["user", "assistant", "system", "error", "thinking"].includes(m.role)
        ? m.role
        : "assistant",
      content: textoDaMensagem(m.content),
      time: typeof m.time === "string" ? m.time : "",
    }));

export const jsonSeguro = (texto, padrao) => {
  try {
    const valor = JSON.parse(texto);
    return valor ?? padrao;
  } catch {
    return padrao;
  }
};
