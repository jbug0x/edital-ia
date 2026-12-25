# Segurança e LGPD

Lista do que será exigido. Cada item só conta como feito depois de testado, na etapa indicada em `roadmap.md`.

## PDF e IA
- Validar tipo real, tamanho, número de páginas e tempo de processamento.
- Leitor isolado: sem internet, sem banco e sem segredos.
- Apagar o PDF depois da extração, inclusive em caso de falha.
- O texto do edital é dado, nunca instrução. A IA não recebe ferramentas nem segredos.
- A saída da IA é validada pelo schema e tratada como texto não confiável na tela.

## Acesso aos dados
- Checagem de dono no servidor e RLS no Postgres.
- Papéis separados: um dono das tabelas, usado só nas migrations, e papéis de app e worker sem `BYPASSRLS` e que não são donos.
- O worker define o usuário do item antes de ler ou gravar dados dele.
- Testes de acesso cruzado para cada tabela com dados de usuário.

## Pagamento
- Webhook autenticado e idempotente.
- Nunca armazenar dados de cartão.

## Infraestrutura
- Containers sem root, com limites de recursos e o mínimo de permissões.
- Sem `ports:` no Compose de produção. A entrada é só o Cloudflare Tunnel.
- SSH e painel administrativo atrás do Cloudflare Access, com 2FA.
- Limite de requisições em login, upload e IA.

## Segredos
- Fora do Git. `.env.example` sem valores reais.
- Varredura de segredos no CI.
- O repositório está público por enquanto: tudo que é enviado deve ser considerado exposto, mesmo se apagado depois.

## Backup
- Diário e criptografado, no Cloudflare R2.
- A chave de criptografia fica fora da VPS e do R2.
- Roteiro de restauração testado.

## LGPD
- Coletar o mínimo.
- Permitir exportar os dados e excluir a conta.
- Não registrar dados pessoais em log.
- Informar que o servidor fica fora do Brasil e quais empresas tratam dados: Contabo, Cloudflare, Anthropic e Asaas.
- Definir por quanto tempo guardar registros de pagamento após a exclusão da conta (etapa 6).
