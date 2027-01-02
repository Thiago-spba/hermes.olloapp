#!/usr/bin/env bash
set -euo pipefail
script="$(dirname "$0")/atualizar-gemini-env.sh"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
env_file="$tmp/.env"
printf 'OUTRA=preservar\nexport GEMINI_API_KEY=antiga\nGEMINI_API_KEY=duplicada\nULTIMA=sim\n' > "$env_file"
printf '%s\n' 'AIzaTeste_1234567890-abc' | bash "$script" "$env_file" >/dev/null
printf '%s\n' 'AIzaTeste_1234567890-abc' | bash "$script" "$env_file" >/dev/null
grep -qx 'OUTRA=preservar' "$env_file"
grep -qx 'ULTIMA=sim' "$env_file"
test "$(grep -c '^GEMINI_API_KEY=' "$env_file")" = 1
grep -qx 'GEMINI_API_KEY=AIzaTeste_1234567890-abc' "$env_file"
test "$(stat -c '%a' "$env_file")" = 600
before="$(sha256sum "$env_file")"
printf '\n' | bash "$script" "$env_file" >/dev/null
test "$before" = "$(sha256sum "$env_file")"
if printf '%s\n' 'valor invalido com espacos' | bash "$script" "$env_file" >/dev/null 2>&1; then exit 1; fi
test "$before" = "$(sha256sum "$env_file")"
echo 'atualizar-gemini-env: OK'
