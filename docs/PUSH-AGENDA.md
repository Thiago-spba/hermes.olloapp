# Push da agenda (app fechado)

Aviso no aparelho mesmo com Hermes fechado ou em outra tela. A notificacao
e generica ("Voce tem um compromisso agora") para nao expor o titulo na tela
bloqueada; tocar abre o Hermes no pop-up Feito / Adiar 1 hora / Ignorar hoje.

## Ativar

1. Publicar servidor + site (fluxo normal, aprovacao `producao`). Na
   primeira subida o servidor gera o par VAPID sozinho e guarda no proprio
   `.env` (permissao 600); ninguem precisa gerar/copiar chave e nenhum
   valor aparece em log/chat. Deploy tambem roda
   `backend/scripts/garantir-vapid.mjs` antes do teste.
2. No celular: Hermes > Minha agenda > "Ativar aviso neste aparelho
   (app fechado)" > Permitir. Repetir em cada aparelho/conta.
3. Backup do servidor deve incluir o `.env`: trocar/perder o par invalida
   as assinaturas e cada aparelho precisa ativar de novo.

## Como funciona / limites

- Assinatura por usuario+aparelho no servidor; servidor verifica a cada
  30s e dispara no horario (adiar/ignorar/repetir respeitados), uma vez por
  ocorrencia, mesmo apos reiniciar.
- Android/Chrome PWA: funciona com app fechado. Se o Android matar o
  navegador ou bloquear notificacao/bateria, pode atrasar.
- Diagnostico logado mostra `pushAgenda.configurado` e nomes sim/nao.
