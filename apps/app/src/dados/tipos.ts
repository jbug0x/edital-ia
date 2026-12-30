import type { ReactNode } from "react";

import type { FalhaDaLeitura } from "@edital/banco";

import type { Falha, Resposta } from "@/lib/conta";
import type { DataISO, DiaDaSemana } from "@/lib/tempo";
import type { Andamento } from "@/servidor/editais/leitura";

/*
 * O que as telas leem e gravam. Há duas implementações, escolhidas em dados/provedor.tsx: a da conta (dados/conta),
 * que usa as rotas da API, e a de exemplo (dados/exemplo). Texto do edital e da pessoa é dado, nunca HTML.
 */

export type { Andamento };
/** Do PDF. `escaneadas`: páginas que são só imagem. `porDia`: envios em 24 horas. */
export type Limites = { megabytes: number; paginas: number; escaneadas: number; porDia: number };

/** Por que a leitura parou, mais dois que só o exemplo mostra. */
export type CodigoDeErro = FalhaDaLeitura | "nao_e_edital" | "conexao";

/* O envio e a leitura do exemplo, com as etapas que só vão existir com a IA. Os da conta estão mais abaixo. */

export type Envio =
  | { situacao: "parado" }
  | { situacao: "enviando"; enviados: number; total: number }
  | { situacao: "erro"; codigo: CodigoDeErro };

export type Leitura =
  | { etapa: "fila" }
  | { etapa: "paginas"; lidas: number; total: number; escaneado: boolean }
  /** Leu tudo e espera a pessoa escolher o cargo. */
  | { etapa: "cargos_prontos" }
  | { etapa: "materias" }
  | { etapa: "pronta" };

export type Cargo = { nome: string; escolaridade: string; vagas: number };

/** O id guarda o progresso: corrigir o nome não o troca. */
export type Assunto = { id: string; nome: string };

export type Materia = {
  id: string;
  nome: string;
  /** `null`: o edital não informa. */
  questoes: number | null;
  peso: number | null;
  assuntos: Assunto[];
  /** Páginas do edital. `null` na matéria que a pessoa incluiu. */
  pagina: number | null;
  paginaDosAssuntos: number | null;
};

export type MateriaConferida = Materia & {
  /** A pessoa disse que o edital não traz o peso (D26). */
  pesoDispensado: boolean;
  situacao: "lida" | "corrigida" | "incluida";
};

export type Edital = {
  /** `null`: não informado. */
  orgao: string | null;
  banca: string | null;
  /** `null`: não houve PDF, e quem digitou tudo foi a pessoa. */
  totalDePaginas: number | null;
  paginas: { banca: number | null; cargos: number | null; data: number | null };
  cargos: Cargo[];
  /** Lida, ainda não confirmada (D21). `null`: não encontrada. */
  prova: DataISO | null;
  materias: Materia[];
  /** `null`: não encontrado. */
  minimoPorMateria: string | null;
};

export type Prova = { data: DataISO; estimativa: boolean };
export type Nivel = "nunca" | "ja_vi" | "domino";
export type MinutosPorDia = Record<DiaDaSemana, number>;

export type Respostas = {
  cargo: string | null;
  /** Só existe depois do sim da pessoa (D21). */
  prova: Prova | null;
  materias: MateriaConferida[];
  minutosPorDia: MinutosPorDia;
  /** Sem resposta conta como "nunca". */
  niveis: Partial<Record<string, Nivel>>;
  /** Não coube tudo, e a pessoa ficou com o mais importante. */
  soOMaisImportante: boolean;
};

export type Tarefa = {
  id: string;
  tipo: "estudo" | "revisao" | "revisao_geral";
  materia: string;
  assunto: string;
  minutos: number;
  /** O assunto começou em outro dia. */
  continuacao: boolean;
  /** Só na revisão. */
  estudadoEm: DataISO | null;
};

/** `livre`: o dia já passou com tarefa aberta, e ela foi para os próximos. */
export type Dia = { data: DataISO; tarefas: Tarefa[]; livre: boolean };

/** Sete dias a partir de quando o plano foi montado. A última termina na véspera da prova. */
export type Semana = { numero: number; de: DataISO; ate: DataISO; dias: Dia[]; minutos: number; revisaoGeral: boolean };

export type MateriaDoPlano = Pick<Materia, "id" | "nome" | "questoes" | "peso"> & {
  sigla: string;
  /** Classes da capa (lib/capas.ts). */
  capa: string;
  nivel: Nivel;
  /** Do começo do plano até a prova, sem a revisão geral. */
  minutos: number;
};

export type SugestaoDeHoras = {
  /** Cabem também as revisões de cada assunto. */
  comRevisoes: boolean;
  aMaisPorSemana: number;
  minutosPorDia: MinutosPorDia;
};

export type Falta = {
  /** Deixou de caber por causa de um atraso. */
  porAtraso: boolean;
  minutos: number;
  minutosPorSemana: number;
  /** Da menor para a maior. Vazia: nem com todas as horas possíveis cabe. */
  sugestoes: SugestaoDeHoras[];
  assuntosQueCabem: number;
  /** Da matéria mais importante para a menos. */
  paraOFim: { materia: string; assuntos: string[] }[];
  /** Falso quando o tempo não dá nem para começar alguma matéria. */
  todasAsMateriasNoPlano: boolean;
};

export type AvisoDoPlano = {
  sobre: "peso" | "questoes" | "assuntos" | "horas" | "revisoes" | "sobra" | "progresso";
  texto: string;
  /** Só há o que fazer quando a pessoa pode informar o dado. */
  resolver: "conferir" | "horas" | null;
};

type DeAssunto = { materia: string; assunto: string };
/** O que mudou hoje no plano. Os nomes vêm prontos: a matéria pode ter saído do edital. */
export type Mudanca = {
  /** Dias que passaram com tarefa aberta. Vazia: foi a pessoa que mudou uma resposta. */
  diasAbertos: { data: DataISO; tarefas: Tarefa[] }[];
  /** Toda tarefa aberta tem lugar no plano novo. Falso quando alguma saiu, como a revisão que a seguinte substitui. */
  voltouTudo: boolean;
  prova: { de: DataISO; para: DataISO } | null;
  /** Só quando a pessoa mudou uma resposta. */
  minutos: { de: number; para: number } | null;
  tempoPorMateria: { materia: string; de: number; para: number }[];
  /** Na ordem dos dias novos. */
  deDia: { tarefa: Tarefa; de: DataISO; para: DataISO }[];
  foramParaOFim: DeAssunto[];
  voltaram: DeAssunto[];
  novos: DeAssunto[];
  retirados: DeAssunto[];
};

export type Plano = {
  prova: Prova;
  /** `encerrado`: a prova é hoje ou já passou. */
  situacao: "cabe" | "nao_cabe" | "encerrado";
  /** Só em `nao_cabe`. */
  falta: Falta | null;
  /** Todas, com pelo menos uma. */
  semanas: Semana[];
  /** Posição, em `semanas`, da semana de hoje. Depois da prova, a última. */
  semanaDeHoje: number;
  totalDeAssuntos: number;
  /** Do começo do plano até a prova, com a revisão geral. */
  minutos: number;
  materias: MateriaDoPlano[];
  revisaoGeral: { de: DataISO; ate: DataISO; minutos: number } | null;
  avisos: AvisoDoPlano[];
  /** `null`: hoje o plano é o mesmo de antes. */
  mudanca: Mudanca | null;
};

export type Progresso = {
  /** Na ordem em que foram feitas. */
  feitas: string[];
  /** O que a pessoa pediu para fazer antes. */
  naFrente: string[];
};

export type PaginaCitada = {
  numero: number;
  /** As palavras do edital, copiadas. */
  trecho: string;
  /** A página como imagem. `null` depois de 7 dias (D1), quando só ficam o número e o trecho. */
  imagem: { recorte: ReactNode; inteira: ReactNode } | null;
};

/** Sem `falha`, o motivo comum: não deu para gravar. */
export type Resultado = { ok: boolean; falha?: Falha };

/** Um edital da conta, na lista. */
export type EditalNaLista = {
  id: string;
  inicio: DataISO | null;
  orgao: string | null;
  cargo: string | null;
  prova: DataISO | null;
  /** 0: ninguém passou os dados dele ainda. Só acontece com o que veio de um PDF. */
  versao: number;
  situacao: "recebido" | "processando" | "pronto" | "falhou";
  falha: FalhaDaLeitura | null;
  /** Data e hora, em UTC. */
  criadoEm: string;
};

/** Se o servidor recebe PDF, e até quanto. */
export type PdfDaConta = { ligado: boolean; limites: Limites };
export type EnvioDoPdf =
  | { situacao: "parado" }
  /** Em bytes. `inteiro`: já saiu tudo daqui, e falta o servidor responder. */
  | { situacao: "enviando"; enviados: number; total: number; inteiro: boolean }
  | { situacao: "falhou"; falha: Falha };

type Conteudo = {
  /** Na conta, é sempre o do servidor. */
  hoje: DataISO;
  edital: Edital;
  respostas: Respostas;
  /** `null` até a pessoa montar o plano. */
  plano: Plano | null;
  progresso: Progresso;
  /** De onde saiu a data ("prova") ou a matéria (o id dela). `null`: não veio do edital. */
  paginaDe: (dado: string) => PaginaCitada | null;
};

type Acoes = {
  /** `visto`: as respostas quando a pessoa começou a mexer. Sem ele, valem as da tela de agora. */
  responder: (parte: Partial<Respostas>, visto?: Respostas) => Promise<Resultado>;
  montarPlano: () => Promise<Resultado>;
  marcar: (tarefa: string) => Promise<Resultado>;
  desfazer: (tarefa: string) => Promise<Resultado>;
  fazerAgora: (tarefa: string) => Promise<Resultado>;
  /** Tarefas dos dias abertos que a pessoa fez e esqueceu de marcar. Valem no dia em que estavam. */
  marcarAntigas: (tarefas: string[]) => Promise<Resultado>;
  tentarDeNovo: () => void;
};

/** Só no modo de exemplo. Fora dele não existe, e as telas não mostram nada disto. */
export type AtalhosDoExemplo = { avisoDoEnvio: string; enviarSemArquivo: () => void; pularLeitura: () => void };

/** O envio e a leitura do PDF no exemplo. */
export type LeituraDoExemplo = {
  limites: Limites;
  envio: Envio;
  leitura: Leitura;
  /** Começa um edital novo. Se falhar, o motivo aparece em `envio`. */
  enviar: (arquivo: File) => Promise<Resultado>;
};

/** Os editais de quem está logado. */
export type EditaisDaConta = {
  lista: EditalNaLista[];
  /** O que está aberto. `null`: ainda não há nenhum. */
  aberto: string | null;
  abrir: (id: string) => Promise<Resultado>;
  apagar: (id: string) => Promise<Resultado>;
  /** Cria um edital e o abre. */
  criar: (cargo: string, orgao: string | null) => Promise<Resultado>;
  /** Passa os primeiros dados para um edital que veio de um PDF, e o abre. */
  preencher: (id: string, cargo: string, orgao: string | null) => Promise<Resultado>;
  /** Corrige o que está aberto. */
  renomear: (cargo: string, orgao: string | null) => Promise<Resultado>;
  pdf: PdfDaConta;
  envio: EnvioDoPdf;
  /** Devolve o id do edital novo, ou `null`: o motivo aparece em `envio`. */
  enviar: (arquivo: File) => Promise<string | null>;
  cancelarEnvio: () => void;
  /** Pergunta em que pé está a leitura até ela acabar. Devolve como parar. */
  acompanhar: (id: string, aoReceber: (resposta: Resposta<Andamento>) => void) => () => void;
};

export type Dados = Conteudo & Acoes & { exemplo?: AtalhosDoExemplo; pdf?: LeituraDoExemplo; conta?: EditaisDaConta };
export type EstadoDosDados = { situacao: "carregando" } | { situacao: "erro"; falha?: Falha; tentarDeNovo: () => void } | { situacao: "pronto"; dados: Dados };
