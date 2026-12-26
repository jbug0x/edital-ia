# Design

Regras para implementar as telas, na direção **Gabarito com o mapa da semana** (D28). O exemplo vivo é `prototipo/index.html` (abre com duplo clique), e `#/sistema` mostra cada peça em todos os estados. Os achados **A1 a A8** estão em `design-pesquisa.md`. O que não tem achado é **Hipótese**, a testar com 5 pessoas que estudam para concurso.

## Princípios
1. **Uma resposta por tela.** Em Hoje, é “o que estudar agora” (A1).
2. **O app se ajusta, a pessoa não paga dívida.** Atraso nunca é vermelho, nem contador, nem culpa (A2, A5).
3. **Mostrar de onde veio e o que mudou.** Dado tem página. Replanejamento tem antes e depois (A3).
4. **Tudo que se toca se desfaz**, ou pede uma confirmação só (A4).
5. **Dinheiro às claras.** Valor de hoje, próxima cobrança e como sair, antes de pagar (A7, A8).
6. **Do cartão-resposta fica o gesto, não a tensão.** Preencher a bolha é a recompensa. Nada de cronômetro, contagem de dias, certo ou errado, nota, “questão 1” ou alternativas A, B, C. *(Hipótese: é a primeira coisa a testar)*

## Os sinais da marca
Cada sinal tem um trabalho só. Não use um no lugar do outro, nem como enfeite. *(Hipótese)*

| Sinal | Quer dizer | Forma |
|---|---|---|
| **Bolha** | Resposta da pessoa | Círculo. Vazia: contorno `tinta`. Respondida: cheia de `primary`. Leva letra, número de peso ou nada. Nunca minutos |
| **Cápsula** | Tempo | Mais larga que alta, com minutos. Estudo: `tinta-suave` e contorno cheio. Revisão: vazia e contorno tracejado. Feita: `primary`. Não se toca |
| **Trilha** | A mesma matéria continua em outro dia | Linha de 2 px em `tinta`, só no mapa |
| **Marca** | Você está aqui: hoje, aba atual, etapa atual | Quadrado ou barra em `foreground` |
| **Marca-texto** | Palavras do edital, copiadas | Fundo `marca`. Nunca em texto nosso |

- **Símbolo provisório** (`prototipo/simbolo.svg`): bolha cheia ligada a uma vazia, feito agora e próximo depois. Não usa letra, então serve para qualquer nome. No app, usa `primary` e `tinta`. Substitui o `icon.svg` atual.
- **Fonte:** Gabarito, variável de 400 a 900, um arquivo de 33 KB servido por nós, com a [licença SIL OFL 1.1](../prototipo/fonte/OFL.txt) ao lado.
- **Ícones:** só a seta de abrir, em traço de 2,5 px. Não há ícone de certo: feito é bolha cheia.
- **Voz:** alguém calmo que já organizou tudo. Informa e indica o próximo passo.

## Tokens
Nomes do shadcn. São novos `tinta`, `tinta-suave`, `tinta-texto`, `marca` e `aviso` (com `-foreground`). Todos mudam em relação ao `globals.css` atual. Componente usa só token, nunca cor direta: assim a paleta se troca num lugar.

**Paleta 1: caneta azul** *(recomendada, falta o dono confirmar)*

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `background` | .985 .004 265 `#f9fafd` | .2 .018 265 `#12161e` | Página |
| `foreground` | .25 .04 265 `#182135` | .94 .008 265 `#e8ebf1` | Texto e marca |
| `card` | .995 .002 265 `#fdfdff` | .235 .02 265 `#191e28` | Campo, bolha vazia, barra de navegação |
| `muted` | .95 .008 265 `#eceef4` | .27 .02 265 `#222630` | Aviso neutro, fundo ao passar o mouse |
| `muted-foreground` | .46 .03 265 `#505869` | .77 .02 265 `#aeb4c1` | Texto secundário |
| `accent` | .955 .024 58 `#fdede1` | .265 .022 50 `#2e221c` | Tarefa de agora, dia escolhido |
| `border` | .89 .012 265 `#d7dbe3` | .36 .02 265 `#383d48` | Linha entre itens. Nunca o único sinal de um controle |
| `input` | .57 .03 265 `#6f778a` | .64 .03 265 `#838c9f` | Borda de campo e de botão com contorno |
| `primary` | .44 .19 264 `#1844b9` | .78 .11 255 `#87bbfd` | Caneta: ação, link, feito |
| `primary-foreground` | .985 .006 250 `#f7fafe` | .19 .04 262 `#0a1326` | Texto na caneta |
| `ring` | .25 .04 265 `#182135` | .94 .008 265 `#e8ebf1` | Foco |
| `tinta` | .6 .155 45 `#c95b20` | .7 .13 50 `#de844f` | Bolha vazia, contorno da cápsula, trilha |
| `tinta-suave` | .89 .065 58 `#fcd1b1` | .42 .075 48 `#6e3f27` | Cápsula de estudo |
| `tinta-texto` | .46 .12 42 `#8d3c19` | .82 .085 55 `#f0b68f` | Sigla, letra na bolha, “Estude agora” |

**Paleta 2: caneta preta.** Mesmos nomes. No protótipo, `data-paleta="preta"`.

| Token | Claro | Escuro |
|---|---|---|
| `background` | .985 .004 200 `#f7fbfb` | .195 .014 220 `#0e1619` |
| `foreground` | .21 .02 250 `#111921` | .95 .01 200 `#e7f1f1` |
| `card` | .995 .002 200 `#fcfefe` | .23 .016 220 `#151f22` |
| `muted` | .95 .008 200 `#e9f0f0` | .265 .018 220 `#1b272b` |
| `muted-foreground` | .44 .025 230 `#45555e` | .78 .02 205 `#a9bbbd` |
| `accent` | .955 .019 198 `#e2f4f5` | .265 .032 210 `#10292e` |
| `border` | .88 .015 210 `#cddadd` | .36 .02 215 `#314044` |
| `input` | .55 .03 220 `#5f767e` | .64 .03 210 `#789296` |
| `primary` | .21 .02 250 `#111921` | .95 .01 200 `#e7f1f1` |
| `primary-foreground` | .985 .005 200 `#f6fbfb` | .2 .014 215 `#0f181a` |
| `ring` | .5 .19 262 `#1e59cd` | .84 .11 90 `#e6c873` |
| `tinta` | .58 .097 205 `#0c8a96` | .66 .09 205 `#42a2ac` |
| `tinta-suave` | .88 .055 198 `#ade3e5` | .4 .055 208 `#1d5057` |
| `tinta-texto` | .43 .075 215 `#035a69` | .82 .07 200 `#8dd2d6` |

**Iguais nas duas**

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `marca` | .9 .13 98 `#f5df74` | .44 .08 95 `#605214` | Trecho literal do edital |
| `marca-foreground` | .25 .03 90 `#272110` | .97 .02 100 `#f8f6e7` | Texto no trecho |
| `aviso` | .95 .055 95 `#faefc5` | .3 .04 90 `#362d15` | Não informado, estimativa, pagamento pendente |
| `aviso-foreground` | .38 .07 80 `#563e0e` | .89 .08 92 `#eeda9e` | Texto no aviso |
| `destructive` | .48 .17 25 `#a92227` | .8 .1 22 `#f8a4a1` | Erro, cancelar, excluir |

`card-foreground` e `accent-foreground` valem `foreground`. O papel do edital é claro nos dois temas, por ser imagem de documento.

**Contraste medido** no Chromium, sobre a cor já convertida em RGB:

| Par | Azul claro | Azul escuro | Preta clara | Preta escura | Mínimo |
|---|---|---|---|---|---|
| `foreground` em `background` | 15,4 | 15,2 | 17,0 | 15,9 | 4,5 |
| `foreground` em `accent` | 14,1 | 12,9 | 15,6 | 13,2 | 4,5 |
| `foreground` em `tinta-suave` | 11,4 | 7,3 | 12,6 | 7,8 | 4,5 |
| `foreground` em `muted` | 13,8 | 12,7 | 15,3 | 13,3 | 4,5 |
| `muted-foreground` em `background` | 6,8 | 8,7 | 7,4 | 9,2 | 4,5 |
| `muted-foreground` em `accent` | 6,2 | 7,4 | 6,8 | 7,6 | 4,5 |
| `muted-foreground` em `card` | 7,0 | 8,0 | 7,6 | 8,4 | 4,5 |
| `muted-foreground` em `muted` | 6,2 | 7,3 | 6,7 | 7,7 | 4,5 |
| `tinta-texto` em `background` | 7,2 | 10,2 | 7,5 | 10,7 | 4,5 |
| `tinta-texto` em `accent` | 6,6 | 8,7 | 6,9 | 8,9 | 4,5 |
| `tinta-texto` em `card` | 7,4 | 9,4 | 7,8 | 9,9 | 4,5 |
| `primary` em `background` | 7,8 | 9,1 | 17,0 | 15,9 | 4,5 |
| `primary` em `accent` | 7,2 | 7,8 | 15,6 | 13,2 | 4,5 |
| `primary-foreground` em `primary` | 7,8 | 9,3 | 17,0 | 15,7 | 4,5 |
| `marca-foreground` em `marca` | 12,0 | 7,1 | 12,0 | 7,1 | 4,5 |
| `aviso-foreground` em `aviso` | 8,7 | 9,8 | 8,7 | 9,8 | 4,5 |
| `destructive` em `background` | 6,8 | 9,3 | 6,8 | 9,4 | 4,5 |
| `destructive` em `accent` | 6,2 | 7,9 | 6,3 | 7,8 | 4,5 |
| `input` em `background` | 4,3 | 5,4 | 4,6 | 5,5 | 3 |
| `input` em `card` | 4,4 | 4,9 | 4,7 | 5,1 | 3 |
| `tinta` em `background` | 4,0 | 6,5 | 4,0 | 6,1 | 3 |
| `tinta` em `card` | 4,1 | 6,0 | 4,1 | 5,6 | 3 |
| `tinta` em `accent` | 3,7 | 5,5 | 3,6 | 5,1 | 3 |
| `ring` em `background` | 15,4 | 15,2 | 6,0 | 11,2 | 3 |
| `ring` em `accent` | 14,1 | 12,9 | 5,5 | 9,3 | 3 |

**Onde a cor pode entrar.** `accent` pinta uma superfície por tela: a tarefa de agora ou o dia escolhido. `tinta` só em bolha, cápsula, trilha e barra de tempo. `primary` só no que se toca ou já foi feito. O resto é neutro, e nenhuma moldura cerca a página.

**Tema:** segue o aparelho, com troca manual em Conta *(falta o dono confirmar)*.
**Tipografia** (rem, base 16 px): apoio 0,9375; corpo 1,0625/1,5; seção 1,375/700; título 1,75/800 (2,25 a partir de 768 px); título da página inicial de 2,625 a 4,75/900. O assunto de agora se ajusta ao tamanho do texto: até 45 letras, de 2,25 a 3,5/800; até 90, de 1,75 a 2,5; acima disso, 1,375/700, sem cortar. Só o mapa usa letra menor, de 0,8125 a 0,875. Linha de até 65 caracteres e `tabular-nums` em número.
**Espaço:** 4, 6, 8, 12, 16, 24, 32, 48 e 64 px. Entre blocos, 24. Margem lateral, 20 (24 a partir de 768 px).
**Raio:** 12 em botão, campo e aviso; 20 na superfície da tarefa e na área de envio; 6 em selo; 4 no papel. Redondo é só bolha e cápsula, então botão nunca é pílula.
**Largura:** coluna de 38rem. Início, Conferir, Hoje e Plano vão até 74rem. Hoje e Plano têm duas colunas a partir de 1024 px, e Conferir a partir de 960.
**Movimento:** 150 a 240 ms, `cubic-bezier(.22, 1, .36, 1)`. A bolha enche em 240 ms, e a próxima tarefa entra em 240. Com `prefers-reduced-motion`, nenhum.
**Sem sombra, gradiente, vidro ou moldura.** Separação é linha ou espaço.

## Mapa da semana
Matéria por dia, em uma tabela de verdade. É o centro de Plano e, a partir de 768 px, aparece em Hoje.

- **Coluna:** botão com dia, número e total (“2h”, “folga”). `aria-pressed` no escolhido, que ganha contorno e faixa `accent`. Hoje leva a marca. Tocar no botão, ou em qualquer célula com o mouse, mostra as tarefas do dia: embaixo no celular, ao lado a partir de 1024 px. Em Hoje, tocar leva para Plano naquele dia.
- **Linha:** sigla em `tinta-texto` e nome da matéria. Sem cor por matéria: quem distingue é a posição, a sigla e o nome. Com menos de 29rem de espaço, o nome fica acima da trilha, e as 7 colunas usam a largura toda (40 px cada em 320 px). Com mais, fica à esquerda. Use *container query*, porque o mapa aparece em larguras diferentes.
- **Nome longo:** até 2 linhas, e o texto inteiro aparece nas tarefas do dia.
- **Sigla:** 3 letras da primeira palavra que distingue a matéria, pulando “Noções”, “Conhecimentos”, “Língua” e preposições. Se repetir, vale a palavra seguinte (`porSiglas` em `prototipo/dados.js`).
- **Número:** minutos somados da matéria no dia. É revisão só quando tudo naquele dia é revisão, e feita só quando tudo está feito.
- **Ordem:** a do edital. Matéria sem tarefa na semana não ganha linha: uma frase embaixo diz quais são.
- **Estados:** comum, dia cheio, folga, só revisão, revisão geral, refeita depois do atraso (dia vazio vira “livre”), 14 matérias, carregando e erro.
- **Leitor de tela:** “45 minutos, revisão, feita”. A coluna escolhida é anunciada em `role="status"`.

## Componentes
Todos têm foco de 3 px em `ring`, com 3 de distância.

| Componente | Regra e estados |
|---|---|
| **Botão** | 48 px. Cheio (um por tela), contorno, perigo (contorno vermelho). Sobre: 14% de `foreground` na cor. Pressionado: escala 0,98. Enviando: `aria-busy`, fundo `muted`, “Salvando…”, ignora novo toque. Desativado: mesmo visual, com `aria-disabled` e o motivo escrito perto. Prefira deixar tocar e explicar |
| **Marcar como feita** | A ação principal do app. Botão cheio de 60 px, largura toda, com uma bolha vazia que se enche ao tocar. Toque duplo não marca duas. Falha: mensagem acima e “Tentar de novo” |
| **Ação em texto** | Sublinhada, área de 44 px. Só para o secundário: Desfazer, Fazer agora, Mudar |
| **Tarefa de agora** | Superfície `accent`: “Estude agora” ou “Revise agora”, assunto, cápsula, matéria, tipo e o botão. Estados: assunto longo, falha ao salvar, dia terminado, folga, semana grátis acabou, dia da prova, sem plano, carregando, não abriu |
| **Linha de tarefa** | Assunto, matéria, “Fazer agora” e cápsula. Feita: bolha cheia pequena, texto secundário e “Desfazer” |
| **Pergunta** | Título em forma de pergunta, trecho da página, por que importa e as bolhas. Data: “Sim, é esta” ou “Não, corrigir”. Peso: 1 a 5, “Outro peso” ou “O edital não diz o peso”. Respondida: vira uma linha com “Mudar” |
| **Dado do edital** | Linha que abre: valor, página e campos preenchidos. Estados: lido, corrigido por você, não informado, incluída por você |
| **Página do edital** | Trecho com o número da página. Abre inteira, com zoom. Sem coordenada do trecho: página inteira, sem destaque. Depois de 7 dias: só o número da página e o trecho |
| **Bolha de escolha** | Rádio nativo com `appearance: none`. Caixa de seleção só vira bolha para “fiz esta”. Consentimento usa a caixa comum |
| **Campo** | Rótulo acima, 48 px, `inputmode` numérico, largura do conteúdo. Erro: borda de 2,5 px, mensagem ligada por `aria-describedby`, valor mantido, foco no primeiro erro |
| **Senha** | Rótulo, dica, campo e botão “Mostrar” ou “Ocultar” ao lado. Senha nova mostra só o tamanho: “12 de 15 caracteres”. Nunca diz se é forte. Colar funciona. Os limites vêm do servidor |
| **Data** | Três campos (dia, mês, ano) e a caixa “É uma estimativa minha” |
| **Horas** | Menos e mais, de 30 em 30 minutos, de 0 (“Folga”) a 12h. No app começa tudo em folga |
| **Nível** | Três bolhas por matéria, nenhuma marcada. Pular conta como “Nunca estudei”, e a tela avisa |
| **Aviso** | Neutro (`muted`), atenção (`aviso`), erro (borda `destructive`, `role="alert"`). Sem listra lateral |
| **Envio e leitura** | “12 de 38 MB” e “Página 42 de 118” com barra real, etapas com “pronto”, “agora” e “depois”, e “Pode fechar esta página”. Nunca porcentagem inventada |
| **Carregando** | Texto (“Abrindo sua semana”) e o contorno da tela parado. Só depois de 300 ms *(Hipótese)* |
| **Navegação** | Hoje, Plano, Edital, Conta, com a marca na atual. Embaixo no celular, no topo a partir de 768 px. Não aparece antes de haver plano |

## Texto
- Frase curta, “você”, verbo no botão. Título já é a resposta: “Cabe tudo até 25/04”.
- Diga **assunto** (não tópico), **matéria** (não disciplina), **não encontrado** (não erro da IA).
- Erro diz o que houve e o que fazer. Sem “ops”, “desculpe” ou “inválido”.
- Nunca: “atrasado”, “pendência”, “você perdeu”, “só hoje”, “não desista”, “acertou”, “errou”, “faltam 103 dias”. Diga “Prova em 25/04” e “Semana 1 de 15”.
- Atraso: “Quinta ficou aberta, e o plano já foi refeito. A prova continua em 25/04.”
- Data confirmada é seca. Data da pessoa leva o selo **estimativa sua** em toda tela onde aparece.
- Sem peso: “O edital não informa pesos. No plano, todas as matérias contam igual.”
- Fora do mapa, sempre 1h30, 45 min, 25/04, R$ 29,90 (com espaço que não quebra). No mapa, só minutos, com legenda. O preço equivalente por mês nunca aparece sem o valor cobrado.

### Telas do plano
Aprovados pelo líder. O texto completo está em `apps/app/src/telas` e `apps/app/src/dados/plano/avisos.ts`.

| Onde | Texto |
|---|---|
| Faixa do exemplo | “Dados de exemplo. Nada aqui é real. O plano é calculado com as suas respostas, e o dia só passa quando você avança.” |
| Hoje, depois do atraso | “Terça ficou aberta, e o plano já foi refeito. A prova continua em 25/04.” Com mais de dois dias: “5 dias ficaram abertos, e o plano já foi refeito.” |
| Hoje, outros dias | “Por hoje é só”, “Hoje é folga”, “Hoje é a prova”, “A prova já passou” |
| O que mudou | Título “O plano foi refeito”. “As tarefas de quinta, 2h, voltaram para o plano. A prova continua em 25/04. O que você já fez está salvo.” |
| O que mudou, tarefas abertas | “Fez alguma e não marcou?”, “Marcar as que fiz”. Com mais de um dia, “Ver as tarefas dos dias abertos” |
| Não cabe | “Não cabe tudo até 25/04”, “Com 4h por semana, faltam 16h30. Dá para resolver de dois jeitos.” Saídas: “Estudar 1h30 a mais por semana” e “Ficar com o mais importante” |
| Não cabe, por atraso | “O que falta não cabe mais até 25/04” |
| Plano | “Semana 1 de 15”, “Próximas semanas”, “Onde vai o seu tempo” |
| Plano, sobra de tempo | “Sobram 3h depois de todos os assuntos. Esse tempo virou reforço do que você já estudou.” |
| Limites | “A prova precisa ser nos próximos 5 anos.” e “Use um número até 1.000.” Os números vêm de `LIMITES`, em `packages/cronograma` |
| Sem plano | “Você ainda não tem um plano. Envie o edital do seu concurso para montar o seu.” *(novo, a aprovar)* |

Enquanto não existir assinatura, nenhuma tela promete parte grátis nem primeira semana.

### Erros de conta
*(A aprovar.)* Ficam em `apps/app/src/lib/conta.ts`. Nenhum diz se o e-mail tem conta.

| Código do servidor | Título | O que fazer |
|---|---|---|
| `credenciais_invalidas` | E-mail e senha não conferem | Conferir os dois. Quem acabou de se cadastrar abre antes o link do e-mail |
| `link_invalido` | Este link não vale mais | Entrar, criar a conta de novo ou pedir outro link |
| `sem_sessao` | Você saiu da conta | Entrar de novo |
| `muitas_tentativas` | Foram muitas tentativas seguidas | “Espere 12 minutos e tente de novo.” O tempo vem do servidor |
| `conta_indisponivel` | As contas estão fora do ar | Tentar mais tarde |
| `envio_indisponivel` | Não conseguimos enviar e-mails agora | Tentar mais tarde |
| `ocupado` | Tem muita gente usando agora | Esperar um minuto |
| `origem_recusada` | Este não é o endereço do site | Abrir pelo endereço oficial |
| `erro_interno`, `corpo_grande`, `formato_recusado` | Não deu certo agora | A falha é nossa. Tentar em alguns minutos |
| *(app)* sem conexão | Não deu para enviar | Conferir a internet |

No campo: “Use pelo menos 15 caracteres.”, “Essa senha é fácil de adivinhar. Use uma frase sua, que não seja o e-mail.”, “Confira o e-mail. Ele tem a forma nome@exemplo.com.”, “Esta não é a sua senha atual.” e “Esta não é a senha do cadastro.”

### Erros de PDF

| Código do leitor | Título | O que fazer |
|---|---|---|
| `protegido_por_senha` | Este PDF tem senha | Baixar de novo ou salvar cópia sem senha |
| `grande_demais` | O arquivo passa de 50 MB | Procurar versão menor ou anexos separados |
| `paginas_demais` | O PDF passa de 300 páginas | Enviar só o edital |
| `nao_e_pdf` | Este arquivo não é um PDF | Baixar o PDF no site da banca |
| `corrompido` | Não conseguimos abrir o arquivo | Baixar de novo |
| `tempo_esgotado` | A leitura demorou demais e parou | Enviar de novo |
| `ocupado` | Seu edital está na fila | Nada, é espera e não erro |
| `pedido_invalido` | Não conseguimos ler agora | Enviar de novo. É falha nossa, registrar no log |
| *(app)* não é edital | Não achamos um concurso neste PDF | Conferir se é o edital de abertura |

Os limites saem da configuração, nunca fixos no texto. Envio que falha não gasta o edital grátis *(aguarda o dono)*.

## Acessibilidade
- WCAG 2.2 AA. Axe sem violação em toda tela, nos dois temas e nas duas paletas.
- Ao trocar de tela, o foco vai para o `h1` e o título da página muda. Ao marcar uma tarefa, vai para a próxima, com aviso em `role="status"`.
- Barra fixa não cobre o foco (`scroll-padding`) e deixa de ser fixa em altura menor que 416 px.
- Funciona em 320 px sem rolar de lado. A página ampliada do edital é a exceção, por ser imagem de documento.
- Cor nunca é o único sinal: revisão tem tracejado, feita tem texto para leitor de tela, e todo estado tem palavra ou forma.
- Tabela com `display: grid` recebe `role` de tabela, linha e célula, porque o navegador pode tirar o significado.
- Alto contraste do sistema (`forced-colors`): bolha cheia, cápsula feita e marca continuam visíveis.
- Imagem do edital leva `alt` com o trecho marcado.

## Mapa de telas
Entre parênteses, os estados. Todos estão no protótipo, em “Todas as telas”.

1. **Entrada:** início (com “Já tenho conta” se as contas estiverem ligadas), criar conta, veja seu e-mail, confirmar e-mail, entrar, esqueci a senha, nova senha, link que não vale mais.
2. **Enviar** (enviando, 8 erros, limite grátis, limite do mês) → **Lendo** (escaneado, fila, matérias do cargo, pronto).
3. **Cargo** (não está na lista) → **Conferir** (falta data e um peso, sem data, sem pesos e 14 matérias, imagens apagadas).
4. **Horas** → **Quanto já sabe** → **Plano pronto** ou **Não cabe**.
5. **Hoje** (revisão, terminou, depois do atraso, data estimada, assunto longo, falha ao salvar, folga, semana grátis acabou, dia da prova, sem plano, carregando, erro) → **O que mudou**.
6. **Plano** (grátis, inteiro, refeito, revisão geral, 14 matérias, carregando, erro). **Edital** (data estimada) → **Retificação** (mudanças, nada muda).
7. **Assinar** → **Pagar** (Pix, Pix vencido, cartão, recusado, confirmado).
8. **Conta** (grátis, cartão, Pix a vencer, Pix vencido, renovação recusada, cancelada, encerrada, valor devolvido) → **Cancelar**, **Desistir em 7 dias**, **Excluir conta**. Hoje existe só: e-mail, trocar a senha, sair deste aparelho e sair de todos.

## Regras de comportamento
- **Data da prova (D21):** sempre confirmada pela pessoa, mesmo quando foi lida. Vale também para a data nova de uma retificação. Sem a resposta, o plano não é montado nem atualizado.
- **Peso não encontrado (D26):** a pessoa informa ou toca em “O edital não diz o peso”. A matéria conta igual às outras, e o plano avisa. Se nenhuma tem peso, não há pergunta por matéria: um aviso só.
- **Vagas (D21):** só informação. Não entram no plano nem pedem confirmação.
- **Conferir:** perguntas abertas no topo, lista do que já veio embaixo (ao lado no computador). O esforço vai para o que falta *(Hipótese)*. Não mostra um dado por vez, porque com muitas matérias vira toque no automático.
- **Atraso:** o plano se refaz antes de a pessoa abrir o app. Hoje já vem certo, com uma linha de aviso. “Fez alguma e não marcou?” corrige depois. Em O que mudou, a explicação e “Ir para hoje” vêm primeiro. Com mais de um dia aberto, a lista começa fechada. A tela não conta quantas tarefas mudaram.
- **Veja seu e-mail:** a mesma tela para criar conta e para esqueci a senha, com ou sem conta. Diz o endereço usado e deixa corrigir.
- **Link do e-mail:** o token sai do endereço assim que a página abre. Confirmar pede a senha do cadastro: “Assim, ninguém abre uma conta no seu lugar.”
- **Entrar e sair** carregam a página inteira, para o que é da conta não ficar na memória.
- **Não cabe:** duas saídas, mais horas ou prioridades. Nenhuma matéria sai inteira, porque pode haver mínimo de pontos por matéria.
- **Retificação:** mostra as mudanças antes de aplicar.
