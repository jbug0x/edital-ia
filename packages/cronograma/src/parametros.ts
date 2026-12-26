/**
 * Todos os números do motor. São hipóteses a ajustar com uso real, não fatos sobre aprendizagem.
 *
 * Quanto tempo leva um assunto? O edital não diz. O modelo:
 * 1. O tempo que sobra depois da revisão geral e das revisões é dividido entre as matérias, na proporção
 *    de pontos x necessidade do nível.
 * 2. A parte de cada matéria é dividida por igual entre os assuntos dela.
 * 3. Só o mínimo por assunto, conforme o nível, decide se "cabe". Na divisão vale um piso menor, para o tempo
 *    seguir os pontos. O máximo por assunto manda o que passar para o reforço, que também segue os pontos.
 */

/** Menor pedaço de tempo do plano. Os minutos livres são múltiplos de 30, então nenhum dia sobra quebrado. */
export const PASSO = 15;

export const PARAMETROS = {
  /** Parte do tempo total (já estudado + restante) guardada para a revisão geral. Regra: 10 a 15%. */
  reservaFinal: 0.125,
  /** Maior bloco de uma tarefa. */
  blocoMaximo: 60,
  /** Dias depois de terminar o assunto. Quando falta tempo, cede primeiro o último da lista. */
  revisoes: [1, 7, 30],
  minutosPorRevisao: 15,
  /** Menor tempo que a divisão pelos pontos dá a um assunto, quando o plano cabe. */
  pisoPorAssunto: 30,
  /** Tarefa de reforço, que ocupa o tempo que sobra depois de todo o conteúdo. */
  minutosPorReforco: 30,
  /** Enquanto há conteúdo novo, as revisões ocupam no máximo esta parte do dia. */
  revisaoNoDia: 0.5,
  /** Ao sugerir mais horas, um dia só passa daqui depois que os outros dias da semana chegaram aqui. */
  sugestaoPorDia: 240,
  /** `necessidade` multiplica os pontos da matéria. `minimo` e `maximo` são minutos por assunto. */
  niveis: {
    nunca: { necessidade: 1, minimo: 60, maximo: 600 },
    ja_vi: { necessidade: 0.6, minimo: 45, maximo: 360 },
    domino: { necessidade: 0.3, minimo: 30, maximo: 180 },
  },
} as const;

/** Limites da entrada, contra número hostil e erro de digitação. */
export const LIMITES = {
  materias: 100,
  topicos: 5_000,
  progresso: 50_000,
  questoes: 1_000,
  peso: 1_000,
  /** Cerca de 5 anos. */
  diasAteAProva: 1_830,
} as const;
