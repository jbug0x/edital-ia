# Prepara o ambiente de desenvolvimento. Pode ser rodado de novo sem perder dados.
#   powershell -ExecutionPolicy Bypass -File infra\scripts\preparar.ps1
. (Join-Path $PSScriptRoot 'comum.ps1')

Push-Location (Join-Path $PSScriptRoot '../..')
try {
    Assert-Programa node 'Instale o Node.js 24 LTS: https://nodejs.org'
    Assert-Programa docker 'Instale o Docker Desktop e abra o programa.'

    $versao = [version]((node --version) -replace '^v', '')
    if ($versao -lt [version]'22.12.0') {
        throw "O Node $versao é antigo. Instale o Node.js 24 LTS: https://nodejs.org"
    }
    Invoke-Passo 'Conferir se o Docker está aberto' { docker version --format '{{.Server.Version}}' }

    if (Test-Path .env) {
        Write-Host '==> O .env já existe e foi mantido' -ForegroundColor Cyan
    } else {
        Copy-Item .env.example .env
        Write-Host '==> .env criado a partir do .env.example' -ForegroundColor Cyan
    }

    Invoke-Passo 'Instalar as dependências' { & $Npm ci }
    Invoke-Passo 'Subir o Postgres' { docker compose up -d --wait postgres }
    Invoke-Passo 'Criar os papéis do banco' { & $Npm run banco:preparar }
    Invoke-Passo 'Aplicar as migrations' { & $Npm run banco:migrar }

    Write-Host 'Pronto. Rode "npm.cmd run dev" e abra http://localhost:3000' -ForegroundColor Green
} finally {
    Pop-Location
}
