#!/usr/bin/env bash
# Uso: printf '%s\n' "$VALOR" | bash atualizar-env-segredo.sh NOME /caminho/.env
# Valor so por stdin, nunca impresso. So nomes da lista abaixo.
set -euo pipefail
umask 077
nome="${1:-}"; env_file="${2:-.env}"
case "$nome" in
  HERMES_VAPID_PUBLIC_KEY|HERMES_VAPID_PRIVATE_KEY|HERMES_VAPID_SUBJECT) ;;
  *) echo "Nome nao permitido." >&2; exit 2 ;;
esac
IFS= read -r valor || true
valor="${valor%$'\r'}"
if [ -z "$valor" ]; then echo "$nome nao configurada; .env mantido."; exit 0; fi
if [ "$nome" = "HERMES_VAPID_SUBJECT" ]; then
  [[ "$valor" =~ ^(mailto:[^[:space:]@]+@[^[:space:]@]+|https://[^[:space:]]+)$ ]] || { echo "$nome invalida; .env nao alterado." >&2; exit 2; }
else
  [[ "$valor" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "$nome invalida; .env nao alterado." >&2; exit 2; }
fi
env_dir="$(dirname "$env_file")"; mkdir -p "$env_dir"; touch "$env_file"; chmod 600 "$env_file"
tmp_file="$(mktemp "$env_dir/.env.tmp.XXXXXX")"; trap 'rm -f "$tmp_file"' EXIT
awk -v n="$nome" '$0 !~ "^[[:space:]]*(export[[:space:]]+)?" n "[[:space:]]*="' "$env_file" > "$tmp_file"
printf '%s=%s\n' "$nome" "$valor" >> "$tmp_file"
chmod 600 "$tmp_file"; mv "$tmp_file" "$env_file"; trap - EXIT
echo "$nome configurada no servidor (valor nao exibido)."
