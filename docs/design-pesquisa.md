# Pesquisa de design

Feita em 25/12/2026, lendo páginas públicas. **Nenhum app foi instalado ou usado, e nenhum usuário foi entrevistado.** Cada loja mostra só 3 ou 4 avaliações por página, então elas provam que o problema existe, não que é comum. Preço e concorrência ficam em `docs/marketing/`.

## Produtos de referência

| Produto | O que ajuda | Onde falha |
|---|---|---|
| [Estudei](https://apps.apple.com/br/app/estudei/id6740289500) | Cronograma automático, edital em tópicos, pausa para dias de folga | A pausa existe para que a “constância não quebra”: a folga precisa de proteção porque há sequência a perder. Um usuário pede para ver “a matéria do dia” sem abrir o app |
| [Estudaqui](https://apps.apple.com/br/app/estudaqui-seu-plano-de-estudo/id1445700738) | Plano a partir da prova e do nível em cada matéria | Para dividir um assunto longo, um usuário teve de criar “vários assuntos repetidos” |
| [Gran Gerenciador](https://apps.apple.com/br/app/gran-gerenciador-de-estudos/id1535120105) | Revisões por assunto e histórico | Registrar o estudo é o ponto fraco: trava ao salvar e não deixa editar depois |
| [Aprovado](https://apps.apple.com/br/app/aprovado/id586767537) | Revisões por dia, semana e mês | Um usuário achou o desenho pouco intuitivo para planejar o futuro e voltou ao calendário comum |
| [MyStudyLife](https://apps.apple.com/us/app/mystudylife-study-planner/id910639339) | Agenda diária e semanal | Depois de uma atualização: só dá para ver a tarefa pelo calendário, toda tarefa exige hora, e a data pula sozinha para o dia seguinte |
| [Structured](https://apps.apple.com/us/app/structured-daily-planner/id1499198946) | Replaneja tarefas perdidas, e uma avaliação elogia isso | A mesma pessoa pede que o resto do dia ande sozinho quando algo novo entra |
| [Todoist](https://www.todoist.com/help/articles/introduction-to-due-dates-and-due-times-q7VobO) | Botão que remarca o que venceu | O botão some conforme a visualização, mesmo com tarefas vencidas |
| [Anki](https://docs.ankiweb.net/faqs/resetting-progress-in-a-deck) | Para atraso, recomenda um limite diário em vez de recomeçar | [No fórum](https://forums.ankiweb.net/t/adressing-backlog/43842), quem tem atraso e prova perto precisa montar a recuperação na mão |

## Achados e o que fizemos com eles

| # | Achado | No design |
|---|---|---|
| A1 | “O que estudo hoje?” ainda exige procurar (Estudei, MyStudyLife) | Hoje é a primeira tela e mostra uma tarefa só em destaque |
| A2 | Remarcar vencidas à mão é trabalho extra ou fica escondido (Structured, Todoist, Anki) | O plano se refaz sozinho, e o total do dia respeita as horas da pessoa |
| A3 | Mudança de data sem aviso irrita (MyStudyLife) | Todo replanejamento mostra o que mudou, com antes e depois |
| A4 | Registrar estudo falha ou não tem volta (Gran Gerenciador, MyStudyLife) | Um toque para marcar, “Desfazer” sempre visível, falha ao salvar explicada no lugar |
| A5 | Sequência de dias transforma folga em perda (Estudei) | Sem sequência, medalha ou ranking. Folga é um estado normal |
| A6 | Assunto longo precisa de várias sessões (Estudaqui) | A tarefa aparece como “Continuação” |
| A7 | Cancelar assinatura é difícil em apps de estudo. Relatos: opção [“bem escondida” e janelas demais](https://uk.trustpilot.com/review/studymode.com?page=6), [renovação sem saber](https://uk.trustpilot.com/review/www.quizlet.com?page=8), [cobrança anual sem aviso](https://www.trustpilot.com/review/www.studysmarter.academy) | “Cancelar assinatura” fica visível em Conta, com uma confirmação só. A renovação e a próxima cobrança aparecem antes de pagar |
| A8 | Perder o acesso na hora do cancelamento gera reclamação (mesma página do StudyMode) | A tela diz até quando o acesso vale antes de confirmar |

## Diretrizes usadas

- **Conferir dados:** [GOV.UK, check answers](https://design-system.service.gov.uk/patterns/check-answers/): link para mudar cada item, valor já preenchido e volta à lista depois de corrigir.
- **Erro de IA:** [Google PAIR](https://pair.withgoogle.com/chapter/errors-failing/): deixar a pessoa corrigir, explicar a falta e devolver o controle.
- **Números:** [GOV.UK, text input](https://design-system.service.gov.uk/components/text-input/): `inputmode` em vez de `type="number"`, que muda o valor sem querer. Rótulo acima do campo, sem texto de exemplo dentro dele.
- **Data:** [GOV.UK, date input](https://design-system.service.gov.uk/components/date-input/): três campos para data que a pessoa já sabe ou pode consultar, sem pular o foco.
- **Mensagem de erro:** [GOV.UK, error message](https://design-system.service.gov.uk/components/error-message/): dizer o que houve e como resolver, junto do campo e no resumo, sem apagar o que foi digitado.
- **Espera longa:** [NN/g](https://www.nngroup.com/articles/progress-indicators/): acima de 10 segundos, nada de animação em laço sozinha. Mostrar quanto já foi e deixar parar.
- **Acessibilidade:** [WCAG 2.2](https://www.w3.org/TR/WCAG22/): contraste 4,5:1 no texto e 3:1 nos controles, uso em 320 px, foco não coberto. [Alvo mínimo de 24 px](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). [Revisão antes de compromisso financeiro](https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html).
- **Compra e arrependimento:** [Decreto 7.962/2013](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm), arts. 4º e 5º: resumo antes de contratar, contrato que dê para guardar e desistência pelo mesmo meio da compra. Não é parecer jurídico.

## Não encontrado
- App de estudo que mostre a página de origem de cada dado lido do edital.
- Como esses apps avisam que o plano **não cabe** até a prova.
- Como o Estudei trata atraso. A descrição na loja não diz.
- Avaliações no Google Play (o endereço testado deu 404) e no Reclame Aqui (403, sem contornar).
- Guia de tipografia do Design System do gov.br (a página abriu sem o conteúdo).

As soluções para “não cabe” e para a conferência são, portanto, **Hipótese** até o teste com pessoas.
