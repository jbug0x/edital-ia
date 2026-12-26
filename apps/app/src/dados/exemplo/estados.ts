/* Os estados desenhados que o caminho comum não alcança. Cada um começa pronto, na memória, e não mexe no que a pessoa guardou. */
import { SEM_PROGRESSO } from "../../lib/progresso";
import type { DataISO } from "../../lib/tempo";

import type { CodigoDeErro, Edital, Envio, Leitura, Progresso, Respostas } from "../tipos";
import { aConferir, CARGO_DO_EXEMPLO, EDITAL, EDITAL_COM_14_MATERIAS, EDITAL_SEM_DATA, PROVA } from "./edital";
import { DIA, SEMANA_COMUM, type Variante } from "./plano";

/** O que muda enquanto a pessoa usa. */
export type Guardado = { respostas: Respostas; planoMontado: boolean; progresso: Progresso; etapa: Leitura["etapa"]; envio: Envio };
/** O que o estado escolhido fixa. */
export type Cena = {
  hoje: DataISO;
  edital: Edital;
  variante: Variante;
  comImagens: boolean;
  escaneado: boolean;
  situacao: "pronto" | "carregando" | "erro";
  /** A primeira gravação falha. */
  falhaUmaVez: boolean;
  inicio: Guardado;
};

export const vazio = (edital: Edital): Guardado => ({
  respostas: {
    cargo: null,
    prova: null,
    materias: aConferir(edital),
    minutosPorDia: { dom: 0, seg: 0, ter: 0, qua: 0, qui: 0, sex: 0, sab: 0 },
    niveis: {},
    soOMaisImportante: false,
  },
  planoMontado: false,
  progresso: SEM_PROGRESSO,
  etapa: "paginas",
  envio: { situacao: "parado" },
});

/** Tudo respondido e o plano montado. */
export function preenchido(edital: Edital): Guardado {
  const base = vazio(edital);
  return {
    ...base,
    respostas: {
      ...base.respostas,
      cargo: CARGO_DO_EXEMPLO,
      prova: { data: edital.prova ?? PROVA, estimativa: !edital.prova },
      materias: base.respostas.materias.map((m) => ({ ...m, pesoDispensado: m.peso === null })),
      minutosPorDia: { seg: 90, ter: 120, qua: 90, qui: 120, sex: 0, sab: 240, dom: 120 },
      niveis: { por: "ja_vi", mat: "domino", inf: "ja_vi", dir: "nunca", adm: "nunca", leg: "ja_vi" },
    },
    planoMontado: true,
    etapa: "pronta",
  };
}

const comum: Cena = {
  hoje: DIA.terca, edital: EDITAL, variante: "comum", comImagens: true, escaneado: false,
  situacao: "pronto", falhaUmaVez: false, inicio: vazio(EDITAL),
};
export const CENA_COMUM = comum;

const comPlano = (parte: Partial<Cena> = {}, edital = EDITAL): Cena => ({ ...comum, edital, inicio: preenchido(edital), ...parte });
const semPlano = (parte: Partial<Guardado>, resto: Partial<Cena> = {}): Cena => {
  const edital = resto.edital ?? EDITAL;
  return { ...comum, ...resto, inicio: { ...vazio(edital), ...parte } };
};
const comCargo = (edital: Edital) => ({ ...vazio(edital).respostas, cargo: CARGO_DO_EXEMPLO });
const erroDeEnvio = (codigo: CodigoDeErro) => semPlano({ envio: { situacao: "erro", codigo } });
const feitasAteQuarta: Guardado = {
  ...preenchido(EDITAL),
  progresso: { feitas: SEMANA_COMUM.dias.slice(0, 2).flatMap((d) => d.tarefas.map((t) => t.id)), naFrente: [] },
};

export const ESTADOS = {
  enviando: { telas: ["/enviar"], rotulo: "Enviando", cena: semPlano({ envio: { situacao: "enviando", enviados: 12, total: 38 } }) },
  "com-senha": { telas: ["/enviar"], rotulo: "PDF com senha", cena: erroDeEnvio("protegido_por_senha") },
  grande: { telas: ["/enviar"], rotulo: "Arquivo grande", cena: erroDeEnvio("grande_demais") },
  "paginas-demais": { telas: ["/enviar"], rotulo: "Páginas demais", cena: erroDeEnvio("paginas_demais") },
  "nao-e-pdf": { telas: ["/enviar"], rotulo: "Não é PDF", cena: erroDeEnvio("nao_e_pdf") },
  corrompido: { telas: ["/enviar"], rotulo: "Arquivo com defeito", cena: erroDeEnvio("corrompido") },
  demorou: { telas: ["/enviar"], rotulo: "Leitura demorou", cena: erroDeEnvio("tempo_esgotado") },
  "falha-nossa": { telas: ["/enviar"], rotulo: "Falha nossa", cena: erroDeEnvio("pedido_invalido") },
  "nao-e-edital": { telas: ["/enviar"], rotulo: "Não é edital", cena: erroDeEnvio("nao_e_edital") },
  "sem-conexao": { telas: ["/enviar"], rotulo: "Conexão caiu", cena: erroDeEnvio("conexao") },

  lendo: { telas: ["/lendo"], rotulo: "Lendo as páginas", cena: semPlano({ etapa: "paginas" }) },
  escaneado: { telas: ["/lendo"], rotulo: "Edital escaneado", cena: semPlano({ etapa: "paginas" }, { escaneado: true }) },
  fila: { telas: ["/lendo"], rotulo: "Na fila", cena: semPlano({ etapa: "fila" }) },
  lido: { telas: ["/lendo"], rotulo: "Já lido", cena: semPlano({ etapa: "cargos_prontos" }) },
  "lendo-cargo": { telas: ["/lendo"], rotulo: "Lendo as matérias", cena: semPlano({ etapa: "materias", respostas: comCargo(EDITAL) }) },

  "a-responder": { telas: ["/conferir"], rotulo: "Falta data e um peso", cena: semPlano({ etapa: "pronta", respostas: comCargo(EDITAL) }) },
  "sem-data": { telas: ["/conferir"], rotulo: "Edital sem data", cena: semPlano({ etapa: "pronta", respostas: comCargo(EDITAL_SEM_DATA) }, { edital: EDITAL_SEM_DATA }) },
  "sem-pesos": { telas: ["/conferir"], rotulo: "Sem pesos, 14 matérias", cena: semPlano({ etapa: "pronta", respostas: comCargo(EDITAL_COM_14_MATERIAS) }, { edital: EDITAL_COM_14_MATERIAS }) },
  "sem-imagens": { telas: ["/conferir"], rotulo: "Depois de 7 dias", cena: semPlano({ etapa: "pronta", respostas: comCargo(EDITAL) }, { comImagens: false }) },

  "nao-cabe": { telas: ["/nao-cabe"], rotulo: "Não cabe", cena: comPlano({ variante: "nao_cabe" }) },
  "deixou-de-caber": { telas: ["/nao-cabe"], rotulo: "Deixou de caber", cena: comPlano({ variante: "deixou_de_caber", hoje: DIA.sabado, inicio: feitasAteQuarta }) },

  comum: { telas: ["/hoje", "/plano", "/edital", "/plano-pronto"], rotulo: "Plano pronto", cena: comPlano() },
  revisao: { telas: ["/hoje"], rotulo: "Dia com revisão", cena: comPlano({ hoje: DIA.quinta, inicio: feitasAteQuarta }) },
  "depois-do-atraso": { telas: ["/hoje", "/plano"], rotulo: "Depois do atraso", cena: comPlano({ hoje: DIA.sabado, variante: "refeita", inicio: feitasAteQuarta }) },
  "data-estimada": { telas: ["/hoje", "/plano", "/edital"], rotulo: "Data estimada", cena: comPlano({}, EDITAL_SEM_DATA) },
  "assunto-longo": { telas: ["/hoje"], rotulo: "Assunto longo", cena: comPlano({ variante: "assunto_longo" }) },
  "falha-ao-salvar": { telas: ["/hoje"], rotulo: "Falha ao salvar", cena: comPlano({ falhaUmaVez: true }) },
  folga: { telas: ["/hoje"], rotulo: "Folga", cena: comPlano({ hoje: DIA.sexta, inicio: feitasAteQuarta }) },
  "dia-da-prova": { telas: ["/hoje"], rotulo: "Dia da prova", cena: comPlano({ hoje: PROVA }) },
  "sem-plano": { telas: ["/hoje", "/plano"], rotulo: "Sem plano", cena: comum },
  "revisao-geral": { telas: ["/plano"], rotulo: "Revisão geral", cena: comPlano({ hoje: DIA.revisaoGeral, variante: "revisao_geral" }) },
  "14-materias": { telas: ["/plano"], rotulo: "14 matérias", cena: comPlano({ variante: "muitas_materias" }, EDITAL_COM_14_MATERIAS) },
  carregando: { telas: ["/hoje", "/plano"], rotulo: "Carregando", cena: comPlano({ situacao: "carregando" }) },
  "nao-abriu": { telas: ["/hoje", "/plano"], rotulo: "Não abriu", cena: comPlano({ situacao: "erro" }) },
} satisfies Record<string, { telas: string[]; rotulo: string; cena: Cena }>;

export type NomeDoEstado = keyof typeof ESTADOS;
export const ehEstado = (nome: string | null): nome is NomeDoEstado => nome !== null && Object.hasOwn(ESTADOS, nome);
