const MINUTO = 60;
const KB = 1024;
const MB = 1024 * KB;

/**
 * Do site, sempre menores que os do motor. Folga sobre as fichas de `avaliacao/`: o maior cargo tem 10 matérias e
 * 80 assuntos, ocupa 56 KB, o maior nome de matéria, cargo ou órgão tem 131 letras, e o maior assunto, 1.184.
 */
export const LIMITES = {
  editais: 10,
  materias: 50,
  assuntos: 1_000,
  letras: 300,
  letrasDoAssunto: 1_500,
  /** Contados de hoje. */
  diasAteAProva: 730,
  /** Somando todos os editais da pessoa. São 10 tarefas por dia durante mais de 2 anos. */
  progresso: 10_000,
  /** Letras do nome guardado com a tarefa feita. Ele só aparece se o assunto sair do edital. */
  letrasNoProgresso: 200,
  tarefasPorPedido: 100,
  corpoDosDados: 256 * KB,
  /** Pedidos por janela. */
  gravar: { janelaS: 15 * MINUTO, conta: 300 },
  /** Ver o plano, montar e marcar: tudo que roda o motor. */
  calcular: { janelaS: 15 * MINUTO, conta: 200 },
  /** Ver a lista e o edital. A tela relê os dois quando a pessoa volta para a aba. */
  ler: { janelaS: 15 * MINUTO, conta: 600 },
  exportar: { janelaS: 60 * MINUTO, conta: 5 },
  /** Respostas que ainda não chegaram inteiras a quem pediu. O teto de bytes só recusa as maiores que `pequena`. */
  emAberto: { conta: 20, bytes: 150 * MB, pequena: 64 * KB, prazoS: 120 },
  /** Quem espera a vez de calcular, na mesma conta e no total. Só um cálculo roda por vez, e quem calculou menos passa na frente. */
  fila: { conta: 5, total: 20, metadeS: 10 },
  /** Planos prontos na memória. */
  prontos: 32 * MB,
} as const;
