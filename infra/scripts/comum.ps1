# Funções usadas pelos outros scripts. Compatível com o Windows PowerShell 5.1.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Roda um programa e para tudo se ele falhar. O PowerShell 5.1 não faz isso sozinho.
function Invoke-Passo {
    param(
        [Parameter(Mandatory)] [string] $Titulo,
        [Parameter(Mandatory)] [scriptblock] $Comando
    )
    Write-Host "==> $Titulo" -ForegroundColor Cyan
    $global:LASTEXITCODE = 0
    & $Comando
    if ($LASTEXITCODE -ne 0) {
        throw "Falhou: $Titulo (código $LASTEXITCODE)"
    }
}

function Assert-Programa {
    param(
        [Parameter(Mandatory)] [string] $Nome,
        [Parameter(Mandatory)] [string] $ComoResolver
    )
    if (-not (Get-Command $Nome -ErrorAction SilentlyContinue)) {
        throw "$Nome não encontrado. $ComoResolver"
    }
}

# "npm.cmd" evita o npm.ps1, que o Windows bloqueia na configuração padrão.
$Npm = if ($env:OS -eq 'Windows_NT') { 'npm.cmd' } else { 'npm' }
