# Pendente para o servidor da Oracle (registro do que ainda nao foi enviado)

Ramo: `feature/ajudante`. Nada abaixo esta em producao ainda.
O site (frontend) e publicado por mim via ramo `publicar` + aprovacao no GitHub.
O servidor (backend) so vale depois que o Thiago roda o comando abaixo no PowerShell.

## Arquivos do backend a enviar (pasta /home/ubuntu/hermes/backend/src)
| Arquivo | Para que |
|---|---|
| routes/chat.js | Ajudante: rotas /grade e contexto com data de hoje e grade do usuario |
| services/database.js | Ajudante: tabela ajudante_grade |
| middleware/sanitize.js | Ajudante: aceitar o campo ajudanteMode |
| services/ollama.js | Modo Estudo: aulas com seguranca + estudo para o concurso (so acrescentou texto) |

## Itens combinados e ainda nao feitos
- [x] Modo Estudo melhorado (aulas + concurso), fase 1 so de instrucoes: aprovado pelo Thiago e feito.
- [ ] Concurso professor SP (FGV), fase 2: edital na Base, lista de assuntos, acompanhamento e caderno de erros.

## Como voltar atras
Cada arquivo enviado ganha uma copia `.bak-antes-ajudante` no servidor.
Site: publicar o ramo `feature/ajudante` em `publicar` depois que o servidor estiver atualizado.

## Meu perfil (questionário)
- Mesmos 4 arquivos do servidor (routes/chat.js, services/database.js, services/ollama.js) já cobrem o perfil: rotas GET/PUT/DELETE /api/chat/perfil, tabela perfil_usuario, prompt personalizado (o nome escolhido substitui "Thiago").
- Depois do servidor: publicar o site e testar em Menu > Meu perfil (salvar, conversar, apagar).

## Perfil: 2a opcao (30/11)
- Servidor: enviar routes/chat.js e services/ollama.js de novo (2a opcao de tamanho/tom/explicacao, pergunta unica na 1a resposta).
- Site: publicar depois (botao claro/escuro e 1a/2a opcao no Meu perfil).

## IA Quebra-Galho (FreeLLMAPI) - 01/12
- [x] No ar: servidor (chat.js, ollama.js, sanitize.js; .env com FREELLM_API_KEY e FREELLM_MODEL=auto) e site publicado.
- [x] Chaves do OpenRouter e do Google AI Studio cadastradas no painel do FreeLLMAPI (OpenRouter e a reserva).
- [ ] OpenRouter: baixar o limite de gasto da chave "Quebra-Galho" de $50 para $1.
- [ ] Depois (combinado): Cerebras (rapido) e, se faltar cota, Cloudflare / NVIDIA / HuggingFace.
- [ ] Anotar o "orcamento mensal de tokens" da pagina Modelos para calcular quantos prompts cabem.
- Cuidado: nao reaproveitar chaves de Groq/Mistral/Cohere (dividem a cota com as IAs atuais do Hermes).

## Mudancas de 01/12 (ja no ar)
- [x] Jr e memoria (extractMemoryFacts) passaram do Mistral (API paga) para o Groq (openai/gpt-oss-20b); reservas do Doutor e do Analiza tambem.
- [x] Quebra-Galho: se nao comecar a responder em 30 s, mostra o cartao para escolher outra IA (total 120 s).
- [x] Linha "via modelo" nas respostas do Quebra-Galho (se aparecer o texto cru, reabrir o site: cache antigo).
- [x] PDF: leitor novo (unpdf, com pdf-parse de reserva) + core-js para o Node 20 do servidor. Voz (Whisper) testada e ok.
- [x] Backups no servidor: .bak-quebra-galho, .bak-via, .bak-timeout, .bak-jr-groq, pdfService.js.bak-unpdf (apagar quando estiver tudo estavel; disco ~70%).
- [ ] Curadoria mensal agendada (dia 1, 10h17): testar IAs, voz, PDF, memoria, limites de gasto e disco.

## Publicar no servidor com seguranca (02/12)
- Causa do erro "Token invalido" de 02/12: o `npm install` no servidor atualizou o firebase-admin (v14) e o login usava a forma antiga. Corrigido (getAuth).
- Agora usar `.\deploy-servidor.ps1` (faz backup, `npm ci` com versoes exatas, roda `backend/scripts/smoke-test.mjs` e so reinicia se tudo passar; se falhar, volta sozinho).
- Evitar `npm install` direto no servidor.

