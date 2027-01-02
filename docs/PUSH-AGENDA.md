# Push da agenda (app fechado)

Aviso no aparelho mesmo com Hermes fechado ou em outra tela. A notificacao
e generica ("Voce tem um compromisso agora") para nao expor o titulo na tela
bloqueada; tocar abre o Hermes no pop-up Feito / Adiar 1 hora / Ignorar hoje.

## Ativar (uma vez, pelo dono)

1. Gerar o par VAPID no proprio computador (nao em site de terceiros):
   `cd backend && npm ci && node scripts/gerar-vapid.mjs`
   Cria `vapid-hermes.txt` (valores nao impressos na tela).
2. No GitHub: repositorio > Settings > Secrets and variables > Actions >
   New repository secret. Criar os tres, colando so la:
   `HERMES_VAPID_PUBLIC_KEY`, `HERMES_VAPID_PRIVATE_KEY`,
   `HERMES_VAPID_SUBJECT` (mailto:contato@olloapp.com.br).
3. Guardar copia no gerenciador de senhas e apagar `vapid-hermes.txt`.
   Trocar o par depois invalida as assinaturas: cada aparelho ativa de novo.
4. Publicar servidor + site (fluxo normal, aprovacao `producao`). O deploy
   sincroniza os tres segredos para o `.env` do servidor sem exibir valores.
5. No celular: Hermes > Minha agenda > "Ativar aviso neste aparelho
   (app fechado)" > Permitir. Repetir em cada aparelho/conta.

## Como funciona / limites

- Assinatura por usuario+aparelho no servidor; servidor verifica a cada
  30s e dispara no horario (adiar/ignorar/repetir respeitados), uma vez por
  ocorrencia, mesmo apos reiniciar.
- Android/Chrome PWA: funciona com app fechado. Se o Android matar o
  navegador ou bloquear notificacao/bateria, pode atrasar.
- Diagnostico logado mostra `pushAgenda.configurado` e nomes sim/nao.
