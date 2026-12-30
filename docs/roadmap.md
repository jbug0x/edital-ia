# Roadmap

Cada etapa termina com testes, documentação, commit, push e aprovação do dono.

| Etapa | Entrega | Pronta quando | Situação |
|---|---|---|---|
| 0 | Git e documentação | Documentos aprovados e commits sem crédito a IA | Aprovada |
| 1 | Base do projeto, Docker local, banco, testes e CI | Ambiente sobe no Windows, RLS testada e CI verde com varredura de segredos | Aguardando aprovação |
| 2 | Leitor de PDF, extração com IA, avaliação e custo | Avaliação com editais reais mostra acerto e custo por edital | Leitor e base de editais prontos. A IA fica por último (D27) |
| 3 | Motor do cronograma | Todas as regras e casos obrigatórios têm teste | Em teste pelo QA |
| 4 | Login e telas do fluxo | Fluxo completo no celular, acessível e com teste de acesso cruzado | Telas ligadas à conta, com o edital digitado. Visual Pilha aplicado. Enviar o PDF e acompanhar a leitura já funciona nas telas; os dados ainda são digitados, até a IA existir (etapa 2) |
| 5 | Assinatura no sandbox do Asaas | Compra, renovação, atraso, cancelamento, estorno e arrependimento testados | Não iniciada |
| 6 | Segurança, LGPD e backup | Itens de `seguranca.md` verificados e restauração testada | Não iniciada |
| 7 | Preparação do deploy na VPS pelo GitHub Actions | Roteiro pronto. Deploy só com ordem do dono | Não iniciada |

## Ordem atual (D27)
1. Direção visual e sistema de design, com escolha do dono.
2. Motor do cronograma (etapa 3) e telas (etapa 4), com os dados das fichas.
3. Testes manuais do dono no Windows e no celular, incluindo a etapa 1.
4. IA, avaliação e custo (resto da etapa 2). Depois, etapas 5 a 7.

## O que depende do dono
- **Antes da IA:** conferir as 6 fichas de `avaliacao/fichas`. Também uma chave da API da Anthropic com limite de gasto.
- **Etapa 5:** conta no sandbox do Asaas.
- **Etapa 7:** VPS, domínio e conta na Cloudflare.
