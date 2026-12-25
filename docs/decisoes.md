# Decisões

Uma linha do tempo curta. Para mudar uma decisão, adicione outra que a substitua.

## 25/12/2026

**D1. Apagar o PDF e guardar só as imagens das páginas citadas.**
Permite conferir a origem do dado sem guardar o arquivo. As imagens somem na confirmação ou após 7 dias.

**D2. Haiku na extração inteira, Sonnet só nos trechos que falham.**
O edital organizado é grátis, então a extração acontece antes do pagamento e precisa ser barata. Trocar de modelo depois do pagamento poderia mudar dados já conferidos. Substitui o plano inicial (Haiku na prévia e Sonnet na extração completa). A avaliação da etapa 2 confirma ou derruba.

**D3. Um edital grátis por conta.**
Limita o gasto com quem não assina. Configurável.

**D4. Pix e cartão nos planos mensal e semestral.**
Conta Asaas em CPF por enquanto. O Pix Automático exige CNPJ ativo há pelo menos 6 meses, então cada período pago por Pix gera uma cobrança nova. O custo aceito é um risco maior de atraso no Pix mensal. Os meios de pagamento ficam configuráveis.

**D5. Fim da assinatura volta para a visão grátis, com o progresso salvo.**
Quem assina de novo continua de onde parou.

**D6. Repositório público por enquanto.**
Decisão do dono, que mudará depois. Nenhum segredo ou dado de usuário entra no Git.

**D7. O PDF vai do worker ao leitor pela rede interna.**
O leitor não recebe volume compartilhado nem acesso ao banco, o que reduz o estrago se um PDF malicioso o comprometer.

**D8. Versões da base.**
Node 24 LTS, Next.js 16, React 19, Tailwind 4 e PostgreSQL 18. TypeScript 6.0, porque o `typescript-eslint` ainda não aceita o 7. npm com workspaces, por já vir com o Node.

**D9. Drizzle para o banco e pg-boss para a fila.**
As migrations são SQL versionado, então RLS e permissões ficam visíveis na revisão. O pg-boss guarda a fila no próprio Postgres.

**D10. Três papéis no banco, com o mínimo de privilégio.**
`edital_dono` só roda migrations e pode criar schemas. `edital_app` publica na fila, mas não consome. `edital_worker` consome e também consegue publicar, porque o pg-boss insere de novo o item que falhou. As permissões da fila são refeitas a cada `banco:migrar`.

**D11. CSP com `'unsafe-inline'` em `script-src`, por enquanto.**
O Next injeta scripts na página, e a alternativa (nonce) obriga a montar toda página a cada pedido. Hoje não há login nem texto de edital na tela. Reavaliar no começo da etapa 4.

**D12. Redes de produção fechadas com `gateway_mode_ipv4: isolated`.**
Impede que leitor e Postgres alcancem a internet e o próprio servidor. Testado no Docker 29. Conferir a versão da VPS na etapa 7.

**D13. Sem Dependabot por enquanto.**
Ele faria commits como `dependabot[bot]`, contra a regra de autor único. As atualizações são manuais, no início de cada etapa.

**D14. Alerta conhecido no `npm audit`.**
O `drizzle-kit` traz um esbuild antigo, com 4 alertas moderados. A falha é no servidor de desenvolvimento do esbuild, que não usamos, e o pacote não vai para as imagens. Rever ao atualizar.

**D15. O pesquisador reúne os editais, e o dono confere.**
Substitui o plano em que o dono fornecia os arquivos. A base serve para avaliar a extração. O Git guarda endereço e hash, não os PDFs. Um resultado só conta como certo depois da conferência do dono.

**D16. Marketing entra só como pesquisa e estratégia.**
Pedido do dono. Nada é publicado, e o produto da primeira versão não muda.

**D17. Desenho do fluxo antes das telas.**
O protótipo navegável é aprovado antes de virar código na etapa 4. Assim, mudar de ideia custa pouco.

## Em aberto
| Questão | Resolver até |
|---|---|
| Limites de tamanho e páginas do PDF e tetos de gasto com IA | Etapa 2 |
| Retificação conta no limite de editais? Sugestão: não conta, com limite próprio | Etapa 2 |
| Prazo máximo das operações no banco (hoje só a verificação de saúde tem, 3 s) | Etapa 4 |
| Usar o Dependabot, aceitando outro autor nos commits dele? | Etapa 6 |
| Dias de tolerância para Pix atrasado | Etapa 5 |
| Taxas e limites da conta Asaas em CPF | Etapa 5 |
| CNPJ, impostos e dados do responsável exibidos no site | Antes do lançamento |
