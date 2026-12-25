# Base de avaliação

Editais reais e as respostas certas de alguns deles, para medir quanto a IA acerta. Os PDFs não vão para o Git: `baixar.mjs` busca cada um na fonte oficial.

- `catalogo.json`: 22 documentos (16 editais e 6 retificações), com link, tamanho e hash.
- `fichas/`: rascunho das respostas de 6 deles. Nenhuma foi conferida pelo dono, então ainda não servem de gabarito.

## Rodar

Precisa do Node e do Poppler (`pdftotext`).

```
node avaliacao/baixar.mjs
node avaliacao/verificar.mjs
node avaliacao/verificar.mjs --provar
```

`verificar.mjs` confere se o trecho está na página citada e se o número ou a data aparece no trecho. Ele não sabe se o trecho responde à pergunta certa: isso é trabalho de quem confere a ficha. Com `--provar`, o script estraga cada campo de propósito e mostra quantas mentiras acusou.

## Conferir uma ficha

1. Abra `pdfs/<id>.pdf` e `fichas/<id>.json` lado a lado.
2. Em cada campo, vá até `pagina` (a contagem do leitor de PDF, não o número impresso) e compare `trecho` e `valor`.
3. Em cada `nao_encontrado`, procure o dado no edital. As `observacoes` dizem o motivo.
4. Veja se falta alguma disciplina ou tópico do cargo detalhado.
5. Corrija o que estiver errado e só então mude `conferido_pelo_dono` para `true`.

Comece por `cetesb-medio-2026`, a mais simples. `augusto-correa-2009` é escaneado (`"leitura": "imagem"`): o script não confere os trechos dele, só você.

## Como as fichas foram escritas

- Vale o que está escrito. Soma, média ou dedução vira `nao_encontrado`.
- `peso` só quando o edital fala em peso. Valor por questão fica nas observações.
- `pontos_minimos` só quando o mínimo é daquela disciplina, não do conjunto da prova.
- `cargos` traz até 5, como amostra.
- Assuntos numerados: um tópico por item principal, com os subitens dentro. Sem número: um tópico por frase.

## O que ficou de fora

- Editais de Vunesp, Instituto AOCP e IBFC: os sites recusaram acesso (403), e não achei cópia aberta no site do órgão.
- Também recusaram acesso (403): Cesgranrio, Quadrix, Consulplan e a prefeitura de Chapecó. Os editais de Cesgranrio e Quadrix do catálogo vêm do site do próprio órgão.
- Escaneado recente: só achei antigos (2006 e 2009).
- Página oficial que lista o arquivo: não encontrada para `fundacao-osorio-2025` e `jequie-camara-2025`. O PDF está no domínio do órgão.
