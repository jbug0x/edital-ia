# Segurança e LGPD

Lista do que será exigido. Cada item só conta como feito depois de testado, na etapa indicada em `roadmap.md`.

## PDF e IA
- Validar tipo real, tamanho, número de páginas e tempo de processamento.
- Leitor isolado: sem internet, sem banco e sem segredos.
- Apagar o PDF depois da extração, inclusive em caso de falha.
- O PDF fica em um volume em memória, só do app e do worker, com nome sorteado. O nome original não é guardado nem vai para log.
- Item da fila cujo edital é de outra conta não apaga PDF nem muda leitura.
- Página que o OCR não leu a tempo fica marcada como não lida. O texto que falta nunca é completado.
- A fila leva só ids. O texto não vai para a fila, para log nem para mensagem de erro.
- O texto do edital é dado, nunca instrução. A IA não recebe ferramentas nem segredos.
- A saída da IA é validada pelo schema e tratada como texto não confiável na tela.

## Acesso aos dados
- Checagem de dono no servidor e RLS no Postgres.
- Papéis separados: um dono das tabelas, usado só nas migrations, e papéis de app e worker sem `BYPASSRLS` e que não são donos.
- O worker define o usuário do item antes de ler ou gravar dados dele.
- Testes de acesso cruzado para cada tabela com dados de usuário.

## Contas: o que é guardado
Fica no Postgres, no schema `edital`. O worker apaga de hora em hora o que venceu.

| Dado | Por quanto tempo |
|---|---|
| E-mail, hash Argon2id da senha e data de criação da conta | Até a exclusão da conta |
| Edital conferido, respostas e tarefas feitas | Até a pessoa excluir o edital ou a conta |
| PDF enviado | Até a leitura acabar, no máximo 24 horas |
| Texto de cada página do PDF | Até a pessoa excluir o edital ou a conta, ou 7 dias se ela não concluir |
| Envio de PDF: conta, id do edital e hora | Até 25 horas |
| Sessão: hash do token, último uso e validade | 30 dias, ou 7 dias sem uso |
| Aparelho em que a pessoa já entrou: hash de um número aleatório | 180 dias, ou até a senha mudar |
| Cadastro sem confirmação: e-mail e hash da senha escolhida | 24 horas |
| Pedido de nova senha: e-mail e hash do token | 30 minutos |
| Contador de tentativas: hash do IP, do e-mail ou dos dois | Até 1 hora |

- O IP e o navegador da pessoa não são guardados. O hash do IP pode ser revertido por quem testar todos os endereços, por isso dura pouco.
- Excluir a linha em `contas` apaga sessões, aparelhos, links, editais, texto das páginas, envios e progresso.
- Token, senha e e-mail não vão para log. O link do e-mail leva o token depois do `#`, que o navegador não envia.
- No desenvolvimento, as mensagens ficam em `apps/app/emails-locais`, com links válidos. Apague quando quiser.

## Pagamento
- Webhook autenticado e idempotente.
- Nunca armazenar dados de cartão.

## Infraestrutura
- Containers sem root, com limites de recursos e o mínimo de permissões.
- Sem `ports:` no Compose de produção. A entrada é só o Cloudflare Tunnel.
- SSH e painel administrativo atrás do Cloudflare Access, com 2FA.
- Limite de requisições em login, leitura, gravação, cálculo do plano, upload e IA.
- Entrada, resposta, fila de cálculo e memória têm teto (D35).
- Vaga de envio, tempo do leitor e exportação têm teto e são divididos entre as contas (D37).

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
