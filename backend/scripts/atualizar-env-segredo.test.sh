#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
printf 'OUTRA=fica\nHERMES_VAPID_PUBLIC_KEY=velha\n' > "$tmp/.env"
printf '%s\n' 'nova_chave-123' | bash atualizar-env-segredo.sh HERMES_VAPID_PUBLIC_KEY "$tmp/.env" >/dev/null
grep -qx 'OUTRA=fica' "$tmp/.env"
grep -qx 'HERMES_VAPID_PUBLIC_KEY=nova_chave-123' "$tmp/.env"
printf '%s\n' 'x' | bash atualizar-env-segredo.sh NAO_PERMITIDO "$tmp/.env" 2>/dev/null && exit 1 || true
printf '\n' | bash atualizar-env-segredo.sh HERMES_VAPID_PRIVATE_KEY "$tmp/.env" >/dev/null
echo OK
