# Desenvolvimento no Windows

Os comandos são para o PowerShell, na pasta do projeto.

## Antes de começar
1. Instale o [Node.js 24 LTS](https://nodejs.org), o [Docker Desktop](https://www.docker.com/products/docker-desktop/) com WSL2 e o Git.
2. Limite a memória do WSL2, para o Docker não travar um PC de 8 GB. Abra o arquivo com `notepad "$env:USERPROFILE\.wslconfig"` e salve:

   ```ini
   [wsl2]
   memory=3GB
   processors=2
   swap=2GB
   ```

   Aplique com `wsl --shutdown` e abra o Docker Desktop de novo.

## Preparar
```powershell
powershell -ExecutionPolicy Bypass -File infra\scripts\preparar.ps1
```

O script confere o Node e o Docker, cria o `.env`, instala as dependências, sobe o Postgres e aplica as migrations. Pode ser rodado de novo: ele não apaga o banco nem altera um `.env` que já existe.

## Dia a dia
```powershell
docker compose up -d --wait     # sobe só o Postgres
npm.cmd run dev                 # site em http://localhost:3000
docker compose stop             # para o Postgres e guarda os dados
```

O worker e o leitor só são necessários para mexer na fila. Cada um roda em uma janela, com o leitor primeiro:

```powershell
npm.cmd run dev -w "@edital/leitor"
npm.cmd run dev -w "@edital/worker"
```

Antes de um commit:

```powershell
powershell -ExecutionPolicy Bypass -File infra\scripts\verificar.ps1          # lint, tipos e testes de unidade
powershell -ExecutionPolicy Bypass -File infra\scripts\verificar.ps1 -Banco   # inclui os testes de banco
```

Testes de ponta a ponta, com o Postgres no ar (usam as portas 3300 a 3303):

```powershell
npx.cmd playwright install chromium   # só na primeira vez
npm.cmd run build
npm.cmd run teste:e2e
```

## Tudo em containers
Serve para conferir as imagens. Pare o `npm.cmd run dev` antes, porque os dois usam a porta 3000. O build é a parte pesada: feche o que não estiver usando.

```powershell
docker compose --profile completo up -d --build --wait
docker compose --profile completo logs -f
docker compose --profile completo down
```

O `compose.prod.yaml` é preparação para a VPS. Não o use no dia a dia.

## Problemas comuns
| Sintoma | O que fazer |
|---|---|
| "a execução de scripts foi desabilitada" | Use `npm.cmd` e `npx.cmd`, ou rode o script com `powershell -ExecutionPolicy Bypass -File` |
| "Conferir se o Docker está aberto" falha | Abra o Docker Desktop e espere ele terminar de iniciar |
| Porta 5432 ocupada | Ponha `PORTA_POSTGRES=5433` no `.env` e troque a porta nas quatro `URL_BANCO_*` |
| Porta 3000 ocupada no perfil completo | Ponha `PORTA_APP=3001` no `.env` |
| Senha recusada pelo Postgres | O volume guarda a senha da primeira subida. Volte aos valores do `.env.example` ou recomece o banco |
| PC lento ou build encerrado sem explicação | Falta memória. Rode só o Postgres no Docker e confira o `.wslconfig` |

Recomeçar o banco do zero **apaga todos os dados locais**:

```powershell
docker compose --profile completo down -v
powershell -ExecutionPolicy Bypass -File infra\scripts\preparar.ps1
```
