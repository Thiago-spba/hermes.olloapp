// O content salvo no historico nem sempre e string: conversas antigas podem
// ter array de blocos ({type:"text",text}) ou outro formato. A tela usa
// includes/match/replace, entao normaliza aqui para nunca derrubar o app
// (tela escura em branco depois do login ao retomar a conversa).
export const textoDaMensagem = (content) => {
  if (!content) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return (
      content
        .filter((c) => c && (c.type === "text" || typeof c.text === "string"))
        .map((c) => c.text || "")
        .join(" ")
        .trim() || "[imagem]"
    );
  }
  if (typeof content === "object" && typeof content.text === "string") return content.text;
  return String(content);
};
