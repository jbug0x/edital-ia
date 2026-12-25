# Confere o código antes de um commit. Com -Banco, roda também os testes que usam o Postgres.
#   powershell -ExecutionPolicy Bypass -File infra\scripts\verificar.ps1
#   powershell -ExecutionPolicy Bypass -File infra\scripts\verificar.ps1 -Banco
param([switch] $Banco)

. (Join-Path $PSScriptRoot 'comum.ps1')

Push-Location (Join-Path $PSScriptRoot '../..')
try {
    Invoke-Passo 'Lint' { & $Npm run lint }
    Invoke-Passo 'Tipos' { & $Npm run tipos }
    Invoke-Passo 'Testes de unidade' { & $Npm run teste }
    if ($Banco) {
        Invoke-Passo 'Testes de banco' { & $Npm run teste:banco }
    }
    Write-Host 'Tudo certo.' -ForegroundColor Green
} finally {
    Pop-Location
}
