# Etapa 3 — OpenRouter direto e segurança do guardado

## Item 9 — Lu e Supremo
Resolvidos pelo Thiago. Nenhuma senha é pedida, lida ou registrada aqui.

## Item 10 — OpenRouter direto no Quebra-Galho
A rota já existe no código e só acorda quando a chave está no servidor:

- Caminho pelo celular: GitHub do repositório → **Settings → Secrets and
  variables → Actions → New repository secret**. Nome exato:
  `OPENROUTER_API_KEY`. Cole o valor somente nessa tela secreta do GitHub.
  Nunca cole no chat, em foto, no código ou em commit.
- Na publicação aprovada do servidor, o workflow lê
  `secrets.OPENROUTER_API_KEY`, envia o valor por SSH cifrado na entrada
  padrão (stdin) e `backend/scripts/atualizar-openrouter-env.sh` atualiza
  somente essa variável em `backend/.env`, preservando as outras, com
  permissão `600`, sem imprimir o valor no log. Repetir a publicação com a
  mesma chave não duplica a linha.
- Se o segredo estiver vazio/ausente, a publicação mantém o `.env` atual e
  apenas avisa pelo nome da variável.
- Modelo padrão `openrouter/free`; o código recusa qualquer modelo que não
  seja `openrouter/free` ou terminado em `:free`, então não cai em pago.
- Ordem das reservas gratuitas: FreeLLMAPI Vision → OpenRouter direto →
  Cloudflare → Google Flash-Lite, girando o ponto de partida.
- Diagnóstico logado mostra só nome da variável e Sim/Não, nunca a chave.
- No painel da OpenRouter, crie a chave com nome `Hermes` e limite baixo
  (ex.: US$ 1). A chave aparece uma vez: copie direto para o GitHub Secrets
  ou para o gerenciador de senhas.
- Rotação: crie outra chave na OpenRouter, substitua o valor no GitHub
  Secrets e publique o servidor novamente; depois apague a chave antiga na
  OpenRouter.

## Item 11 — Criptografia do que fica guardado
- Campos sensíveis do SQLite do servidor (mensagens do servidor, memória,
  perfil, grade, agenda, Base de Conhecimento e índice) são gravados com
  AES-256-GCM quando `HERMES_DATA_ENCRYPTION_KEY` existe no servidor
  (32 bytes em base64 ou 64 hex; gere com `openssl rand -base64 32`).
- A chave é do dono: guarde uma cópia fora do servidor. Sem ela, o dado
  cifrado não abre — não existe recuperação pelo Hermes.
- Migração: na subida, dados antigos em texto são cifrados numa transação;
  se algo falhar, volta tudo e nada fica pela metade. Rotação: nova chave em
  `HERMES_DATA_ENCRYPTION_KEY`, antiga em `HERMES_DATA_ENCRYPTION_KEY_OLD`
  por um período; o Hermes regrava com a nova e a antiga pode ser apagada.
- Sem a variável, o Hermes continua como antes (texto no banco) e o
  diagnóstico mostra "Criptografia no servidor: Não". Não finge proteção.

### Limites honestos
- Isto protege o banco parado e cópias/backup dele. **Não é criptografia
  de ponta a ponta**: com o servidor ligado, ele abre o texto para montar
  o contexto, e a IA escolhida recebe a pergunta em texto para responder.
- Conversas, projetos e notas da tela ficam no Firestore (Google) e ainda
  não são cifrados por esta etapa. Cifrar isso com senha só do usuário é
  possível, mas exige decisão: senha esquecida = histórico inacessível, e
  cada aparelho precisaria desbloquear. Não foi ligado sem essa decisão.
- Conversa anônima (etapa 2) continua sendo o caminho para não guardar.

## Item 12 — Teste completo
Testes automáticos de backend e frontend + build antes de publicar; depois
de publicar, reteste em produção item a item (funcionou / não funcionou /
falta testar), sem apagar conversa real e sem gastar IA paga além de
perguntas curtas combinadas.

### Bloqueio atual de ativação
O GitHub App usado pela Luzi não tem permissão `workflows`, então ele não
consegue alterar `.github/workflows/publicar-servidor.yml` (erro 403 exato:
"refusing to allow a GitHub App to create or update workflow ... without
`workflows` permission"). O workflow completo e testado sintaticamente está
em `docs/workflows-pacote/publicar-servidor-openrouter.yml.txt`. Para ativar,
Thiago precisa mover/copiar esse conteúdo para
`.github/workflows/publicar-servidor.yml` na interface autenticada do GitHub
(ou conceder a permissão Workflows ao App), criar o segredo
`OPENROUTER_API_KEY` e só então aprovar a publicação do servidor. Até lá, o
script e a documentação ficam prontos, mas a sincronização não está ativa.
