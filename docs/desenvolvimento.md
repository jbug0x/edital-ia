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

As telas do fluxo têm dois modos:
- **Com conta:** depois de entrar, tudo fica guardado no Postgres. É o roteiro abaixo.
- **Sem conta:** com `DADOS_DE_EXEMPLO=1` no `.env`, elas mostram um edital fictício, só no `npm.cmd run dev`. A faixa "Dados de exemplo" no topo abre os controles. Para voltar ao exemplo, saia da conta.

O cadastro não envia e-mail de verdade: a mensagem fica em `apps/app/emails-locais`. Abra o site por `http://localhost:3000`, e não por `127.0.0.1`. As contas pedem `URL_DO_SITE` e `ENVIO_DE_EMAIL` no `.env`, com os valores do `.env.example`.

## Testar com a sua conta
*(Roteiro não testado no Windows. O mesmo caminho passou no Linux, em teste automático no build de produção.)*

1. Na primeira vez, siga "Antes de começar" e "Preparar". Depois, abra o Docker Desktop, espere ele iniciar e rode:

   ```powershell
   docker compose up -d --wait
   npm.cmd run banco:migrar
   npm.cmd run dev
   ```

   Só o Postgres roda no Docker. Com 8 GB de RAM, não suba o leitor nem o perfil completo junto.
2. Abra `http://localhost:3000/cadastrar` e crie a conta. Pode usar um e-mail inventado, como `eu@teste.example`. A senha tem 15 caracteres ou mais.
3. Em outra janela do PowerShell, na pasta do projeto, abra a mensagem mais nova e copie o link inteiro para o navegador:

   ```powershell
   Get-ChildItem apps\app\emails-locais | Sort-Object LastWriteTime | Select-Object -Last 1 | Get-Content -Encoding utf8
   ```

4. Confirme com a mesma senha. O site abre em Hoje, ainda sem plano.
5. Toque em "Começar" e depois em "Digitar os dados". Se `ENVIO_DE_PDF` não estiver ligado, o botão é "Digitar os dados do edital". Informe o cargo, a data da prova e as matérias, com um assunto por linha.
6. Informe as horas, o que já sabe e monte o plano. Marque uma tarefa e recarregue a página: ela continua feita.
7. Para fazer o papel do segundo aparelho, abra uma janela anônima, entre com a mesma conta e deixe as duas em "Mudar minhas horas". Mude a segunda-feira nas duas. A segunda a salvar recebe um aviso e nada é apagado.
8. Em Conta, baixe seus dados e, se quiser, exclua a conta. A exclusão pede a senha e não tem volta.

No fim, feche o site com `Ctrl+C` e rode `docker compose stop`. Os dados continuam lá na próxima vez.

O worker e o leitor só são necessários para mexer na fila. O leitor usa programas que não existem no Windows (poppler e tesseract), por isso roda em container. O worker roda em uma janela, com o leitor já no ar:

```powershell
docker compose --profile leitor up -d --build --wait   # Postgres e leitor, em http://localhost:4000
npm.cmd run dev -w "@edital/worker"
docker compose logs -f leitor                          # mensagens do leitor
docker compose stop leitor                             # para só o leitor
```

Depois de mudar o código do leitor, repita o primeiro comando. Só a primeira vez baixa os programas.

O leitor pode usar até 1,5 GB enquanto lê um PDF. Pare-o quando não precisar dele.

Para testar com um PDF seu:

```powershell
curl.exe -H "Content-Type: application/pdf" --data-binary "@C:\caminho\edital.pdf" http://localhost:4000/extrair -o resultado.json
```

### Enviar um PDF pelo site
*(Roteiro não testado no Windows. O mesmo caminho passou no Linux, em teste automático no build de produção.)*

O `.env` precisa de `ENVIO_DE_PDF=1` e `PASTA_DOS_PDFS=../../pdfs-locais`, que já vêm no `.env.example`. Se o seu `.env` é antigo, acrescente as duas linhas.

1. Abra o Docker Desktop, espere ele iniciar e, na pasta do projeto, rode um comando por vez:

   ```powershell
   docker compose --profile leitor up -d --build --wait
   npm.cmd run banco:migrar
   npm.cmd run dev
   ```

   O primeiro sobe o Postgres e o leitor. O último é o site, e a janela fica ocupada com ele.
2. Em outra janela do PowerShell, na mesma pasta, ligue o worker, que tira o PDF da fila. Deixe a janela aberta:

   ```powershell
   npm.cmd run dev -w "@edital/worker"
   ```

3. Entre na sua conta em `http://localhost:3000`. Em Hoje, toque em "Começar". Se você já tem um plano, abra Edital e toque em "Começar outro edital".
4. Toque em "Escolher o PDF" ou solte o arquivo na área pontilhada. A tela mostra o envio, a fila e a leitura.
5. Feche a página e abra `http://localhost:3000/hoje`: a leitura continua, e "Ver a leitura" leva até ela.
6. No fim aparece "Lemos N páginas". O site ainda não separa as matérias: toque em "Digitar os dados" e siga até montar o plano. O texto lido está em Conta, "Baixar meus dados".

São 5 envios em 24 horas por conta. Para ver a fila, envie com o worker desligado e ligue depois.

No fim, aperte `Ctrl+C` nas duas janelas e rode `docker compose --profile leitor stop`.

O PDF fica em `pdfs-locais`, fora do Git, só até a leitura acabar.

Para conferir se o leitor do container funciona, inclusive o OCR: `node infra\scripts\conferir-leitor.ts`.

Os limites do leitor (`LIMITE_MB`, `LIMITE_PAGINAS`, `LIMITE_PAGINAS_OCR`, `TEMPO_LIMITE_S`, `TEMPO_OCR_S` e `TEMPO_PAGINA_OCR_S`) ficam no `.env`. Mudou o valor, repita o comando que sobe o leitor. As telas dizem os valores de fábrica, que estão em `apps/app/src/servidor/editais/limites.ts`: mude os dois juntos.

Antes de um commit:

```powershell
powershell -ExecutionPolicy Bypass -File infra\scripts\verificar.ps1          # lint, tipos e testes de unidade
powershell -ExecutionPolicy Bypass -File infra\scripts\verificar.ps1 -Banco   # inclui os testes de banco
```

Os testes que usam poppler e tesseract (`npm.cmd run teste:binario`) não rodam no Windows. O CI roda a cada envio.

Testes de ponta a ponta, com o Postgres no ar (usam as portas 3300 a 3308; feche o `npm.cmd run dev` antes):

```powershell
npx.cmd playwright install chromium   # só na primeira vez
npm.cmd run build
npm.cmd run teste:e2e
```

Sem poppler e tesseract, os testes de leitura de PDF são pulados. Para rodar com o leitor do Docker no ar, defina antes `$env:URL_LEITOR_E2E = "http://localhost:4000"`.

## Tudo em containers
Serve para conferir as imagens. Pare o `npm.cmd run dev` antes, porque os dois usam a porta 3000. O build é a parte pesada: feche o que não estiver usando.

```powershell
docker compose --profile completo up -d --build --wait
docker compose --profile completo logs -f
docker compose --profile completo down
```

O `compose.prod.yaml` é preparação para a VPS. Não o use no dia a dia.

### Atualizar o sistema das imagens
As correções do Alpine e do Debian entram no build. No início de cada etapa, e antes de cada deploy:

1. Mude a data em `ATUALIZADO_EM`, no `infra/docker/Dockerfile`. Sem isso, o cache guarda os pacotes antigos.
2. Construa de novo e confira o leitor com `node infra\scripts\conferir-leitor.ts`.
3. Faça a varredura abaixo.

```powershell
docker save -o "$env:TEMP\imagem.tar" edital-leitor
docker run --rm -v "$env:TEMP\imagem.tar:/imagem.tar:ro" -v trivy:/root/.cache aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36 image --input /imagem.tar --scanners vuln --pkg-types os --ignore-unfixed --exit-code 1
Remove-Item "$env:TEMP\imagem.tar"
```

O comando mostra só o que já tem correção publicada: o esperado é nenhuma linha. Repita com `edital-app`, `edital-worker` e `edital-migracao`. A varredura é manual porque o log do CI é público. Não cole o resultado no repositório.

## Problemas comuns
| Sintoma | O que fazer |
|---|---|
| "a execução de scripts foi desabilitada" | Use `npm.cmd` e `npx.cmd`, ou rode o script com `powershell -ExecutionPolicy Bypass -File` |
| "Conferir se o Docker está aberto" falha | Abra o Docker Desktop e espere ele terminar de iniciar |
| Porta 5432 ocupada | Ponha `PORTA_POSTGRES=5433` no `.env` e troque a porta nas quatro `URL_BANCO_*` |
| Porta 3000 ocupada no perfil completo | Ponha `PORTA_APP=3001` no `.env` |
| Porta 4000 ocupada | Ponha `PORTA_LEITOR=4001` no `.env` e troque a porta em `URL_LEITOR` |
| Senha recusada pelo Postgres | O volume guarda a senha da primeira subida. Volte aos valores do `.env.example` ou recomece o banco |
| PC lento ou build encerrado sem explicação | Falta memória. Rode só o Postgres no Docker e confira o `.wslconfig` |

Recomeçar o banco do zero **apaga todos os dados locais**:

```powershell
docker compose --profile completo down -v
powershell -ExecutionPolicy Bypass -File infra\scripts\preparar.ps1
```
