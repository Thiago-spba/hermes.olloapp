# Workflows do pacote (mover para .github/workflows)

A integracao GitHub usada pela Luzi nao tem permissao de gravar em
`.github/workflows` (erro 403). Por isso os tres arquivos prontos estao aqui
como `.yml.txt`. Antes de publicar o pacote, pelo navegador logado do
Thiago: copiar cada conteudo para `.github/workflows/<nome>.yml`
(criando `publicar-pacote.yml` e atualizando os dois antigos para manual).
Depois disso, o caminho normal e branch `publicar-pacote` com uma aprovacao
do ambiente `producao`.
