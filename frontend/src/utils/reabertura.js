// Reabertura rápida + atualização que realmente entra.
// Voltar ao Hermes mostra a tela guardada na hora, mas versão nova
// publicada tem que entrar sem limpar cache nem deslogar: a busca de
// atualização roda ao abrir, ao voltar para a tela e ao reconectar,
// com trava curta só para não repetir à toa. Quando a versão nova
// entra, a página recarrega uma única vez (login, conversa e
// rascunho guardados voltam como estavam).

export const INTERVALO_ATUALIZACAO_SW_MS = 5 * 60 * 1000;

// Trava contra recarregar em loop: no máximo uma recarga automática
// por janela. Se outra publicação sair logo em seguida, o HTML novo
// já fica guardado e entra na próxima abertura natural.
export const INTERVALO_RECARGA_NOVA_VERSAO_MS = 30 * 1000;

export const deveProcurarAtualizacao = (ultimaBusca, agora = Date.now()) => {
  const ultima = Number(ultimaBusca);
  if (!Number.isFinite(ultima) || ultima <= 0) return true;
  return agora - ultima >= INTERVALO_ATUALIZACAO_SW_MS;
};

export const deveRecarregarNovaVersao = (ultimaRecarga, agora = Date.now()) => {
  const ultima = Number(ultimaRecarga);
  if (!Number.isFinite(ultima) || ultima <= 0) return true;
  return agora - ultima >= INTERVALO_RECARGA_NOVA_VERSAO_MS;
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
