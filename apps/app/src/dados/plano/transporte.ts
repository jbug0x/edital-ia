import { diasEntre, somarDias, type DataISO } from "../../lib/tempo";
import type { Dia, Falta, Mudanca, Plano, Semana, Tarefa } from "../tipos";

/*
 * A resposta de /api/plano. Um assunto aparece em muitas tarefas: cada texto vai uma vez, em `textos`, e o resto aponta
 * para a posição dele. `juntarTextos` devolve exatamente o que entrou, e as telas não percebem.
 */

/** `plano` é o que as telas leem. Nulo até a pessoa montar, ou se faltar a data ou as matérias. */
export type RespostaDoPlano = { versao: number; hoje: DataISO; inicio: DataISO | null; plano: Plano | null; feitas: string[] };

/** Posição em `textos`. */
type Texto = number;
/** Dias depois de `inicio` do plano. */
type NDia = number;
/** O id da tarefa em partes: tipo, assunto e número. Sem número, o texto é o id inteiro. */
type IdCurto = [tipo: number, assunto: Texto, numero: number | string | null];
/** Assunto é a posição em `assuntos`. */
type TarefaCurta = [assunto: number, tipo: number, numero: IdCurto[2], minutos: number, continuacao?: 0 | 1, estudadoEm?: NDia];
type DiaCurto = Omit<Dia, "tarefas"> & { tarefas: TarefaCurta[] };
type ParCurto = [materia: Texto, assunto: Texto];
type Listas = "foramParaOFim" | "voltaram" | "novos" | "retirados";
type MudancaCurta = Omit<Mudanca, "diasAbertos" | "deDia" | "tempoPorMateria" | Listas> & {
  diasAbertos: { data: DataISO; tarefas: TarefaCurta[] }[];
  deDia: [tarefa: TarefaCurta, de: NDia, para: NDia][];
  tempoPorMateria: [materia: Texto, de: number, para: number][];
} & Record<Listas, ParCurto[]>;
type PlanoCurto = Omit<Plano, "semanas" | "falta" | "mudanca"> & {
  semanas: (Omit<Semana, "dias"> & { dias: DiaCurto[] })[];
  falta: (Omit<Falta, "paraOFim"> & { paraOFim: { materia: string; assuntos: Texto[] }[] }) | null;
  mudanca: MudancaCurta | null;
};
export type RespostaCurta = Omit<RespostaDoPlano, "plano" | "feitas"> & {
  textos: string[];
  assuntos: [materia: Texto, noId: Texto, nome: Texto][];
  plano: PlanoCurto | null;
  feitas: IdCurto[];
};

const TIPOS = ["estudo", "revisao", "revisao_geral"] as const;
/** Como o motor começa o id de cada tipo. */
const NO_ID = ["estudo", "revisao", "geral"] as const;
const LISTAS: readonly Listas[] = ["foramParaOFim", "voltaram", "novos", "retirados"];

/** Dá um número a cada valor diferente. */
function numerar<T>(chaveDe: (valor: T) => unknown) {
  const lista: T[] = [];
  const posicoes = new Map<unknown, number>();
  return {
    lista,
    posicao(valor: T): number {
      const chave = chaveDe(valor);
      let n = posicoes.get(chave);
      if (n === undefined) {
        n = lista.push(valor) - 1;
        posicoes.set(chave, n);
      }
      return n;
    },
  };
}

function encurtarId(id: string, texto: (t: string) => Texto): IdCurto {
  const [comeco, fim] = [id.indexOf(":"), id.lastIndexOf(":")];
  const tipo = NO_ID.indexOf(id.slice(0, comeco) as (typeof NO_ID)[number]);
  if (tipo < 0 || fim <= comeco) return [0, texto(id), null];
  const numero = id.slice(fim + 1);
  return [tipo, texto(id.slice(comeco + 1, fim)), /^[1-9]\d{0,8}$/.test(numero) ? Number(numero) : numero];
}

export function separarTextos({ plano, feitas, ...resto }: RespostaDoPlano): RespostaCurta {
  const textos = numerar<string>((t) => t);
  const texto = textos.posicao;
  const assuntos = numerar<RespostaCurta["assuntos"][number]>((a) => a.join());
  const inicio = plano?.semanas[0]?.de ?? "";
  const dias = new Map<DataISO, NDia>();
  const dia = (data: DataISO) => {
    let n = dias.get(data);
    if (n === undefined) dias.set(data, (n = diasEntre(inicio, data)));
    return n;
  };
  const tarefa = (t: Tarefa): TarefaCurta => {
    const [tipo, noId, numero] = encurtarId(t.id, texto);
    // O id que não segue o formato vai inteiro, e o tipo é sempre o da tarefa.
    const inteiro = numero === null || TIPOS[tipo] !== t.tipo;
    const curta: TarefaCurta = [
      assuntos.posicao([texto(t.materia), inteiro ? texto(t.id) : noId, texto(t.assunto)]), TIPOS.indexOf(t.tipo), inteiro ? null : numero, t.minutos,
    ];
    if (t.continuacao || t.estudadoEm !== null) curta.push(t.continuacao ? 1 : 0);
    if (t.estudadoEm !== null) curta.push(dia(t.estudadoEm));
    return curta;
  };
  const mudar = ({ diasAbertos, deDia, tempoPorMateria, ...m }: Mudanca): MudancaCurta => ({
    ...m,
    diasAbertos: diasAbertos.map((d) => ({ ...d, tarefas: d.tarefas.map(tarefa) })),
    deDia: deDia.map((x) => [tarefa(x.tarefa), dia(x.de), dia(x.para)]),
    tempoPorMateria: tempoPorMateria.map((x) => [texto(x.materia), x.de, x.para]),
    ...(Object.fromEntries(LISTAS.map((l) => [l, m[l].map((x) => [texto(x.materia), texto(x.assunto)])])) as Record<Listas, ParCurto[]>),
  });
  const curto: PlanoCurto | null = plano && {
    ...plano,
    semanas: plano.semanas.map((s) => ({ ...s, dias: s.dias.map((d) => ({ ...d, tarefas: d.tarefas.map(tarefa) })) })),
    falta: plano.falta && { ...plano.falta, paraOFim: plano.falta.paraOFim.map((f) => ({ ...f, assuntos: f.assuntos.map(texto) })) },
    mudanca: plano.mudanca && mudar(plano.mudanca),
  };
  return { ...resto, plano: curto, feitas: feitas.map((id) => encurtarId(id, texto)), textos: textos.lista, assuntos: assuntos.lista };
}

export function juntarTextos({ plano, feitas, textos, assuntos, ...resto }: RespostaCurta): RespostaDoPlano {
  const texto = (n: Texto) => textos[n] ?? "";
  const inicio = plano?.semanas[0]?.de ?? "";
  const idDe = ([tipo, noId, numero]: IdCurto) => (numero === null ? texto(noId) : `${NO_ID[tipo]}:${texto(noId)}:${numero}`);
  const tarefa = ([a, tipo, numero, minutos, continuacao = 0, estudadoEm]: TarefaCurta): Tarefa => {
    const [materia, noId, nome] = assuntos[a] ?? [-1, -1, -1];
    return {
      id: idDe([tipo, noId, numero]),
      tipo: TIPOS[tipo] ?? "estudo",
      materia: texto(materia),
      assunto: texto(nome),
      minutos,
      continuacao: continuacao === 1,
      estudadoEm: estudadoEm === undefined ? null : somarDias(inicio, estudadoEm),
    };
  };
  const mudar = ({ diasAbertos, deDia, tempoPorMateria, ...m }: MudancaCurta): Mudanca => ({
    ...m,
    diasAbertos: diasAbertos.map((d) => ({ ...d, tarefas: d.tarefas.map(tarefa) })),
    deDia: deDia.map(([t, de, para]) => ({ tarefa: tarefa(t), de: somarDias(inicio, de), para: somarDias(inicio, para) })),
    tempoPorMateria: tempoPorMateria.map(([materia, de, para]) => ({ materia: texto(materia), de, para })),
    ...(Object.fromEntries(LISTAS.map((l) => [l, m[l].map(([materia, assunto]) => ({ materia: texto(materia), assunto: texto(assunto) }))])) as Pick<Mudanca, Listas>),
  });
  return {
    ...resto,
    feitas: feitas.map(idDe),
    plano: plano && {
      ...plano,
      semanas: plano.semanas.map((s) => ({ ...s, dias: s.dias.map((d) => ({ ...d, tarefas: d.tarefas.map(tarefa) })) })),
      falta: plano.falta && { ...plano.falta, paraOFim: plano.falta.paraOFim.map((f) => ({ ...f, assuntos: f.assuntos.map(texto) })) },
      mudanca: plano.mudanca && mudar(plano.mudanca),
    },
  };
}
