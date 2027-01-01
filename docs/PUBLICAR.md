# 🚀 Como publicar o Hermes (passo a passo)

> Leia isto antes de atualizar o servidor. Existe para não repetir o erro de 02/12/2026.

## Regra de ouro
**Nunca** rode `npm install` direto no servidor e **nunca** reinicie sem testar. Use sempre o script `deploy-servidor.ps1`.

## Servidor (backend)
No PowerShell, na pasta do projeto:

```powershell
$env:HERMES_SSH_KEY = "caminho\da\sua\chave.key"
$env:HERMES_SRV     = "usuario@endereco-do-servidor"
git pull origin master
.\deploy-servidor.ps1
```

O script faz sozinho:
1. Baixa o código mais novo.
2. Faz **backup** no servidor.
3. Copia os arquivos.
4. Instala as versões **exatas** (`npm ci`) e roda o **teste automático** (`backend/scripts/smoke-test.mjs`).
5. **Só reinicia se o teste passar.** Se falhar, volta sozinho ao backup e o Hermes continua funcionando.

Resultado esperado: `TESTE OK` → `online` → `Publicado com sucesso`.

## Pacote único (caminho normal)
Backend + site juntos: merge em `master`, depois enviar `master` para a
branch `publicar-pacote`. O workflow `publicar-pacote.yml` pede **uma**
aprovação do ambiente `producao`, roda testes, publica o backend com
backup/smoke/rollback e depois gera e publica o site.
Os workflows antigos (`publicar-servidor.yml` e `publicar-site.yml`) ficaram
manuais/legado para emergência; não use os dois para o mesmo pacote.

## Diagnóstico do Quebra-Galho (sem segredos)
Logado no Hermes, `GET /api/diagnostico/quebra-galho` mostra só nomes de
variáveis e sim/não de configuração das rotas gratuitas. Para a imagem do
Quebra-Galho funcionar: FreeLLMAPI com modelo Vision gratuito habilitado no
painel (limite da chave OpenRouter em US$ 1) e/ou `OPENROUTER_API_KEY`
cadastrada direto no `backend/.env` do servidor pelo Thiago.

## Depois de publicar (30 segundos)
Abra o Hermes e faça uma pergunta. O teste cobre o código, mas o olho humano confirma.

## Por que isso existe (lição de 02/12/2026)
Ao instalar uma biblioteca nova no servidor com `npm install`, o `firebase-admin` foi atualizado junto e a forma antiga de chamar o login parou de existir. Resultado: **toda pergunta dava "Token inválido"** até corrigir. Os servidores das IAs estavam todos normais; o problema era só o login.

## Ao mexer no código
- Adicionou uma biblioteca nova ou passou a usar uma função nova de uma biblioteca? **Adicione uma checagem em `backend/scripts/smoke-test.mjs`.**
- Teste local antes: `cd backend && node scripts/smoke-test.mjs`.
- Mudou `package.json`? Rode `npm install` **no seu computador**, confira e envie também o `package-lock.json`.

## Se algo der errado
- Backups ficam no servidor em `/home/ubuntu/hermes/backups/` (guarda os 5 últimos).
- Para saber por que o login recusou, veja o log: procure linhas com `[auth]`.
- Falha de conexão (`Connection timed out`): espere 1 minuto e tente de novo; nada foi alterado.
