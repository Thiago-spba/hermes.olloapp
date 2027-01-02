import gerarTitulo from "./titulo.js";
import { textoDaMensagem } from "./mensagemTexto.js";

export const TITULOS_VAZIOS = new Set(["", "Nova conversa", "Conversa sem título"]);
const FONTES_FINAIS = new Set(["manual", "resumo", "aula"]);
const BOAS_VINDAS = /^Não há problema sem solução/;

const textoUtilUsuario = (content) => {
  const texto = textoDaMensagem(content).replace(/\s+/g, " ").trim();
  if (!texto || texto === "[imagem]" || /^🎙️?\s*Audio$/i.test(texto)) return "";
  return texto.replace(/\n*🎙️?\s*Audio$/i, "").trim();
};

export const primeiraTroca = (messages) => {
  const lista = Array.isArray(messages) ? messages : [];
  const usuario = lista.find((m) => m?.role === "user");
  const resposta = lista.find(
    (m) => m?.role === "assistant" && textoDaMensagem(m.content).trim() &&
      !BOAS_VINDAS.test(textoDaMensagem(m.content).trim()),
  );
  if (!usuario || !resposta) return null;
  const pergunta = textoUtilUsuario(usuario.content);
  return {
    pergunta: pergunta || "Conversa iniciada com imagem ou áudio. Resuma pelo assunto da resposta.",
    resposta: textoDaMensagem(resposta.content).replace(/\n*⟦VIA:[^⟧]*⟧\s*$/i, "").trim(),
    modelKey: resposta.modelKey || null,
  };
};

export const ehQuebraGalho = (messages) => {
  const troca = primeiraTroca(messages);
  return troca?.modelKey === "thiago-quebra-galho" || /⟦VIA:/.test(troca?.resposta || "") ||
    (Array.isArray(messages) && messages.some((m) => m?.role === "assistant" && /⟦VIA:/.test(textoDaMensagem(m.content))));
};

export const tituloAula = (messages) => {
  const lista = Array.isArray(messages) ? messages : [];
  for (const m of lista) {
    if (m?.role !== "assistant") continue;
    const texto = textoDaMensagem(m.content);
    if (!/^\s*T[ÍI]TULO:/i.test(texto)) continue;
    const titulo = gerarTitulo([m]);
    if (titulo && !TITULOS_VAZIOS.has(titulo)) return titulo;
  }
  return null;
};

// Conversas antigas nao tem titleSource. Nelas, so e seguro corrigir quando
// o titulo gravado e exatamente o automatico local derivado das mensagens;
// qualquer outro texto pode ser resumo bom ou edicao manual e fica intacto.
export const tituloPodeSerCorrigido = (conv) => {
  if (!conv) return false;
  if (FONTES_FINAIS.has(conv.titleSource)) return false;
  if (conv.titleSource === "auto") return true;
  const titulo = typeof conv.title === "string" ? conv.title.trim() : "";
  if (TITULOS_VAZIOS.has(titulo)) return true;
  return titulo === gerarTitulo(conv.messages);
};

export const precisaTituloResumo = (conv) => {
  if (!tituloPodeSerCorrigido(conv)) return false;
  if (ehQuebraGalho(conv.messages) || tituloAula(conv.messages)) return false;
  return Boolean(primeiraTroca(conv.messages));
};

export const tituloLocalParaSalvar = (messages) => {
  const aula = tituloAula(messages);
  if (aula) return { title: aula, titleSource: "aula" };
  return { title: gerarTitulo(messages), titleSource: "auto" };
};
