# Uso do limite do Claude

Medido em 25/12/2026, 17:05 UTC, com `node .claude/scripts/uso.mjs <registro.jsonl>`. São tokens, não porcentagem do plano.

| Agente (rodada) | Chamadas | Entrada | Escrita de cache | Leitura de cache | Saída | Maior contexto | Peso* |
|---|--:|--:|--:|--:|--:|--:|--:|
| Backend (2) | 64 | 136 | 1.145.356 | 14.395.344 | 159.601 | 356.416 | 22% |
| Líder (1 e 2) | 62 | 122 | 429.581 | 15.581.136 | 87.728 | 364.522 | 15% |
| QA (2), parcial | 40 | 84 | 1.013.069 | 7.077.792 | 74.526 | 315.782 | 15% |
| Pesquisador (2) | 42 | 88 | 512.568 | 8.130.630 | 63.936 | 364.022 | 10% |
| UI/UX (2) | 24 | 58 | 306.740 | 4.570.059 | 97.655 | 306.742 | 8% |
| Backend (1) | 23 | 48 | 406.906 | 3.803.893 | 44.536 | 235.228 | 7% |
| QA (1) | 27 | 58 | 216.614 | 4.392.714 | 56.805 | 216.616 | 6% |
| Frontend (1) | 26 | 58 | 307.895 | 3.430.174 | 30.000 | 184.250 | 5% |
| Marketing (2) | 18 | 36 | 262.934 | 3.153.692 | 32.135 | 262.936 | 5% |
| DevOps (1) | 24 | 52 | 189.399 | 3.331.768 | 41.129 | 189.401 | 4% |
| DevOps (2) | 25 | 50 | 181.079 | 3.450.429 | 27.599 | 181.081 | 4% |

O Vigia ficou fora da tabela: ainda rodava.

\* **Peso** é uma aproximação nossa: aplica a [proporção de preços da API](https://platform.claude.com/docs/en/about-claude/pricing) do Opus 5.6 (entrada 1; escrita de cache 1,25 ou 2, para cache de 5 minutos ou 1 hora; leitura 0,05; saída 5). Total: 13,68 milhões de unidades. Como o plano pesa cada tipo de token: **não encontrado**.

## Causas

1. **Contexto regravado (20% do peso).** O cache de subagente [dura 5 minutos](https://code.claude.com/docs/en/prompt-caching). Em 10 chamadas, só 47.010 tokens vieram do cache e 2,22 milhões foram regravados:

   | Situação | Vezes | Tokens regravados | Onde |
   |---|--:|--:|---|
   | Comando com espera de 6,9 a 8,6 min | 4 | 789.194 | QA (3), Backend (1) |
   | Agente retomado 9 a 21 min depois do relatório | 4 | 805.717 | Frontend, Backend (1), Backend (2), QA |
   | Agente retomado, com instruções recarregadas; causa exata não confirmada | 2 | 626.418 | Backend (2), Pesquisador |

   O líder também regravou 291.937 tokens às 17:00, depois de 52 min parado (4% do peso).
2. **Contexto grande.** Líder, Backend e Pesquisador passaram de 350 mil tokens, relidos a cada chamada.
3. **Saídas longas.** Nos subagentes, 91 resultados passaram de 10 mil caracteres e somaram 1,47 milhão. O Pesquisador teve 24 e o Backend, 18.
4. **Início pesado.** Todo subagente começa com cerca de 76 mil tokens. Num registro conferido, as listas de ferramentas e de skills somam 61 mil caracteres. Todos rodaram como `general-purpose`, não com o tipo da ficha.

## Mudanças propostas

Os ganhos são estimativas sobre o peso total e se sobrepõem: não some.

| # | Mudança | Ganho | Como foi estimado | Risco |
|---|---|--:|---|---|
| 1 | Correção depois do relatório vai para um agente novo, com arquivo, linha, defeito e critério de pronto. Retomar o antigo só em até 5 min. | ~10% | 1,43 mi de tokens regravados × 1,25, menos 75 mil unidades supostas por agente novo (6) | O novo não conhece as decisões do antigo; o contrato precisa trazê-las |
| 2 | Marketing e Pesquisador no Sonnet 5.6. **Decisão do dono.** | ~7% | O preço é metade do Opus; metade do peso dos dois | Mais erro de extração ou de fonte; testar em uma tarefa antes |
| 3 | Comando demorado roda em segundo plano, com log em arquivo e conferência a cada 4 min no máximo. | ~6% | 789 mil tokens × 1,20, menos 5 leituras extras | Baixo; pode haver processo esquecido |
| 4 | Usar as fichas como tipo de agente e limitar `tools`, sem MCP nem skills que o papel não usa. | ~5% | 61 mil caracteres ÷ 3,5 = 17 mil tokens a menos por chamada. **Não testado** | Faltar ferramenta no meio da tarefa |
| 5 | Limitar cada saída a 10 mil caracteres: log em arquivo, depois `grep` ou trecho. | ~2% | 557 mil caracteres de excesso ÷ 3,5, com 15 releituras supostas | Perder um erro fora do trecho; o log completo fica no arquivo |

**Não recomendado:** cache de 1 hora para todos os subagentes. Evitaria 1,59 milhão de tokens regravados, mas a escrita custa 2 em vez de 1,25 e a conta sai pior.

## Onde ver o limite

- **Quanto usou e quando renova:** [claude.ai/settings/usage](https://claude.ai/settings/usage) (Configurações > Uso), também para sessão na nuvem, que [gasta o mesmo limite](https://code.claude.com/docs/en/claude-code-on-the-web). A [central de ajuda](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work) confirma o uso da sessão atual e a data de renovação nessa página. Que o número apareça em porcentagem: não encontrado nela.
- **No Claude Code:** [`/usage`](https://code.claude.com/docs/en/costs) mostra barras do plano. Funcionar em sessão na nuvem: não encontrado.
- **Agente lendo sozinho:** não encontrado para a nuvem. No terminal, um script de [linha de status](https://code.claude.com/docs/en/statusline) recebe `rate_limits` com porcentagem e horário de renovação (Pro, Max e Ultra). O registro do líder não tem esses campos.
