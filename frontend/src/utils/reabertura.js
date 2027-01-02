// Reabertura rápida: voltar ao Hermes não pode virar uma atualização forçada.
// A versão nova é procurada de tempos em tempos e entra na próxima abertura
// natural; a conversa guardada no aparelho aparece primeiro e só é trocada
// pela cópia do servidor se a pessoa ainda não mexeu nela.

export const INTERVALO_ATUALIZACAO_SW_MS = 6 * 60 * 60 * 1000;

export const deveProcurarAtualizacao = (ultimaBusca, agora = Date.now()) => {
  const ultima = Number(ultimaBusca);
  if (!Number.isFinite(ultima) || ultima <= 0) return true;
  return agora - ultima >= INTERVALO_ATUALIZACAO_SW_MS;
};

export const assinaturaMensagens = (messages) => JSON.stringify(
  (Array.isArray(messages) ? messages : []).map((m) => [
    m?.role || "",
    typeof m?.content === "string" ? m.content : JSON.stringify(m?.content ?? ""),
    m?.time || "",
  ]),
);

// A cópia fresca do servidor só substitui a do aparelho quando é a mesma
// conversa, mudou de verdade e a tela continua exatamente como foi retomada
// (sem mensagem nova, sem envio em andamento e fora do modo anônimo).
export const podeAplicarConversaAtualizada = ({
  conversaRetomada,
  conversationId,
  messages,
  isLoading = false,
  anonymous = false,
  messagesAtualizadas,
} = {}) => {
  if (!conversaRetomada?.id || conversaRetomada.id !== conversationId) return false;
  if (isLoading || anonymous) return false;
  if (assinaturaMensagens(messages) !== conversaRetomada.assinatura) return false;
  return assinaturaMensagens(messagesAtualizadas) !== conversaRetomada.assinatura;
};
