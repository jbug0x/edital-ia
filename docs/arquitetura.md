# Arquitetura

Este documento descreve o destino. Hoje existe a base (etapa 1): containers, redes, banco com RLS, fila e verificação de saúde. O caminho do PDF funciona do envio ao texto por página guardado, atrás de `ENVIO_DE_PDF` (D36), ainda sem tela. O motor do cronograma existe em `packages/cronograma`, ainda sem ligação com o site. A IA ainda não existe.

## Stack
TypeScript estrito, Next.js, Tailwind, shadcn/ui, PostgreSQL com migrations e Docker Compose. As versões estão em `decisoes.md`. O login é código próprio, com o Argon2id do Node (D31).

## Containers em produção
VPS Contabo (4 vCPU, 8 GB) com Cloudflare Tunnel.

| Container | Função | Internet | Banco |
|---|---|---|---|
| cloudflared | Única entrada pública | Sim | Não |
| app | Site, login, assinatura e webhook | Saída (Asaas, e-mail) | Sim |
| worker | Processa a fila, aciona o leitor, chama a IA e grava | Saída (Anthropic) | Sim |
| leitor | Extrai texto e imagens do PDF, com OCR se preciso | Não | Não |
| postgres | Dados e fila | Não | - |

Redes separadas: o leitor só fala com o worker, e o postgres só com app e worker.

## Caminho de um edital
1. O app valida o upload, grava o PDF em um volume temporário e, na mesma transação do edital, cria um item na fila do Postgres. O item só leva os ids do edital e da conta.
2. O worker pega o item e envia o PDF ao leitor pela rede interna. O volume é só do app e do worker.
3. O leitor devolve o texto separado por página. Se houver página sem texto, o PDF volta para a fila, atrás dos que só têm texto, e passa por OCR na segunda vez. Quem já usou mais nas últimas 24 horas fica atrás, e quem espera há mais de 15 min é adiantado (D37). O worker guarda o texto na tabela `paginas`.
4. O worker procura o hash do PDF. Se já houver extração, reaproveita e não chama a IA.
5. Se não houver, a IA extrai os dados no schema, com página de origem.
6. O código valida o resultado. Só os trechos que falham vão para o modelo mais forte.
7. O leitor gera as imagens das páginas citadas, e o PDF é apagado. Hoje ele é apagado no passo 3, porque os passos 4 a 8 ainda não existem.
8. A pessoa confere. As correções ficam só na conta dela, separadas da extração compartilhada.

O PDF também é apagado quando o processamento falha de vez, a pessoa cancela ou exclui a conta. Uma limpeza de hora em hora remove o que sobrar.

### API do envio
| Rota | Resposta |
|---|---|
| `POST /api/editais/pdf`, com o PDF cru no corpo e `Content-Type: application/pdf` | 202 `{ id }` |
| `GET /api/editais/[id]/leitura`, a cada 3 s | 200 `{ etapa: "fila" }`, `{ etapa: "lendo" }`, `{ etapa: "pronta", paginas, naoLidas? }` ou `{ etapa: "falhou", codigo }` |
| `DELETE /api/editais/[id]` | 204. Cancela em qualquer etapa |

- Erro vem como `{ erro }`. No envio: 409 `leitura_em_andamento` ou `limite_atingido`, 413 `grande_demais`, 415 `nao_e_pdf` ou `formato_recusado`, 408 `interrompido`, 429 `envios_demais` ou `muitas_tentativas` e 503 `ocupado`. Os dois últimos trazem `Retry-After`.
- `codigo` é um destes: `nao_e_pdf`, `grande_demais`, `paginas_demais`, `ocr_demais`, `protegido_por_senha`, `corrompido`, `tempo_esgotado` ou `falha_interna`.
- `naoLidas` traz os números das páginas em que o OCR não acabou a tempo, e só vem se houver alguma.
- O leitor não informa em que página está, então não há progresso além da etapa.
- Durante a leitura, editar o edital responde 409. Com o envio desligado, a rota de envio responde 404.

As imagens das páginas citadas somem quando a pessoa confirma os dados ou após 7 dias. Depois disso, ficam o trecho de texto e o número da página.

## IA
- `claude-haiku-5-5` faz a extração inteira, e `claude-sonnet-5-6` só refaz os trechos que falharem na validação. Os dois são configuráveis.
- Cada chamada ao Haiku fica abaixo de 100 mil tokens. Edital maior é dividido por páginas.
- Resposta em schema validado. Dado ausente é "não encontrado".
- Tokens e custo são registrados por edital. Há teto por usuário e teto mensal geral.
- A divisão entre os modelos é uma hipótese, a confirmar na etapa 2 com editais reais.

Preços por 1 milhão de tokens, conferidos em 25/12/2026:

| Modelo | Entrada | Saída |
|---|---|---|
| Haiku 5.5, até 100 mil tokens | US$ 0,10 | US$ 0,50 |
| Haiku 5.5, acima de 100 mil | US$ 0,50 | US$ 2,50 |
| Sonnet 5.6 | US$ 2,00 | US$ 10,00 |

## Motor do cronograma
Módulo puro: recebe edital, disponibilidade, domínio, progresso e a data de hoje, e devolve o plano. Não acessa banco, relógio, rede nem IA. A mesma entrada gera sempre a mesma saída.

## Pastas
| Pasta | Conteúdo |
|---|---|
| `apps/app` | Site e API |
| `apps/worker` | Consumidor da fila |
| `apps/leitor` | Leitor de PDF, sem código do banco |
| `packages/banco` | Tabelas, migrations, papéis e `comUsuario`, o único caminho para dados de usuário |
| `packages/extracao` | Schema da extração, divisão em blocos e conferência de trechos |
| `packages/config` | Nome do app |
| `infra` | Dockerfile, scripts e testes da configuração |
| `avaliacao` | Editais reais e respostas para medir a IA |
| `prototipo` | Desenho navegável das telas, com dados fictícios |
| `e2e` | Testes no navegador |

## Desenvolvimento
Docker Compose no Windows com 8 GB de RAM. Por padrão, só o Postgres roda no Docker. Passo a passo em `desenvolvimento.md`.
