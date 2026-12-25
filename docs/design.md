# Design

Regras para implementar as telas. O exemplo vivo é `prototipo/index.html` (abre com duplo clique). Os achados **A1 a A8** estão em `design-pesquisa.md`. O que não tem achado é **Hipótese**, a testar com 5 pessoas que estudam para concurso.

## Princípios
1. **Uma resposta por tela.** Em Hoje, é “o que estudar agora” (A1).
2. **O app se ajusta, a pessoa não paga dívida.** Atraso nunca é vermelho, nem contador, nem culpa (A2, A5).
3. **Mostrar de onde veio e o que mudou.** Dado tem página. Replanejamento tem antes e depois (A3).
4. **Tudo que se toca se desfaz**, ou pede uma confirmação só (A4).
5. **Dinheiro às claras.** Valor de hoje, próxima cobrança e como sair, antes de pagar (A7, A8).

## Identidade
- **Ideia:** a lousa diz o que estudar, e o marca-texto mostra o que saiu do edital. São os dois únicos elementos de marca, e os dois têm função. *(Hipótese)*
- **Símbolo provisório:** folha verde com três linhas e a do meio marcada em amarelo (`prototipo/simbolo.svg`). Não usa letra, então serve para qualquer nome. Substitui o `icon.svg` atual.
- **Fonte:** Atkinson Hyperlegible Next, variável, um arquivo de 33 KB servido por nós. Foi [feita para baixa visão, com letras difíceis de confundir](https://github.com/googlefonts/atkinson-hyperlegible-next), e o zero cortado ajuda em datas e pesos. Licença [SIL OFL 1.1](https://raw.githubusercontent.com/googlefonts/atkinson-hyperlegible-next/main/OFL.txt): o texto acompanha o arquivo. Se ela ajuda leitura cansada à noite, é Hipótese.
- **Ícones:** só dois, *certo* e *seta de abrir*, em traço de 2,5 px. Navegação e botões usam palavras.
- **Voz:** alguém calmo que já organizou tudo. Informa e indica o próximo passo.

## Tokens
Os nomes seguem o shadcn. Novos em relação ao `globals.css`: tudo que não é `background`, `foreground`, `primary`, `ring` e `radius`, que ficam como estão.

| Token | Claro (oklch) | Escuro (oklch) | Uso |
|---|---|---|---|
| `background` / `foreground` | .98 .004 165 / .25 .015 165 | .21 .012 165 / .89 .01 165 | Página e texto |
| `muted` / `muted-foreground` | .945 .008 165 / .45 .02 165 | .26 .014 165 / .74 .015 165 | Aviso neutro, texto secundário |
| `border` | .87 .01 165 | .35 .015 165 | Linha entre itens. Nunca o único sinal de um controle |
| `input` | .57 .02 165 | .6 .02 165 | Borda de campo e botão |
| `primary` / `primary-foreground` | .42 .075 165 / .98 .004 165 | .8 .08 165 / .21 .012 165 | Botão, link, foco |
| `lousa` / `-foreground` / `-muted` | .36 .065 165 / .98 .004 165 / .88 .03 165 | .34 .055 165 / .96 .008 165 / .86 .03 165 | Só em Hoje, uma por tela |
| `marca` / `-foreground` | .91 .12 100 / .25 .015 165 | .43 .075 95 / .97 .02 100 | Só trecho literal do edital |
| `aviso` / `-foreground` | .955 .04 90 / .41 .08 70 | .29 .035 85 / .88 .08 88 | Não encontrado, estimativa, pagamento pendente |
| `destructive` | .48 .17 27 | .8 .1 25 | Erro, cancelar, excluir |

**Contraste medido** no Chromium, claro / escuro:

| Par | Claro | Escuro | Mínimo |
|---|---|---|---|
| `foreground` no fundo | 15,0 | 12,8 | 4,5 |
| `muted-foreground` no fundo | 7,0 | 7,7 | 4,5 |
| `muted-foreground` em `muted` | 6,3 | 6,8 | 4,5 |
| `primary` no fundo | 7,7 | 9,8 | 4,5 |
| `input` no fundo | 4,2 | 4,5 | 3 |
| Texto da lousa / secundário | 9,9 / 7,4 | 10,2 / 7,6 | 4,5 |
| Texto no marca-texto | 12,2 | 7,4 | 4,5 |
| Texto no aviso | 7,9 | 9,8 | 4,5 |
| `destructive` no fundo | 6,7 | 9,1 | 4,5 |

**Tipografia** (rem, base 16 px): secundário 0,9375; corpo 1,0625 com entrelinha 1,5; seção 1,25/700; título 1,625/700 (2 a partir de 768 px); assunto na lousa de 1,875 a 2,75/700. Linha de até 65 caracteres. Números com `tabular-nums` em colunas.

**Espaço:** 4, 6, 8, 12, 16, 24 e 48 px. Entre blocos, 24. Margem lateral, 20.
**Raio:** 8 em controles e avisos, 14 na lousa e na área de envio, 4 em selo e marca-texto.
**Largura:** coluna de 38rem. Hoje, conferência e plano usam até 68rem com duas colunas a partir de 960 px.
**Movimento:** 150 a 220 ms, `cubic-bezier(.22, 1, .36, 1)`, só para troca de tarefa, seta e botão. Com `prefers-reduced-motion`, nenhum.
**Sem sombra, gradiente ou vidro.** Separação é linha ou espaço. Caixa só para aviso e para opção que se escolhe.

## Componentes

| Componente | Regra e estados |
|---|---|
| **Botão** | 48 px. Cheio (um por tela), contorno, perigo (contorno vermelho). Estados: normal, sobre, pressionado (escala 0,98), foco (2 px com 3 de distância), enviando (texto “Salvando…”, ignora novo toque). Não desative para impedir erro: deixe tocar e explique |
| **Ação em texto** | Sublinhada, área de 44 px. Para o que é secundário |
| **Lousa** | Rótulo (“Estude agora” ou “Revise agora”), assunto, matéria, minutos e um botão. Estados: tarefa, falha ao salvar, dia terminado, folga, semana grátis acabou, dia da prova, sem plano |
| **Linha de tarefa** | Assunto, matéria e minutos. “Fazer agora” leva a tarefa para a lousa. Feita: ícone, cinza e “Desfazer” |
| **Dado conferível** | Linha que abre: valor, trecho em marca-texto, página e campos já preenchidos. Estados: lido, não encontrado (fundo `aviso` e texto), corrigido por você, peso não informado, incluída por você |
| **Página do edital** | Celular: faixa do trecho dentro da linha. A partir de 960 px: coluna fixa à direita. Abre em tela cheia com zoom. Sem coordenada do trecho: página inteira, sem destaque. Depois de 7 dias: só o número da página e o trecho |
| **Campo** | Rótulo acima, 48 px, `inputmode` numérico, largura do conteúdo. Erro: borda de 2 px, mensagem ligada por `aria-describedby`, valor mantido, foco no primeiro erro |
| **Data** | Três campos (dia, mês, ano) e a caixa “É uma estimativa minha” |
| **Horas** | Menos e mais, de 30 em 30 minutos, de 0 (“Folga”) a 12h. No app começa tudo em folga |
| **Nível** | Três opções por matéria, nenhuma marcada. Pular conta como “Nunca estudei”, e a tela avisa |
| **Aviso** | Neutro (`muted`), atenção (`aviso`), erro (borda `destructive`, `role="alert"`). Sem listra lateral |
| **Leitura** | “Página 42 de 118” com barra real, etapas e “Pode fechar esta página”. Nunca porcentagem inventada |
| **Navegação** | Hoje, Plano, Edital, Conta. Embaixo no celular, no topo a partir de 768 px. Não aparece antes de haver plano |

## Texto
- Frase curta, “você”, verbo no botão. Título já é a resposta: “Cabe tudo até 25/04”.
- Diga **assunto** (não tópico), **matéria** (não disciplina), **não encontrado** (não erro da IA).
- Erro diz o que houve e o que fazer. Sem “ops”, “desculpe” ou “inválido”.
- Nunca: “atrasado”, “pendência”, “você perdeu”, “só hoje”, “não desista”.
- Atraso: “Quinta ficou aberta, e o plano já foi refeito. A prova continua em 25/04.”
- Data do edital é seca. Data da pessoa leva o selo **estimativa sua** em toda tela onde aparece.
- Sempre 1h30, 45 min, 25/04, R$ 29,90. O preço equivalente por mês nunca aparece sem o valor cobrado.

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
- WCAG 2.2 AA. Axe sem violação em toda tela, nos dois temas.
- Ao trocar de tela, o foco vai para o `h1` e o título da página muda. Ao marcar uma tarefa, vai para a próxima, com aviso em `role="status"`.
- Barra fixa não cobre o foco (`scroll-padding`) e deixa de ser fixa em altura menor que 416 px.
- Funciona em 320 px sem rolar de lado. A página ampliada do edital é a exceção, por ser imagem de documento.
- Cor nunca é o único sinal: todo estado tem palavra.
- Imagem do edital leva `alt` com o número da página, e o trecho está em texto ao lado.

## Mapa de telas
Entre parênteses, os estados. Todos estão no protótipo.

1. **Entrada:** início, entrar (só o passo).
2. **Enviar** (8 erros, limite grátis, limite do mês) → **Lendo** (escaneado, fila, matérias do cargo, pronto).
3. **Cargo** (não está na lista) → **Conferir** (peso não encontrado, sem data, imagens apagadas).
4. **Horas** → **Quanto já sabe** → **Plano pronto** ou **Não cabe**.
5. **Hoje** (revisão, terminou, depois do atraso, data estimada, falha ao salvar, folga, semana grátis acabou, dia da prova, sem plano) → **O que mudou**.
6. **Plano** (grátis, inteiro). **Edital** (data estimada) → **Retificação** (mudanças, nada muda).
7. **Assinar** → **Pagar** (Pix, Pix vencido, cartão, recusado, confirmado).
8. **Conta** (grátis, cartão, Pix a vencer, Pix vencido, renovação recusada, cancelada, encerrada, valor devolvido) → **Cancelar**, **Desistir em 7 dias**, **Excluir conta**.

## Direções exploradas
As descartadas continuam navegáveis no protótipo. As duas escolhas são **Hipótese**.

- **Hoje. Escolhida: uma tarefa na lousa e o resto em lista.** Responde sem pedir decisão, e “Fazer agora” mantém a liberdade de trocar. Descartada: *folha do dia*, com todas as tarefas iguais. A pessoa ainda teria que escolher por onde começar (A1).
- **Conferir. Escolhida: lista com o que falta no topo, já aberto.** O esforço vai para o dado que falta, e o conjunto fica à vista, no padrão do GOV.UK. Descartada: *um dado por vez*. Obriga a passar por tudo e, com muitas matérias, vira toque no automático.

## Regras de comportamento propostas
- **Atraso:** o plano se refaz antes de a pessoa abrir o app. Hoje já vem certo, com uma linha de aviso. “Fez alguma e não marcou?” corrige depois.
- **Peso não encontrado:** a pessoa informa ou toca em “O edital não diz o peso”. Aí conta como 1, sempre com a marca “peso não informado”.
- **Não cabe:** duas saídas, mais horas ou prioridades. Nenhuma matéria sai inteira, porque pode haver mínimo de pontos por matéria.
- **Retificação:** mostra as mudanças antes de aplicar.
