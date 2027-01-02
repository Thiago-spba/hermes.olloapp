#!/usr/bin/env bash
# Lê a chave OpenRouter somente da entrada padrão (stdin), sem argumento e sem
# imprimir o valor. Atualiza apenas OPENROUTER_API_KEY no .env informado,
# preservando todas as outras variáveis. Repetir com a mesma chave é seguro.
set -euo pipefail
umask 077

env_file="${1:-.env}"
IFS= read -r openrouter_key || true
openrouter_key="${openrouter_key%$'\r'}"

if [ -z "$openrouter_key" ]; then
  echo "OPENROUTER_API_KEY nao configurada; .env mantido."
  exit 0
fi

# Formato esperado das chaves OpenRouter. A mensagem nunca inclui o valor.
if ! [[ "$openrouter_key" =~ ^sk-or-[A-Za-z0-9_-]+$ ]]; then
  echo "OPENROUTER_API_KEY em formato invalido; .env nao alterado." >&2
  exit 2
fi

env_dir="$(dirname "$env_file")"
mkdir -p "$env_dir"
touch "$env_file"
chmod 600 "$env_file"

tmp_file="$(mktemp "$env_dir/.env.tmp.XXXXXX")"
trap 'rm -f "$tmp_file"' EXIT

# Remove somente linhas antigas da mesma variável (com ou sem export).
awk '!/^[[:space:]]*(export[[:space:]]+)?OPENROUTER_API_KEY[[:space:]]*=/' \
  "$env_file" > "$tmp_file"
printf 'OPENROUTER_API_KEY=%s\n' "$openrouter_key" >> "$tmp_file"
chmod 600 "$tmp_file"
mv "$tmp_file" "$env_file"
trap - EXIT

echo "OPENROUTER_API_KEY configurada no servidor (valor nao exibido)."
