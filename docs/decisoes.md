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

**D18. Limites do leitor: 50 MB, 300 páginas e 40 páginas de OCR.**
Com editais reais e 1 CPU, o OCR levou de 7 a 10 s por página, e uma página digital leva centésimos. O limite de OCR recusa o arquivo logo, em vez de fazer a pessoa esperar 10 minutos e falhar. Medir de novo na VPS antes de aumentar. Os prazos do OCR estão na D37.

**D19. O leitor usa `pdftotext -layout`.**
No modo normal, o número de questões e o peso se separam da disciplina nas tabelas. Conferido com 5 editais reais.

**D20. A IA cita linhas, e o código copia o trecho.**
O texto vai para a IA com linhas numeradas. Ela devolve valor, página e linhas, e o código confere se o valor está nelas. Na primeira versão, a IA copiaria o trecho, e o QA mostrou que comparar texto solto aceitava dado falso. O resultado tem três estados: confirmado, conferir e recusado. Nenhum deles dispensa a conferência da pessoa.

**D21. Data da prova e vagas nunca são confirmadas pelo código.**
O QA mostrou, em editais reais, que uma data de inscrição ou de gabarito passava como data da prova, e que uma cota passava como total de vagas. Reconhecer o rótulo certo em cada banca exigiria regras sem fim. A pessoa sempre confirma a data, porque o plano inteiro depende dela. As vagas são só informação e não entram no plano.

**Limites conhecidos da conferência (D20 e D21).** Se a IA citar a tabela de outro cargo, em outra página, o número sai confirmado. Um pedaço do nome do órgão, da banca ou de um tópico também pode sair confirmado. A linha "Total" da tabela pode passar como disciplina, e isso precisa ser barrado ao ligar a IA. A tela Conferir mostra a página de origem para a pessoa perceber.

**D22. `comUsuario` recusa uso fora de hora.**
Consulta sem `await`, `tx` guardado, cursor e chamada aninhada falham com erro claro, e a conexão volta limpa ao pool. Antes, só um comentário pedia cuidado. O lint também acusa promessa esquecida. Com isso, ele passou a usar cerca de 1,3 GB de memória.

**D23. Limites por papel no banco.**
Site: 40 conexões e 15 s por consulta. Worker: 40 e 60 s. Dono: 11 conexões. `banco:preparar` reaplica tudo a cada execução.

**D24. Nada passa de um PDF para o seguinte.**
Entre dois PDFs, o leitor encerra os outros processos do container e esvazia a pasta temporária. Se não conseguir, ele sai e o Docker sobe outro. O Node e o tini ficam com a memória fechada a outros processos. Sem essas barreiras, o leitor da imagem não sobe.

**D25. O leitor usa Debian; os outros serviços, Alpine.**
A equipe do Debian leva as correções de segurança do poppler para a versão que já está instalada. A imagem passou de 533 para 700 MB. O texto digital dos 22 editais ficou idêntico, e o OCR ficou cerca de duas vezes mais rápido, com um modelo de português menor. O limite de 40 páginas (D18) fica até medir na VPS. As imagens finais não levam npm.

**D26. Sem peso no edital, as matérias contam igual.** *(dono)*
O plano avisa que o peso não foi informado. Se o edital traz peso, ele vale. Depois da primeira versão, pesquisar pesos típicos por banca ou tipo de concurso, sempre marcados como estimativa e com fonte.

**D27. Design primeiro, IA por último.** *(dono)*
A ordem passa a ser: direção visual e sistema de design, telas, testes manuais e só então a IA, porque até testá-la custa dinheiro. Até lá, as telas usam os dados das fichas de `avaliacao/`. O front-end só começa depois que o dono escolher a direção visual, feita com a skill Impeccable.

**D28. Direção visual: Gabarito, com o mapa da semana da Linha.** *(dono)*
Substituída pela D34.
O dia é um cartão-resposta, e terminar uma tarefa preenche a bolha. A semana usa o mapa de matérias por dia da direção Linha, no visual do Gabarito. A paleta é a Caneta azul. O tema segue o aparelho, por recomendação da equipe.

**D29. Motor do plano: números iniciais, a ajustar com uso real.** *(equipe, hipótese)*
Todos ficam em `packages/cronograma/src/parametros.ts`.
- **Tempo por assunto:** o edital não diz. O mínimo (60, 45 ou 30 min, conforme a pessoa nunca estudou, já viu ou domina) decide se cabe e quantos assuntos entram.
- **Divisão:** o tempo segue questões x peso x nível (1, 0,6 e 0,3), com piso de 30 min por assunto. O que passa do máximo vira reforço para a matéria mais abaixo dos pontos, alternando matérias.
- **Revisão geral:** 12,5% do tempo total, contando o que já foi feito. Assim ela não muda a cada dia.
- **Quando falta tempo:** cedem, nesta ordem, os minutos acima do mínimo e as revisões de 30, 7 e 1 dia. Revisão que a data não permite não ocupa tempo.
- **Fim do assunto:** quando faltam menos de 15 min e nenhuma parte anterior está aberta.
- **Sugestão de horas:** até 4h por dia antes de usar as folgas.
- **Dado ausente só em algumas matérias:** vale a média das outras, tanto em questões quanto em peso, com aviso.
- **Limite conhecido:** com muito tempo livre e uma matéria valendo quase tudo, ela recebe menos que a sua parte dos pontos, para os dias não ficarem com uma matéria só. Na ficha da Cetesb, com 4h por dia e 180 dias, são 45% do tempo para 67% dos pontos.
- **Marcar hoje:** o dia é decidido com o que foi feito até ontem. Marcar só tira a tarefa da lista, e o que faltar de uma tarefa feita em parte vai para os próximos dias. Tarefa adiantada gasta o tempo do dia.
- **Retificação:** o progresso só se mantém se o assunto conservar o mesmo id. Casar o edital novo com o antigo ainda não existe.

**D30. Telas com dados de exemplo até existir banco e IA.** *(equipe)*
As telas leem de uma interface única (`apps/app/src/dados`). `DADOS_DE_EXEMPLO=1` liga um edital fictício, só no `npm run dev`. Em produção, as rotas do fluxo respondem 404.

**D31. Login com código próprio pequeno, sem biblioteca.** *(equipe)*
O Better Auth guarda o token da sessão sem hash e limita tentativas só por IP. O Auth.js deixa senha, limite e redefinição por nossa conta. O código próprio cabe na RLS e usa o Argon2id do Node, por isso o projeto exige Node 24.7 ou mais novo.
- **Confirmação:** pede a senha do cadastro. Assim, um estranho não ativa uma conta com o e-mail de outra pessoa.
- **Senha:** de 15 a 128 caracteres, mínimo do NIST e da OWASP para login sem segundo fator. Sem exigir símbolo ou número.
- **Senhas erradas em 15 min:** 10 por conta e IP, 50 por IP e 100 por conta. Aparelho em que a pessoa já entrou tem limite próprio, de 10. Recusa não gasta limite.
- **Cálculos de senha em 15 min:** 300 por IP, certos ou errados, e até 600 para aparelho conhecido. São 20 por minuto, folga para IP de operadora. No mesmo instante, até 4 por IP, em rodízio.
- **IPv6:** o limite de IP vale por /64, e o /48 inteiro pode o triplo.
- **Por conta:** 10 sessões e 10 aparelhos, os mais novos. Excluir a conta apaga os editais.
- **Sessão:** 30 dias, ou 7 sem uso. Link de cadastro vale 24 h, e o de nova senha, 30 min.
- **CSP (D11):** nonce nas telas de conta, gerado em `apps/app/src/proxy.ts`. Página logada nova entra na lista desse arquivo. `'unsafe-inline'` fica só nas páginas públicas.

**D32. O plano não é guardado.** *(equipe)*
A conta guarda o edital conferido, as respostas e o que foi feito, e o servidor calcula o plano a cada pedido.
- **Dois aparelhos:** a edição leva a versão lida, e a antiga recebe 409. Marcar tarefa pode ser repetido sem contar duas vezes.
- **Hoje:** o dia do fuso do navegador, enviado em `dados.fuso`, ou o de São Paulo.
- **Limites:** na D35.
- **Conta:** a pessoa exporta tudo em JSON e exclui a conta com a senha atual, na hora e sem volta.

**D33. As telas usam a conta de quem entrou.** *(equipe)*
- **Quem vê o quê:** com sessão, os dados da conta, mesmo com o exemplo ligado. Sem sessão, o exemplo ou a tela de entrar, que volta para a página pedida.
- **Dois aparelhos:** mudanças em lugares diferentes são juntadas. Na mesma resposta, nada é sobrescrito, e a pessoa decide.
- **No navegador:** só o id do edital aberto por último.
- **Limite conhecido:** se a resposta ao criar um edital se perder, tentar de novo pode criar um repetido. A pessoa pode apagar.

**D34. Direção visual: Pilha.** *(dono, 30/12/2026)*
O dono achou o Gabarito feio e com cara de IA ao abrir no computador, e escolheu a Pilha entre três direções novas (`prototipo/direcoes-2/`). Cada tarefa é um livro, e a espessura é o tempo. O dia é uma pilha e a semana, uma prateleira.
- **Tema único:** a Pilha é escura por natureza. O site deixa de seguir o tema do aparelho. *(equipe)*
- **Muitas matérias:** a capa junta cor e estampa, para não repetir igual, e o nome da matéria aparece sempre em texto. *(equipe)*

**D35. Entrada, resposta e cálculo têm teto.** *(líder, 30/12/2026)*
Os números ficam em `apps/app/src/servidor/editais/limites.ts`. Os do motor não mudam.
- **Entrada:** até 10 editais por conta. Cada um tem até 50 matérias, 1.000 assuntos e 256 KB, com prova a até 2 anos. Nomes têm até 300 letras, e os de assunto, 1.500, porque há tópico real com 1.184. Quebra de linha vira espaço, e outro caractere de controle é recusado. O que já estava guardado continua abrindo.
- **Resposta:** cada nome vai uma vez, as tarefas apontam para ele, e o navegador junta (`apps/app/src/dados/plano/transporte.ts`). Há teto de respostas ainda não lidas, por conta e no total, e o total só recusa as grandes. O lugar volta quando a resposta chega inteira ou a conexão acaba.
- **Corpo do pedido:** chega inteiro em até 15 s, ou é recusado com 408.
- **Cálculo:** um por vez, em partes, com fila curta por conta e no total. Quem calculou menos nos últimos segundos passa na frente e, com a fila cheia, fica com o lugar de quem calculou mais. Depois de 5 s de espera vale a ordem de chegada. Quem vai embora sai da fila. O excesso recebe 429 com `Retry-After`. O último plano de cada edital fica na memória, e vale só para a mesma conta, versão, dia e progresso.
- **Leitura:** 600 pedidos por conta em 15 min. Navegação vinda de outro site é recusada.
- **Abas:** sair ou trocar de conta limpa as outras abas do navegador. Sessão vencida não apaga o que a pessoa digitou.
- **Limite conhecido:** a fila e a memória de planos são de um processo só. Com mais de um, cada um tem as suas.

**D36. O PDF vai do envio ao texto guardado, ainda sem IA.** *(líder, 30/12/2026)*
- **Chave:** `ENVIO_DE_PDF=1` liga. Em produção nasce desligado, e o envio responde 404.
- **Envio:** PDF cru no corpo, gravado em fluxo, com até 50 MB, 240 s no total e 20 s sem nenhum byte. O tamanho que vale é o que chega.
- **Limites:** uma leitura por vez e 5 envios em 24 horas por conta. No site inteiro, 6 envios ao mesmo tempo e 300 MB guardados. Leitura que falhou dá lugar ao próximo envio e não conta nos 10 editais, mas conta nos 5 do dia.
- **Volume:** 320 MB em memória, só do app e do worker. Se os dois param juntos, os PDFs somem e a leitura falha com `falha_interna`: a pessoa envia de novo.
- **Fila:** uma leitura por vez, até 5 novas tentativas se o leitor estiver fora. Falha do próprio PDF não repete.
- **Texto:** até 2 MB por edital. O maior dos 21 de `avaliacao/` tem 384 KB. Some com o edital ou a conta, ou em 7 dias se ninguém concluir.
- **Limite conhecido:** os tetos do envio são de um processo só, como na D35.

**D37. O envio, o leitor e a exportação são divididos entre as pessoas.** *(líder, 30/12/2026)*
- **Vaga de envio:** com lugar livre, a conexão lenta segue até os 240 s. Com as 6 vagas ou os 300 MB cheios e alguém novo chegando, sai o envio mais lento abaixo de 64 KB/s (0,5 Mbps), medido nos últimos 40 a 50 s, ou desde o começo. Ninguém sai antes de 10 s. Quem sai recebe 503 `ocupado`, com 60 s de espera, e não gasta o tempo perdido. Se todos forem rápidos, quem chega é que espera. A 1 Mbps ninguém sai, nem com pausa de 15 s depois dos primeiros 25; com pausa maior ou mais cedo, a média pode cair abaixo do mínimo.
- **Prova de quem chega:** para tirar alguém, o pedido precisa mostrar antes o `%PDF-` nos primeiros 1024 bytes, em até 10 s. São até 12 pessoas nessa espera, uma vez por conta. As outras recebem `ocupado`.
- **Tempo perdido:** envios que não terminam somam até 500 s por conta em 1 hora. São duas quedas do prazo inteiro, e ainda sobra uma tentativa. Acima disso, 429 com `Retry-After`.
- **OCR:** 20 s por página e 360 s no total. Página que estoura fica como `nao_lida`, só com o texto digital que já tinha, e a tela diz quais são. Mais de 3 fazem a leitura falhar com `tempo_esgotado`.
- **Folga do OCR:** 40 páginas, repetidas de dois editais escaneados reais com 21, levaram 128 s com 1 CPU, 234 s com meia e 286 s com 0,4, sempre com todas lidas. A página honesta mais demorada levou 3,8 s com 1 CPU. O total também cobre 9 s por página, perto do pior ritmo já anotado (D18, de 7 a 10 s). Falta medir na VPS e no PC do dono.
- **Duas passagens:** a primeira só lê o texto digital, em até 60 s. O PDF que precisa de OCR volta para a fila com prioridade menor, então quem tem só texto espera no máximo o OCR que já começou. Dos 22 PDFs de `avaliacao/`, 16 ficam só na primeira.
- **Ordem na fila:** na primeira passagem, quem já enviou mais nas últimas 24 horas fica atrás. No OCR, vale o número de OCRs da conta nas últimas 24 horas, contado nos itens que a fila guarda por um dia.
- **Espera máxima:** depois de 15 min, o item mais antigo passa na frente, alternando com um da ordem normal. Assim, a espera é de 15 min mais duas leituras para cada item que já esperava antes dele. Cada leitura leva até 420 s, e cada conta só tem um item por vez.
- **Item que não entra:** se a fila não aceita o OCR e não há um à espera, a leitura termina com `falha_interna`.
- **Leitor ainda ocupado:** depois de um cancelamento, ele leva um instante para limpar. O worker tenta de novo a cada segundo, por até 90 s, em vez de devolver o item à fila por 30 s.
- **Ordem dos prazos:** página de OCR (20 s), OCR (360 s), leitor (420 s), worker (520 s, que são os 420 mais 90 de espera por um leitor ocupado e 10 de folga), fila (600 s) e limpeza dos PDFs (só o que nenhuma leitura espera). Um teste confere a ordem até a fila.
- **Exportação:** sai em partes, um edital por vez, cada um em uma transação curta que acaba antes de a pessoa receber. A vaga, uma por conta e 20 no site, só volta quando a entrega acaba. Quem fica 60 s sem ler, ou passa de 600 s, perde o resto. São 60 s porque o sistema guarda alguns MB já enviados e só pede mais depois de esvaziá-los. Se a conta sai no meio, o arquivo para no meio.
- **Arquivo do PDF:** o worker só mexe nele se o edital for da conta do item, ou se nenhuma leitura o espera.
- **Limites conhecidos:** vagas e tempo perdido são de um processo só e somem se ele reiniciar. A ordem da fila só compara o uso de cada conta.

## Em aberto
| Questão | Resolver até |
|---|---|
| Serviço de envio de e-mail, com preço | Antes do lançamento |
| Tetos de gasto com IA | Ao ligar a IA |
| Envio que falha gasta o edital grátis? Sugestão: não, com limite de tentativas | Etapa 4 |
| E-mail quando a leitura terminar e antes de o Pix vencer | Etapa 4 |
| Concorrentes já refazem o plano no atraso: rever a promessa principal | Etapa 4 |
| Pagamento único até a prova | Etapa 5 |
| Destacar o trecho na imagem da página | Etapa 4 |
| Retificação conta no limite de editais? Sugestão: não conta, com limite próprio | Etapa 2 |
| Usar o Dependabot, aceitando outro autor nos commits dele? | Etapa 6 |
| Dias de tolerância para Pix atrasado | Etapa 5 |
| Taxas e limites da conta Asaas em CPF | Etapa 5 |
| CNPJ, impostos e dados do responsável exibidos no site | Antes do lançamento |
