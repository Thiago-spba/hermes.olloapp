# Publica o backend no servidor com seguranca: backup -> copia -> instala versoes exatas -> teste -> reinicia.
# Se o teste falhar, volta sozinho ao backup e NAO reinicia.
# Antes de usar, defina (uma vez por janela do PowerShell):
#   $env:HERMES_SSH_KEY = "caminho\da\chave.key"
#   $env:HERMES_SRV     = "usuario@endereco-do-servidor"
# Uso:  .\deploy-servidor.ps1

$ErrorActionPreference = "Stop"
$key = $env:HERMES_SSH_KEY; $srv = $env:HERMES_SRV
if (-not $key -or -not $srv) { Write-Host "Defina HERMES_SSH_KEY e HERMES_SRV antes (veja o topo deste arquivo)." -ForegroundColor Red; exit 1 }
$raiz = $PSScriptRoot
$dest = "/home/ubuntu/hermes/backend"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"

Write-Host "1/5 Baixando o codigo mais novo..." -ForegroundColor Cyan
git -C $raiz pull origin master
if ($LASTEXITCODE -ne 0) { Write-Host "git pull falhou." -ForegroundColor Red; exit 1 }

Write-Host "2/5 Fazendo backup no servidor..." -ForegroundColor Cyan
$bk = "cd $dest && mkdir -p ../backups && tar czf ../backups/deploy-$stamp.tgz src scripts package.json package-lock.json 2>/dev/null; ls ../backups | tail -n 3"
($bk -replace "`r","") | ssh -i $key $srv "bash -s"
if ($LASTEXITCODE -ne 0) { Write-Host "Nao consegui falar com o servidor (nada foi alterado). Tente de novo em 1 minuto." -ForegroundColor Red; exit 1 }

Write-Host "3/5 Copiando arquivos..." -ForegroundColor Cyan
scp -i $key "$raiz\backend\package.json" "$raiz\backend\package-lock.json" "${srv}:$dest/"
if ($LASTEXITCODE -ne 0) { Write-Host "Copia falhou (nada foi reiniciado). Tente de novo em 1 minuto." -ForegroundColor Red; exit 1 }
scp -i $key -r "$raiz\backend\src" "$raiz\backend\scripts" "${srv}:$dest/"
if ($LASTEXITCODE -ne 0) { Write-Host "Copia falhou (nada foi reiniciado). Tente de novo em 1 minuto." -ForegroundColor Red; exit 1 }

Write-Host "4/5 Instalando versoes exatas e testando..." -ForegroundColor Cyan
$remoto = @"
cd $dest
npm ci --omit=dev 2>&1 | tail -n 2
if node --import dotenv/config scripts/smoke-test.mjs 2>&1 | grep -v injected | tee /tmp/smoke.txt | tail -n 25 | grep -q "TUDO OK"; then
  echo "TESTE OK"
else
  cat /tmp/smoke.txt | grep -E "FALHA|RESULTADO"
  echo "TESTE FALHOU - voltando ao backup anterior"
  rm -rf src scripts && tar xzf ../backups/deploy-$stamp.tgz && npm ci --omit=dev 2>&1 | tail -n 1
  exit 3
fi
pm2 restart all --update-env > /dev/null 2>&1
sleep 2
pm2 list | grep -E "online|errored"
ls ../backups/deploy-*.tgz | head -n -5 | xargs -r rm -f
"@
($remoto -replace "`r","") | ssh -i $key $srv "bash -s"
if ($LASTEXITCODE -eq 3) { Write-Host "5/5 NAO publicado: o teste falhou e o servidor voltou ao estado anterior." -ForegroundColor Red; exit 1 }
if ($LASTEXITCODE -ne 0) { Write-Host "5/5 Falha de conexao com o servidor: nada foi reiniciado. Tente de novo em 1 minuto." -ForegroundColor Red; exit 1 }
Write-Host "5/5 Publicado com sucesso." -ForegroundColor Green
