/*
 * Os estados que o caminho comum demora a alcançar. Cada um começa pronto, na memória, e não mexe no que a pessoa
 * guardou. O plano deles sai do motor, com os dias vividos um a um: forçado, só o que o motor não produz.
 */
import { somarDias, type DataISO } from "../../lib/tempo";
import { avancar, comecar, gerar, marcar, montar, responder, type Acompanhamento } from "../plano/acompanhar";
import { montarPlano } from "../plano/tela";
import type { CodigoDeErro, Edital, Envio, Leitura, Tarefa } from "../tipos";
import { aConferir, CARGO_DO_EXEMPLO, comProvaEm, EDITAL, EDITAL_COM_14_MATERIAS, EDITAL_COM_18_MATERIAS, EDITAL_COM_ASSUNTO_LONGO, EDITAL_SEM_DATA, PROVA } from "./edital";

/** Terça. O exemplo começa sempre aqui, e só a pessoa passa o dia. O relógio de verdade não entra. */
export const COMECO: DataISO = "2027-01-12";
const QUINTA = somarDias(COMECO, 2);
const SEXTA = somarDias(COMECO, 3);
const SABADO = somarDias(COMECO, 4);

/** O que muda enquanto a pessoa usa. */
export type Guardado = Acompanhamento & { etapa: Leitura["etapa"]; envio: Envio };
/** O que o estado escolhido fixa. */
export type Cena = {
  edital: Edital;
  comImagens: boolean;
  escaneado: boolean;
  situacao: "pronto" | "carregando" | "erro";
  /** A primeira gravação falha. */
  falhaUmaVez: boolean;
  inicio: Guardado;
};

export const vazio = (edital: Edital, hoje = COMECO): Guardado => ({
  ...comecar(hoje, {
    cargo: null,
    prova: null,
    materias: aConferir(edital),
    minutosPorDia: { dom: 0, seg: 0, ter: 0, qua: 0, qui: 0, sex: 0, sab: 0 },
    niveis: {},
    soOMaisImportante: false,
  }),
  etapa: "paginas",
  envio: { situacao: "parado" },
});

/** Tudo respondido e o plano montado. */
export function preenchido(edital: Edital, minutosPorDia = { seg: 90, ter: 120, qua: 90, qui: 120, sex: 0, sab: 240, dom: 120 }): Guardado {
  const base = vazio(edital);
  return montar({
    ...base,
    respostas: {
      ...base.respostas,
      cargo: CARGO_DO_EXEMPLO,
      prova: { data: edital.prova ?? PROVA, estimativa: !edital.prova },
      materias: base.respostas.materias.map((m) => ({ ...m, pesoDispensado: m.peso === null })),
      minutosPorDia,
      niveis: { por: "ja_vi", mat: "domino", inf: "ja_vi", dir: "nunca", adm: "nunca", leg: "ja_vi" },
    },
    etapa: "pronta",
  });
}

/** Passa os dias até `ate`, fazendo tudo, menos nos dias de `parado`. */
function viver(a: Guardado, ate: DataISO, parado: DataISO[] = []): Guardado {
  while (a.hoje < ate) {
    if (!parado.includes(a.hoje)) a = marcar(a, (gerar(a)?.dias[0]?.tarefas ?? []).map((t) => t.id));
    a = avancar(a, 1);
  }
  return a;
}
/** O primeiro dia do plano que combina com o que o estado mostra. */
const diaEmQue = (a: Guardado, serve: (tarefas: Tarefa[]) => boolean) =>
  montarPlano(a)?.semanas.flatMap((s) => s.dias).find((d) => serve(d.tarefas))?.data ?? PROVA;
const POUCAS_HORAS = { seg: 60, ter: 60, qua: 60, qui: 60, sex: 0, sab: 0, dom: 0 };
/** As menos horas com que tudo ainda cabe: aí, duas semanas abertas já tiram algum assunto do plano. */
function noLimite(): Guardado {
  const a = preenchido(EDITAL, POUCAS_HORAS);
  const menor = montarPlano(a)?.falta?.sugestoes[0];
  return menor ? { ...responder(a, { minutosPorDia: menor.minutosPorDia }), antes: null } : a;
}

const comum = (): Cena => ({ edital: EDITAL, comImagens: true, escaneado: false, situacao: "pronto", falhaUmaVez: false, inicio: vazio(EDITAL) });
export const CENA_COMUM = comum();

const comPlano = (inicio = preenchido(EDITAL), parte: Partial<Cena> = {}): Cena => ({ ...comum(), inicio, ...parte });
const semPlano = (parte: Partial<Guardado>, resto: Partial<Cena> = {}): Cena => ({ ...comum(), ...resto, inicio: { ...vazio(resto.edital ?? EDITAL), ...parte } });
const comCargo = (edital: Edital) => ({ ...vazio(edital).respostas, cargo: CARGO_DO_EXEMPLO });
const erroDeEnvio = (codigo: CodigoDeErro) => () => semPlano({ envio: { situacao: "erro", codigo } });

/** Funções, porque algumas cenas vivem muitos dias: só se calcula a que for aberta. */
export const ESTADOS = {
  enviando: { telas: ["/enviar"], rotulo: "Enviando", cena: () => semPlano({ envio: { situacao: "enviando", enviados: 12, total: 38 } }) },
  "com-senha": { telas: ["/enviar"], rotulo: "PDF com senha", cena: erroDeEnvio("protegido_por_senha") },
  grande: { telas: ["/enviar"], rotulo: "Arquivo grande", cena: erroDeEnvio("grande_demais") },
  "paginas-demais": { telas: ["/enviar"], rotulo: "Páginas demais", cena: erroDeEnvio("paginas_demais") },
  "nao-e-pdf": { telas: ["/enviar"], rotulo: "Não é PDF", cena: erroDeEnvio("nao_e_pdf") },
  corrompido: { telas: ["/enviar"], rotulo: "Arquivo com defeito", cena: erroDeEnvio("corrompido") },
  demorou: { telas: ["/enviar"], rotulo: "Leitura demorou", cena: erroDeEnvio("tempo_esgotado") },
  "falha-nossa": { telas: ["/enviar"], rotulo: "Falha nossa", cena: erroDeEnvio("pedido_invalido") },
  "nao-e-edital": { telas: ["/enviar"], rotulo: "Não é edital", cena: erroDeEnvio("nao_e_edital") },
  "sem-conexao": { telas: ["/enviar"], rotulo: "Conexão caiu", cena: erroDeEnvio("conexao") },

  lendo: { telas: ["/lendo"], rotulo: "Lendo as páginas", cena: () => semPlano({ etapa: "paginas" }) },
  escaneado: { telas: ["/lendo"], rotulo: "Edital escaneado", cena: () => semPlano({ etapa: "paginas" }, { escaneado: true }) },
  fila: { telas: ["/lendo"], rotulo: "Na fila", cena: () => semPlano({ etapa: "fila" }) },
  lido: { telas: ["/lendo"], rotulo: "Já lido", cena: () => semPlano({ etapa: "cargos_prontos" }) },
  "lendo-cargo": { telas: ["/lendo"], rotulo: "Lendo as matérias", cena: () => semPlano({ etapa: "materias", respostas: comCargo(EDITAL) }) },

  "a-responder": { telas: ["/conferir"], rotulo: "Falta data e um peso", cena: () => semPlano({ etapa: "pronta", respostas: comCargo(EDITAL) }) },
  "sem-data": { telas: ["/conferir"], rotulo: "Edital sem data", cena: () => semPlano({ etapa: "pronta", respostas: comCargo(EDITAL_SEM_DATA) }, { edital: EDITAL_SEM_DATA }) },
  "sem-pesos": { telas: ["/conferir"], rotulo: "Sem pesos, 14 matérias", cena: () => semPlano({ etapa: "pronta", respostas: comCargo(EDITAL_COM_14_MATERIAS) }, { edital: EDITAL_COM_14_MATERIAS }) },
  "sem-imagens": { telas: ["/conferir"], rotulo: "Depois de 7 dias", cena: () => semPlano({ etapa: "pronta", respostas: comCargo(EDITAL) }, { comImagens: false }) },

  "nao-cabe": { telas: ["/nao-cabe", "/plano"], rotulo: "Não cabe", cena: () => comPlano(preenchido(EDITAL, POUCAS_HORAS)) },
  "deixou-de-caber": { telas: ["/nao-cabe", "/hoje", "/o-que-mudou"], rotulo: "Deixou de caber", cena: () => comPlano(avancar(viver(noLimite(), QUINTA), 14)) },

  comum: { telas: ["/hoje", "/plano", "/edital", "/plano-pronto"], rotulo: "Plano pronto", cena: () => comPlano() },
  revisao: { telas: ["/hoje"], rotulo: "Dia com revisão", cena: () => {
    const a = preenchido(EDITAL);
    return comPlano(viver(a, diaEmQue(a, ([t]) => t?.tipo === "revisao")));
  } },
  "depois-do-atraso": { telas: ["/hoje", "/plano", "/o-que-mudou"], rotulo: "Depois do atraso", cena: () => comPlano(viver(preenchido(EDITAL), SABADO, [QUINTA])) },
  "semana-parada": { telas: ["/hoje", "/plano", "/o-que-mudou"], rotulo: "Uma semana sem abrir", cena: () => comPlano(avancar(preenchido(EDITAL), 7)) },
  "mudou-horas": {
    telas: ["/hoje", "/plano", "/o-que-mudou"],
    rotulo: "Depois de mudar as horas",
    cena: () => {
      const a = preenchido(EDITAL);
      return comPlano(responder(a, { minutosPorDia: { ...a.respostas.minutosPorDia, sab: 60, dom: 0 } }));
    },
  },
  "data-estimada": { telas: ["/hoje", "/plano", "/edital"], rotulo: "Data estimada", cena: () => comPlano(preenchido(EDITAL_SEM_DATA), { edital: EDITAL_SEM_DATA }) },
  "assunto-longo": { telas: ["/hoje"], rotulo: "Assunto longo", cena: () => comPlano(preenchido(EDITAL_COM_ASSUNTO_LONGO), { edital: EDITAL_COM_ASSUNTO_LONGO }) },
  "falha-ao-salvar": { telas: ["/hoje"], rotulo: "Falha ao salvar", cena: () => comPlano(undefined, { falhaUmaVez: true }) },
  folga: { telas: ["/hoje"], rotulo: "Folga", cena: () => comPlano(viver(preenchido(EDITAL), SEXTA)) },
  "dia-da-prova": { telas: ["/hoje", "/plano"], rotulo: "Dia da prova", cena: () => comPlano(viver(preenchido(EDITAL), PROVA)) },
  "depois-da-prova": { telas: ["/hoje", "/plano"], rotulo: "Depois da prova", cena: () => comPlano(viver(preenchido(EDITAL), somarDias(PROVA, 1))) },
  "sem-plano": { telas: ["/hoje", "/plano"], rotulo: "Sem plano", cena: comum },
  "revisao-geral": {
    telas: ["/hoje", "/plano"],
    rotulo: "Revisão geral",
    cena: () => {
      const a = preenchido(EDITAL);
      return comPlano(viver(a, diaEmQue(a, (t) => t.length > 0 && t.every((x) => x.tipo === "revisao_geral"))));
    },
  },
  "14-materias": { telas: ["/hoje", "/plano"], rotulo: "14 matérias", cena: () => comPlano(preenchido(EDITAL_COM_14_MATERIAS), { edital: EDITAL_COM_14_MATERIAS }) },
  "dia-cheio": {
    telas: ["/hoje", "/plano"],
    rotulo: "18 matérias, 12 horas por dia",
    cena: () => {
      const a = preenchido(EDITAL_COM_18_MATERIAS, { seg: 720, ter: 720, qua: 720, qui: 720, sex: 720, sab: 720, dom: 720 });
      return comPlano(viver(a, SABADO), { edital: EDITAL_COM_18_MATERIAS });
    },
  },
  "40-semanas": { telas: ["/plano"], rotulo: "40 semanas", cena: () => comPlano(preenchido(comProvaEm(somarDias(COMECO, 279))), { edital: comProvaEm(somarDias(COMECO, 279)) }) },
  "uma-semana": {
    telas: ["/hoje", "/plano"],
    rotulo: "Prova em 5 dias, 30 minutos por dia",
    cena: () => {
      const edital = comProvaEm(somarDias(COMECO, 5));
      return comPlano(preenchido(edital, { seg: 30, ter: 30, qua: 30, qui: 30, sex: 30, sab: 30, dom: 30 }), { edital });
    },
  },
  carregando: { telas: ["/hoje", "/plano"], rotulo: "Carregando", cena: () => comPlano(undefined, { situacao: "carregando" }) },
  "nao-abriu": { telas: ["/hoje", "/plano"], rotulo: "Não abriu", cena: () => comPlano(undefined, { situacao: "erro" }) },
} satisfies Record<string, { telas: string[]; rotulo: string; cena: () => Cena }>;

export type NomeDoEstado = keyof typeof ESTADOS;
export const ehEstado = (nome: string | null): nome is NomeDoEstado => nome !== null && Object.hasOwn(ESTADOS, nome);
