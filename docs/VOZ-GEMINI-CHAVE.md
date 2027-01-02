# Voz Gemini — colocar a chave (so o Thiago)

A voz do botao **Ouvir** usa a chave `GEMINI_API_KEY` no servidor.
A chave nunca passa pelo chat: o Thiago cria e cola direto no GitHub.

## Passo a passo

1. Criar a chave: https://aistudio.google.com/apikey
   (**Create API key** e copiar).
2. Colocar no GitHub Secrets:
   https://github.com/Thiago-spba/hermes.olloapp/settings/secrets/actions/new
   - **Name:** `GEMINI_API_KEY`
   - **Secret:** colar a chave copiada
   - **Add secret**
3. Publicar o servidor (branch `publicar-servidor`, aprovar `producao`).
   O workflow sincroniza a chave para o `.env` do servidor sem exibir
   o valor e reinicia o Hermes.
4. Conferir no Hermes: **Mais ferramentas → Diagnostico** deve mostrar
   a voz Gemini como **Sim** (so o nome, nunca o valor), e o botao
   **Ouvir** deve falar em portugues do Brasil.

Se o segredo ainda nao existir, a publicacao nao apaga nada: o `.env`
do servidor fica como esta e a voz continua avisando que nao esta
configurada.
