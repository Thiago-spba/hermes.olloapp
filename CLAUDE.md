# Regras para quem mexer neste projeto (pessoa ou IA)

Projeto: Hermes AI Agent (chat de IA próprio). Veja `README.md` e `docs/PUBLICAR.md`.

## Publicação no servidor (obrigatório)
- Publicar o backend **somente** com `deploy-servidor.ps1` (backup, `npm ci`, teste, reinício condicional, rollback).
- **Nunca** rodar `npm install` no servidor nem reiniciar o PM2 sem passar por `backend/scripts/smoke-test.mjs`.
- O servidor é atualizado só pelo dono, rodando o comando que a IA prepara. A IA não tem acesso SSH.
- Depois de qualquer publicação, confirmar com uma pergunta real no chat (login + IA respondendo).

## Ao mudar dependências ou código do backend
- Rodar `node scripts/smoke-test.mjs` (em `backend/`) antes de enviar. Deve terminar com `TUDO OK`.
- Se adicionar biblioteca ou função nova de biblioteca, incluir uma checagem no smoke-test.
- Commitar `package.json` **e** `package-lock.json` juntos.
- Usar `getAuth()` de `firebase-admin/auth` (o `admin.auth()` antigo não existe na v14).

## Segurança (repositório público)
- Nunca colocar no GitHub: chaves, `.env`, `firebase-adminsdk.json`, IP do servidor, caminho da chave SSH, e-mails ou dados de usuários.
- O Quebra-Galho (IA gratuita) só recebe a conversa, sem nome, memória ou dados pessoais.

## Preferências do dono
- Português simples e claro, um passo de cada vez, comandos prontos para copiar no PowerShell.
- Mostrar "como vai ficar" antes de mudar algo que já existe.
- Branch de trabalho vai para `master`; o site publica pela branch `publicar` com aprovação do ambiente `producao`.
