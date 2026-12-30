# Design

Direção **Pilha**, escolhida pelo dono (D34). O plano é uma pilha de livros por dia, na estante até a prova. O código em `apps/app/src/estilos` é a fonte das medidas. O desenho de partida está em `prototipo/direcoes-2/pilha/`. Os achados **A1 a A8** estão em `design-pesquisa.md`. O que não tem achado é **Hipótese**.

## Princípios
1. **Uma resposta por tela.** Em Hoje, é “o que estudar agora” (A1).
2. **O app se ajusta, a pessoa não paga dívida.** Atraso nunca é vermelho, contador nem culpa (A2, A5).
3. **Mostrar de onde veio e o que mudou.** Dado tem página. Plano refeito mostra o dia de antes e o de agora (A3).
4. **Tudo que se toca se desfaz**, ou pede uma confirmação só (A4).
5. **O desenho informa.** Livro, espessura e prateleira só entram onde mostram um dado da pessoa. Formulário é papel calmo.

## O que cada forma quer dizer
| Forma | Quer dizer |
|---|---|
| **Livro deitado** | Uma tarefa. A espessura é o tempo |
| **Livreto** (miolo claro, cor só na aba) | Revisão |
| **Visto** | Feita |
| **Pilha na prateleira** | Um dia. A altura é o total do dia |
| **Livro em pé** | Uma matéria na semana. A largura é o tempo |
| **Bloco amarelo com a data** | A prova |
| **Fita com data riscada** | A tarefa mudou de dia |
| **Gato** | Folga, e só folga |
| **Livro aberto** | Formulário: título na página colorida, campos na página clara |
| **Pilha de passos** | Em que ponto da montagem a pessoa está. Contorno é passo que falta |

## Espessura
- Uma unidade é 15 minutos, o menor pedaço do plano. `lib/capas.ts` transforma minutos em classe (`tam-4` é 1h) e o CSS multiplica pela escala da tela.
- A escala muda por tela, nunca por livro: dentro da mesma prateleira, o dobro do tempo tem o dobro da altura. Dia cheio encolhe a prateleira inteira.
- **Onde há texto para ler** (Hoje, dia escolhido, o que mudou), a espessura é o mínimo, e o livro cresce até o texto caber.
- Número fixo só em pilha anônima (`PilhasSemNome`), que é desenho sem dado: contas, sem plano e página inicial de produção.
- A CSP barra `style` no HTML e `data:` no CSS. Use classe, CSSOM ou atributo de SVG. O visto é `clip-path`.

## Capas
- Seis cores por seis estampas, pela posição da matéria no edital: 36 sem repetir, iguais em toda tela e depois de refazer o plano.
- Cor não identifica matéria. O nome está sempre em texto. Na lombada estreita entra a sigla de 3 letras, e o nome fica no texto para leitor de tela e na lista “Onde vai o seu tempo”.
- Nunca use a cor da capa para dizer bom, ruim ou prioridade.

## Tokens
Um tema só, escuro. Ficam em `app/globals.css`. `.folha-clara` troca os papéis de uma vez dentro do papel.

| Token | Valor | Uso |
|---|---|---|
| `--parede` | `#0e3a2d` | Fundo da página |
| `--fundo` | `#0a2c22` | Aviso e campo sobre a parede |
| `--claro` | `#f4eedd` | Texto na parede, papel dos formulários |
| `--tinta` | `#1a1512` | Texto em livro e papel, botão da tarefa de agora |
| `--amarelo` | `#ffc933` | Ação principal na parede e prova |
| `--miolo` | `#e2dccb` | Livreto de revisão |
| `--tabua`, `--tabua-escura` | `#d08c4a`, `#8f5524` | Prateleira |
| `--muted-foreground` | `#cfe0d5` | Texto secundário na parede |
| `--input` | `#9fbcae` | Borda de campo na parede |
| `--destructive` | `#ffb3a1` | Erro e excluir na parede |

Capas: rosa `#f7a8c4`, amarela `#ffc933`, azul `#a9d3f5`, laranja `#f47b3a`, creme `#f4eedd`, lilás `#b9a2f2`.

Contraste, calculado pela fórmula da WCAG: texto na parede 10,9; secundário na parede 9,2; erro na parede 7,4; borda de campo 6,2; tinta no amarelo 11,8. Tinta nas capas: a menor é a laranja, com 6,7. Texto na tábua, 5,6.

## Letra, forma e movimento
- **Anybody** (títulos, lombadas, botões): variável em peso e largura. Título em 62% de largura, para caber na lombada. **Chivo** (todo o resto). Arquivos e licença SIL OFL 1.1 em `apps/app/src/fontes`.
- Corpo de 18 px, linha de até 65 letras, `tabular-nums` em número. Só etiqueta de lombada e de prateleira usa menos de 15 px.
- **Nome longo:** até 46 letras, o título se ajusta à lombada (`Cabe`). Acima de 46, 90 e 240, a letra diminui e quebra linha. Nunca se corta em Hoje, no dia escolhido e no que mudou. Na prateleira pode haver reticências, porque o dia escolhido mostra o nome inteiro.
- Cantos de 3 px. Sem cápsula, vidro, brilho ou sombra solta. A única sombra é a da lombada e a da tábua.
- **Movimento:** 150 a 240 ms, `cubic-bezier(.2, .8, .2, 1)`. A tarefa feita sai da pilha em 240 ms. Com `prefers-reduced-motion`, nenhum.

## Largura
- Acima de 820 px: livro aberto em duas páginas, estante de cinco semanas por fila, prateleira de ponta a ponta com título em cada livro. O conteúdo para em 1600 px.
- Até 820 px: uma página, pilhas da semana sem título (só capa e visto), uma faixa baixa por semana na estante.
- Plano com mais de 16 semanas mostra 10 e um botão para as outras. Com mais de 10 matérias, “Onde vai o seu tempo” mostra 8 e abre o resto. Com uma semana só, não há estante.
- Em 320 px, nada rola de lado. A página ampliada do edital é a exceção, por ser imagem de documento.

## Componentes
| Componente | Regra |
|---|---|
| **Botão** | 60 px. Cheio, um por tela; contorno para o resto. Enviando: `aria-busy`. Impedido: deixe tocar e explique |
| **Ação em texto** | Sublinhada, área de 44 px. Só para o secundário |
| **Tarefa de agora** (`telas/hoje.tsx`) | O livro de cima, com “Marcar como feita” |
| **Prateleira** | Sete dias. Cada dia é botão ou link com nome, número e total. Folga tem o gato, dia vazio diz “livre” |
| **PilhaDoDia** | O dia escolhido, com tudo escrito |
| **Estante** | Semanas até a prova. “Semana N” abre a semana, e “N assuntos novos” mostra a lista |
| **Caderno** | Formulários e textos longos. No pé da página colorida: passos, horas da semana ou matérias do edital |
| **Palco** | Uma mensagem só: folga, prova, sem plano, erro |
| **Campo** | Rótulo acima, erro ligado por `aria-describedby`, valor mantido, foco no primeiro erro |
| **Data** | Três campos (dia, mês, ano) e a caixa “É uma estimativa minha” |
| **Senha** | “Mostrar” ao lado. Senha nova diz só o tamanho. Colar funciona |
| **Horas** | Menos e mais, de 30 em 30 minutos, de folga a 12h. Ao lado, a semana vira pilha |
| **Página do edital** | Trecho com o número da página. Abre inteira, com zoom |
| **Aviso** | Superfície neutra. Erro: contorno e `role="alert"`. Sem listra lateral |
| **Carregando** | Texto e pilhas sem nome, paradas, depois de 300 ms |

## Evite
- Livro como enfeite em formulário, ou medida que não vem do plano.
- Mais de um botão cheio por tela, vermelho para atraso, sequência, medalha, contagem de dias.
- Gato fora da folga, livro com rosto, textura de papel, sombra de vidro.
- Matéria dita só pela cor.

## Texto
- Frase curta, “você”, verbo no botão. Título já é a resposta: “Cabe tudo até 25/04”.
- Diga **assunto** (não tópico), **matéria** (não disciplina), **não encontrado** (não erro da IA).
- Erro diz o que houve e o que fazer. Sem “ops”, “desculpe” ou “inválido”.
- Nunca: “atrasado”, “pendência”, “você perdeu”, “só hoje”, “não desista”, “acertou”, “errou”, “faltam 103 dias”. Diga “Prova em 25/04” e “Semana 1 de 15”.
- Atraso: “Quinta ficou aberta, e o plano já foi refeito. A prova continua em 25/04.”
- Data confirmada é seca. Data da pessoa leva o selo **estimativa sua** em toda tela onde aparece.
- Sem peso: “O edital não informa pesos. No plano, todas as matérias contam igual.”
- Sempre 1h30, 45 min, 25/04, R$ 29,90 (com espaço que não quebra). Só na beira da prateleira, onde cabe pouco, “45m”. O preço equivalente por mês nunca aparece sem o valor cobrado.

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
| Plano | “Semana 1 de 15”, “Até a prova”, “Onde vai o seu tempo” |
| Plano, sobra de tempo | “Sobram 3h depois de todos os assuntos. Esse tempo virou reforço do que você já estudou.” |
| Limites | “A prova precisa ser nos próximos 2 anos.” e “Use um número até 1.000.” Os números vêm de `LIMITES`, em `apps/app/src/lib/limites.ts` |
| Sem plano | “Você ainda não tem um plano. Envie o edital do seu concurso para montar o seu.” *(novo, a aprovar)* |
| Enviar *(a aprovar)* | “Envie o PDF ou digite os dados”. “Hoje o site lê o texto do PDF, mas ainda não separa as matérias e a data da prova. Nos dois caminhos, quem passa esses dados é você.” Os dois botões têm o mesmo peso: “Escolher o PDF” e “Digitar os dados” |
| Enviando *(a aprovar)* | “12 de 38 MB”. “Deixe esta página aberta até o envio terminar. Depois, pode fechar.” |
| Leitura na conta *(a aprovar)* | “Seu edital está na fila” e “Lendo seu edital”, com “Pode fechar esta página.” Sem página N de M |
| Leitura pronta *(a aprovar)* | “Lemos 40 páginas”. “A parte que separa as matérias e a data da prova ainda está em construção. Por enquanto, quem digita esses dados é você.” |
| Cancelar a leitura *(a aprovar)* | “Cancelar a leitura? O PDF é apagado. O envio continua contando nos 5 por dia.” Saídas: “Sim, cancelar” e “Não cancelar” |
| Sem plano, com PDF *(a aprovar)* | “Estamos lendo seu PDF”, “Seu PDF está lido” ou “Não deu para ler seu PDF” |
| Lista de editais *(a aprovar)* | “PDF enviado em 30/12 às 14h20”, com “Na fila para ser lido”, “Sendo lido agora”, “Lido. Falta passar os dados” ou “Não deu para ler” |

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
Ficam em `apps/app/src/lib/erros-de-pdf.ts`.

| Código do leitor | Título | O que fazer |
|---|---|---|
| `protegido_por_senha` | Este PDF tem senha | Baixar de novo ou salvar cópia sem senha |
| `grande_demais` | O arquivo passa de 50 MB | Procurar versão menor ou anexos separados |
| `paginas_demais` | O PDF passa de 300 páginas | Enviar só o edital |
| `nao_e_pdf` | Este arquivo não é um PDF | Baixar o PDF no site da banca |
| `ocr_demais` | Este PDF tem muitas páginas escaneadas | Procurar um PDF em que dê para selecionar o texto |
| `corrompido` | Não conseguimos abrir o arquivo | Baixar de novo |
| `tempo_esgotado` | A leitura demorou demais e parou | Enviar de novo |
| `falha_interna` | Não conseguimos ler agora | Enviar de novo. É falha nossa |
| *(só no exemplo)* não é edital | Não achamos um concurso neste PDF | Conferir se é o edital de abertura |

Depois de recebido o arquivo, `grande_demais` fala do texto: “Este PDF tem texto demais”.

No envio *(a aprovar)*:

| Código do servidor | Título | O que fazer |
|---|---|---|
| `interrompido` ou sem internet | O envio parou no meio | Conferir a conexão e enviar de novo |
| `leitura_em_andamento` | Já tem um PDF seu chegando | Esperar. Se a leitura já começou, a tela mostra “Ver a leitura” |
| `envios_demais` | Você já enviou 5 PDFs em 24 horas | “Dá para enviar outro em 3 horas.” Ou digitar |
| `ocupado` | Tem muita gente enviando agora | Esperar o tempo que o servidor disse |
| `sem_sessao` | Você saiu da conta | Entrar de novo e voltar para a mesma tela |
| `nao_encontrado` | O envio de PDF está desligado agora | Digitar os dados |

Os limites saem da configuração, nunca fixos no texto. Envio que falha não gasta o edital grátis *(aguarda o dono)*.

## Acessibilidade
- WCAG 2.2 AA. Axe sem violação em toda tela, em 320, 768 e 1280 px.
- O desenho é decoração. Para leitor de tela, dia e semana são listas com assunto, tempo, matéria e “feita” em texto.
- Foco com dois tons, para aparecer na parede, no papel e em qualquer capa.
- Ao trocar de tela, o foco vai para o `h1`. Ao marcar uma tarefa, vai para a próxima, com aviso em `role="status"`.
- Barra fixa não cobre o foco e deixa de ser fixa em tela baixa. Alvo de 44 px no principal, 24 no mínimo.
- Imagem do edital leva `alt` com o trecho marcado.

## Telas
1. **Entrada:** início, criar conta, veja seu e-mail, confirmar, entrar, esqueci a senha, nova senha, link que não vale mais.
2. **Montar o plano:** enviar ou digitar → lendo → cargo → conferir → horas → quanto já sabe → plano pronto ou não cabe.
3. **Usar:** hoje → o que mudou, plano, edital, conta.
4. **Fora do caminho:** sem plano, carregando, não abriu, erro, página não encontrada.

Os estados de cada tela estão em `apps/app/src/dados/exemplo/estados.ts` e abrem com `?exemplo=nome` no modo de exemplo. Assinar, pagar e retificação ainda não têm tela na Pilha.

## Regras de comportamento
- **Data da prova (D21):** sempre confirmada pela pessoa, mesmo quando foi lida. Vale também para a data nova de uma retificação. Sem a resposta, o plano não é montado nem atualizado.
- **Peso não encontrado (D26):** a pessoa informa ou toca em “O edital não diz o peso”. A matéria conta igual às outras, e o plano avisa. Se nenhuma tem peso, não há pergunta por matéria: um aviso só.
- **Vagas (D21):** só informação. Não entram no plano nem pedem confirmação.
- **Conferir:** perguntas abertas no topo, lista do que já veio embaixo (na outra página no computador). O esforço vai para o que falta *(Hipótese)*. Não mostra um dado por vez, porque com muitas matérias vira toque no automático.
- **Atraso:** o plano se refaz antes de a pessoa abrir o app. Hoje já vem certo, com uma linha de aviso. “Fez alguma e não marcou?” corrige depois. Em O que mudou, a explicação e “Ir para hoje” vêm primeiro. Com mais de um dia aberto, a lista começa fechada. A tela não conta quantas tarefas mudaram.
- **Veja seu e-mail:** a mesma tela para criar conta e para esqueci a senha, com ou sem conta. Diz o endereço usado e deixa corrigir.
- **Link do e-mail:** o token sai do endereço assim que a página abre. Confirmar pede a senha do cadastro: “Assim, ninguém abre uma conta no seu lugar.”
- **Leitura do PDF:** a tela pergunta a cada 3 s, só com a aba à vista. O leitor de tela ouve a etapa quando ela muda, e não a cada pergunta. Quem volta acha a leitura em Hoje, em Plano e na lista de editais. Digitar os dados usa o mesmo edital do PDF.
- **Entrar e sair** carregam a página inteira, para o que é da conta não ficar na memória.
- **Não cabe:** duas saídas, mais horas ou prioridades. Nenhuma matéria sai inteira, porque pode haver mínimo de pontos por matéria.
- **Retificação:** mostra as mudanças antes de aplicar.
