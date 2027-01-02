// Abertura com animação (Órbita Veloz) por pelo menos 3 segundos,
// carregando o app por trás ao mesmo tempo — rápida e eficiente,
// sem esperar a animação para começar a carregar.
// Sair para outro app e voltar mantém a mesma página, sem atualizar
// nem recarregar: versão nova publicada entra na abertura seguinte,
// nunca no meio do uso. A busca de atualização roda só ao abrir.

export const INTERVALO_ATUALIZACAO_SW_MS = 5 * 60 * 1000;

export const TEMPO_MINIMO_ABERTURA_MS = 3000;

// Quanto ainda falta para a animação de abertura completar o tempo
// mínimo, a partir do instante em que ela apareceu na tela.
export const tempoRestanteAbertura = (inicio, agora = performance.now()) => {
  const comeco = Number(inicio);
  if (!Number.isFinite(comeco) || comeco < 0) return TEMPO_MINIMO_ABERTURA_MS;
  return Math.max(0, TEMPO_MINIMO_ABERTURA_MS - (agora - comeco));
};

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
