# Quebra-Galho e privacidade das IAs

## Card na troca de IA
- Aparece somente quando a pessoa troca de IA.
- Nao e editavel e nao salva preferencia no aparelho.
- Mostra provedor, nivel de cuidado, o que acompanha a pergunta e se a IA le imagem.
- Cancelar mantem a IA anterior; confirmar faz a troca.

## Quebra-Galho
Reservas gratuitas em rodizio, nesta ordem base:

1. Cloudflare Workers AI
2. Google Flash-Lite
3. OpenRouter gratuito (`openrouter/free` ou modelo `:free`)
4. FreeLLMAPI antigo, se ja estiver configurado no servidor

O ponto de partida gira a cada pergunta para usar um pouco de cada cota.
Se uma reserva falhar, recusar ou vier vazia, tenta a proxima. Se todas
falharem, tenta de novo com historico menor antes de pedir outra IA.

A conta OpenRouter do Thiago ja comprou credito, entao ela tem a cota
diaria ampliada dos modelos gratuitos. Mesmo assim, o codigo recusa
modelo OpenRouter pago: so `openrouter/free` ou terminado em `:free`.

## Travas
- Imagem em IA gratuita nao troca sozinha para IA paga.
- Reserva de Jr/Analiza/Senior nao cai em Doutor/Especialista/Supremo.
- No Quebra-Galho nao entram Base de Conhecimento, projeto, grade do
  Ajudante, memoria salva nem Humanizar.
- Conversa do Quebra-Galho nao gera extracao de memoria nem titulo-resumo
  por outra IA.

## Configuracao no servidor
Veja `backend/.env.example`. Sem chave nova, o caminho antigo continua:
se so houver `FREELLM_API_KEY`, o Quebra-Galho usa essa reserva.
Se `GEMINI_API_KEY` ja existir no servidor, o Google Flash-Lite entra
automaticamente. Cloudflare e OpenRouter diretos precisam das chaves
deles no `.env` do servidor; nenhuma chave vai para o GitHub.

## Imagens (circuito, eletrodo, fusivel)
- Thiago Jr e Thiago Senior: modelos atuais da Groq sao so texto; nao leem imagem.
- Thiago Analiza: texto usa Command A; imagem usa Command A Vision da Cohere,
  gratuito ate o limite da chave. Evitar foto com documento/dado pessoal.
- Quebra-Galho: imagem so vai para reserva gratuita com visao declarada:
  Cloudflare Vision, Google Flash-Lite ou OpenRouter gratuito. Reserva antiga
  FreeLLMAPI e modelo OpenRouter personalizado sem visao nao recebem a foto.
- Thiago Doutor, Especialista e Supremo: leem imagem usando credito Anthropic.
- Se a IA escolhida nao le imagem, ou a visao gratuita falhar, o Hermes avisa
  e oferece Analiza/Quebra-Galho gratis ou Doutor pago. Nunca troca sozinho
  para pago e nunca responde fingindo que viu a foto.
- Ao escolher outra IA no card de falha, texto e imagem sao reenviados juntos.
