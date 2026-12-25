# Roadmap

Cada etapa termina com testes, documentação, commit, push e aprovação do dono.

| Etapa | Entrega | Pronta quando | Situação |
|---|---|---|---|
| 0 | Git e documentação | Documentos aprovados e commits sem crédito a IA | Aguardando aprovação |
| 1 | Base do projeto, Docker local, banco, testes e CI | Ambiente sobe no Windows, RLS testada e CI verde com varredura de segredos | Não iniciada |
| 2 | Leitor de PDF, extração com IA, avaliação e custo | Avaliação com editais reais mostra acerto e custo por edital | Não iniciada |
| 3 | Motor do cronograma | Todas as regras e casos obrigatórios têm teste | Não iniciada |
| 4 | Login e telas do fluxo | Fluxo completo no celular, acessível e com teste de acesso cruzado | Não iniciada |
| 5 | Assinatura no sandbox do Asaas | Compra, renovação, atraso, cancelamento, estorno e arrependimento testados | Não iniciada |
| 6 | Segurança, LGPD e backup | Itens de `seguranca.md` verificados e restauração testada | Não iniciada |
| 7 | Preparação do deploy na VPS pelo GitHub Actions | Roteiro pronto. Deploy só com ordem do dono | Não iniciada |

## O que depende do dono
- **Etapa 2:** 5 a 10 editais reais em PDF, de bancas diferentes, com os dados corretos conferidos. Incluir um com vários cargos, um escaneado, um sem data e um com retificação. Também uma chave da API da Anthropic com limite de gasto.
- **Etapa 5:** conta no sandbox do Asaas.
- **Etapa 7:** VPS, domínio e conta na Cloudflare.
