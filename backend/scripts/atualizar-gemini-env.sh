#!/usr/bin/env bash
# Le a chave Gemini somente da entrada padrao (stdin), sem argumento e sem
# imprimir o valor. Atualiza apenas GEMINI_API_KEY no .env informado,
# preservando todas as outras variaveis. Repetir com a mesma chave e seguro.
set -euo pipefail
umask 077

env_file="${1:-.env}"
IFS= read -r gemini_key || true
gemini_key="${gemini_key%$'\r'}"

if [ -z "$gemini_key" ]; then
  echo "GEMINI_API_KEY nao configurada; .env mantido."
  exit 0
fi

# Formato esperado das chaves do Google AI Studio (sem espacos nem aspas).
# A mensagem de erro nunca inclui o valor recebido.
if ! [[ "$gemini_key" =~ ^[A-Za-z0-9._-]{20,}$ ]]; then
  echo "GEMINI_API_KEY em formato invalido; .env nao alterado." >&2
  exit 2
fi

env_dir="$(dirname "$env_file")"
mkdir -p "$env_dir"
touch "$env_file"
chmod 600 "$env_file"

tmp_file="$(mktemp "$env_dir/.env.tmp.XXXXXX")"
trap 'rm -f "$tmp_file"' EXIT

# Remove somente linhas antigas da mesma variavel (com ou sem export).
awk '!/^[[:space:]]*(export[[:space:]]+)?GEMINI_API_KEY[[:space:]]*=/' \
  "$env_file" > "$tmp_file"
printf 'GEMINI_API_KEY=%s\n' "$gemini_key" >> "$tmp_file"
chmod 600 "$tmp_file"
mv "$tmp_file" "$env_file"
trap - EXIT

echo "GEMINI_API_KEY configurada no servidor (valor nao exibido)."
