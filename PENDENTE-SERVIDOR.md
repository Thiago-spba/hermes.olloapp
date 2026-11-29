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

## Itens combinados e ainda nao feitos
- [ ] Modo Estudo melhorado (aulas + concurso): depende do "ok" do Thiago ao texto novo.
- [ ] Concurso professor SP (FGV): lista de assuntos pelo edital, acompanhamento e caderno de erros.

## Como voltar atras
Cada arquivo enviado ganha uma copia `.bak-antes-ajudante` no servidor.
