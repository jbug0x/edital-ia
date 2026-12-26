import type { ReactNode } from "react";

import type { DataISO, DiaDaSemana } from "@/lib/tempo";

/*
 * O que as telas leem e gravam. Hoje só existe a implementação de exemplo (dados/exemplo). A do banco entra no
 * lugar dela, em dados/provedor.tsx, sem mexer nas telas. Texto que vem do edital é dado, nunca HTML.
 */

export type Limites = { megabytes: number; paginas: number };

/** Os códigos do leitor, menos "ocupado", que é espera, mais dois que são do site. */
export type CodigoDeErro =
  | "protegido_por_senha"
  | "grande_demais"
  | "paginas_demais"
  | "nao_e_pdf"
  | "corrompido"
  | "tempo_esgotado"
  | "pedido_invalido"
  | "nao_e_edital"
  | "conexao";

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

export type Materia = {
  id: string;
  nome: string;
  /** `null`: o edital não informa. */
  questoes: number | null;
  peso: number | null;
  assuntos: string[];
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
  orgao: string;
  banca: string;
  totalDePaginas: number;
  paginas: { banca: number; cargos: number; data: number };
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

/** `livre`: o dia ficou para trás, e as tarefas dele foram para os próximos. */
export type Dia = { data: DataISO; tarefas: Tarefa[]; livre: boolean };

export type Semana = { numero: number; de: DataISO; ate: DataISO; dias: Dia[]; revisaoGeral: boolean };

export type MateriaDoPlano = Pick<Materia, "id" | "nome" | "questoes" | "peso"> & {
  sigla: string;
  nivel: Nivel;
  minutos: number;
};

export type Falta = {
  /** Depois de um atraso, quando antes cabia. */
  porAtraso: boolean;
  minutos: number;
  minutosPorSemana: number;
  aMaisPorSemana: number;
  assuntosQueCabem: number;
  paraOFim: { materia: string; assuntos: string[]; minutos: number }[];
};

export type Plano = {
  prova: Prova;
  /** `null`: cabe tudo. */
  falta: Falta | null;
  semana: Semana;
  totalDeSemanas: number;
  totalDeAssuntos: number;
  /** Até a prova, com a revisão geral. */
  minutos: number;
  materias: MateriaDoPlano[];
  revisaoGeral: { de: DataISO; ate: DataISO; minutos: number };
  /** Último dia aberto sem assinatura. `null`: plano inteiro aberto. */
  gratisAte: DataISO | null;
  /** O dia que ficou aberto e fez o plano mudar. */
  refeitoPor: DataISO | null;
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

export type Resultado = { ok: boolean };

type Conteudo = {
  hoje: DataISO;
  limites: Limites;
  envio: Envio;
  leitura: Leitura;
  edital: Edital;
  respostas: Respostas;
  /** `null` até a pessoa montar o plano. */
  plano: Plano | null;
  progresso: Progresso;
  /** De onde saiu a data ("prova") ou a matéria (o id dela). `null`: não veio do edital. */
  paginaDe: (dado: string) => PaginaCitada | null;
};

type Acoes = {
  /** Começa um edital novo. Se falhar, o motivo aparece em `envio`. */
  enviar: (arquivo: File) => Promise<Resultado>;
  responder: (parte: Partial<Respostas>) => Promise<Resultado>;
  montarPlano: () => Promise<Resultado>;
  marcar: (tarefa: string) => Promise<Resultado>;
  desfazer: (tarefa: string) => Promise<Resultado>;
  fazerAgora: (tarefa: string) => Promise<Resultado>;
  tentarDeNovo: () => void;
};

/** Só no modo de exemplo. Fora dele não existe, e as telas não mostram nada disto. */
export type AtalhosDoExemplo = { avisoDoEnvio: string; enviarSemArquivo: () => void; pularLeitura: () => void };

export type Dados = Conteudo & Acoes & { exemplo?: AtalhosDoExemplo };
export type EstadoDosDados = { situacao: "carregando" } | { situacao: "erro"; tentarDeNovo: () => void } | { situacao: "pronto"; dados: Dados };
