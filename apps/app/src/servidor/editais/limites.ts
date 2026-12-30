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
  /** Perguntar em que pé está a leitura. A cada 3 s, são 300 em 15 min: sobra para duas abas. */
  acompanhar: { janelaS: 15 * MINUTO, conta: 900 },
  /** Tentativas de envio, inclusive as recusadas e as que param no meio. */
  enviar: { janelaS: 60 * MINUTO, conta: 20 },
  /**
   * `juntas` é no site inteiro, e cada conta tem uma por vez. Cada uma guarda na memória o texto de um edital (até 2 MB), e nunca o total.
   * `paradoS`: tempo sem ninguém ler o próximo pedaço de 64 KB. `prazoS`: até o fim do arquivo, que tem até 20 MB de texto.
   */
  exportar: { janelaS: 60 * MINUTO, conta: 5, juntas: 20, paradoS: 60, prazoS: 600 },
  /** Respostas que ainda não chegaram inteiras a quem pediu. O teto de bytes só recusa as maiores que `pequena`. */
  emAberto: { conta: 20, bytes: 150 * MB, pequena: 64 * KB, prazoS: 120 },
  /** Quem espera a vez de calcular, na mesma conta e no total. Só um cálculo roda por vez, e quem calculou menos passa na frente. */
  fila: { conta: 5, total: 20, metadeS: 10 },
  /**
   * PDF. `megabytes`, `paginas` e `escaneadas` são os valores de fábrica do leitor: LIMITE_MB, LIMITE_PAGINAS e LIMITE_PAGINAS_OCR. `porDia` conta só os recebidos inteiros, em 24 horas. `prazoS`, para o arquivo todo chegar,
   * fica abaixo dos 300 s em que o Node corta qualquer pedido: 50 MB chegam a tempo com 1,75 Mbps. `paradoS`: sem nenhum byte. `juntos` e
   * `espaco` são do site inteiro, e `espaco` cabe no volume do Compose.
   */
  pdf: { megabytes: 50, paginas: 300, escaneadas: 40, porDia: 5, prazoS: 240, paradoS: 20, juntos: 6, espaco: 300 * MB },
  /**
   * Quem dá lugar quando os envios lotam: o mais lento abaixo de `ritmo` bytes por segundo (0,5 Mbps), depois de `carenciaS`. O ritmo é o dos
   * últimos `medidaS`, para uma pausa curta de quem tem 1 Mbps não derrubar o envio. Quem chega mostra antes o começo de um PDF: `provando`
   * pessoas por vez, em até `provaS`. `perdidoS`: o tempo que uma conta pode ocupar por hora com envios que não terminam. São dois do prazo
   * inteiro, e ainda sobra para tentar de novo.
   */
  lentos: { ritmo: 64 * KB, carenciaS: 10, medidaS: 40, provando: 12, provaS: 10, janelaS: 60 * MINUTO, perdidoS: 500 },
  /** Planos prontos na memória. */
  prontos: 32 * MB,
} as const;
