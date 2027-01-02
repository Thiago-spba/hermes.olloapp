#!/usr/bin/env bash
set -euo pipefail
script="$(dirname "$0")/atualizar-openrouter-env.sh"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
env_file="$tmp/.env"
printf 'OUTRA=preservar\nexport OPENROUTER_API_KEY=sk-or-antiga\nULTIMA=sim\n' > "$env_file"
printf '%s\n' 'sk-or-teste_123' | bash "$script" "$env_file" >/dev/null
printf '%s\n' 'sk-or-teste_123' | bash "$script" "$env_file" >/dev/null
grep -qx 'OUTRA=preservar' "$env_file"
grep -qx 'ULTIMA=sim' "$env_file"
test "$(grep -c '^OPENROUTER_API_KEY=' "$env_file")" = 1
grep -qx 'OPENROUTER_API_KEY=sk-or-teste_123' "$env_file"
test "$(stat -c '%a' "$env_file")" = 600
before="$(sha256sum "$env_file")"
printf '\n' | bash "$script" "$env_file" >/dev/null
test "$before" = "$(sha256sum "$env_file")"
if printf '%s\n' 'valor-invalido' | bash "$script" "$env_file" >/dev/null 2>&1; then exit 1; fi
test "$before" = "$(sha256sum "$env_file")"
echo 'atualizar-openrouter-env: OK'
