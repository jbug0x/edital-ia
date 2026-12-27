import type { DadosDoEdital } from "@/servidor/editais/formato";

import type { Edital, MateriaConferida, Respostas } from "../tipos";

/*
 * Entre o que o servidor guarda e o que as telas leem. Do servidor vêm só os tipos. O que a pessoa digita fica como
 * "corrigido", com a página do dado original. Sem original, a página é nula.
 */

type MateriaGuardada = DadosDoEdital["materias"][number];
type Campo = { valor: string | number | null; pagina: number | null };

const digitado = <T>(valor: T, pagina: number | null = null) => ({ estado: "corrigido" as const, valor, pagina });
const AUSENTE = { estado: "nao_encontrado", valor: null, pagina: null } as const;

/** Só muda o que a pessoa mudou de fato: assim o dado lido continua com a página dele. */
const trocar = <C extends Campo>(antigo: C, valor: C["valor"]) => (antigo.valor === valor ? antigo : digitado(valor, antigo.pagina));
const trocarNome = (antigo: MateriaGuardada["nome"] | undefined, valor: string) => (antigo?.valor === valor ? antigo : digitado(valor, antigo?.pagina));

export const novosDados = (cargo: string, orgao: string | null): DadosDoEdital => ({
  orgao: digitado(orgao),
  banca: AUSENTE,
  minimoPorMateria: AUSENTE,
  totalDePaginas: null,
  cargo: { nome: digitado(cargo), escolaridade: AUSENTE, vagas: AUSENTE },
  prova: { data: AUSENTE, confirmada: false, estimativa: false },
  materias: [],
  minutosPorDia: { dom: 0, seg: 0, ter: 0, qua: 0, qui: 0, sex: 0, sab: 0 },
  soOMaisImportante: false,
  fuso: "America/Sao_Paulo",
});

export const comNome = (d: DadosDoEdital, cargo: string, orgao: string | null): DadosDoEdital => ({
  ...d,
  orgao: trocar(d.orgao, orgao),
  cargo: { escolaridade: AUSENTE, vagas: AUSENTE, ...d.cargo, nome: trocarNome(d.cargo?.nome, cargo) },
});

function guardarMateria(m: MateriaConferida, antiga: MateriaGuardada | undefined): MateriaGuardada {
  const peso = trocar(antiga?.peso ?? AUSENTE, m.peso);
  return {
    id: m.id,
    nome: trocarNome(antiga?.nome, m.nome),
    questoes: trocar(antiga?.questoes ?? AUSENTE, m.questoes),
    // A pessoa disse que o edital não traz o peso (D26).
    peso: m.pesoDispensado && peso.estado === "nao_encontrado" ? digitado(null) : peso,
    nivel: antiga?.nivel ?? null,
    assuntos: m.assuntos.map(({ id, nome }) => {
      const antigo = antiga?.assuntos.find((a) => a.id === id);
      return { id, nome: trocarNome(antigo?.nome, nome), nivel: antigo?.nivel ?? null };
    }),
  };
}

function guardarProva(antiga: DadosDoEdital["prova"], { data, estimativa }: NonNullable<Respostas["prova"]>): DadosDoEdital["prova"] {
  // Estimativa é da pessoa, mesmo quando o dia é o que estava no edital.
  return { data: estimativa ? digitado(data, antiga.data.pagina) : trocar(antiga.data, data), confirmada: true, estimativa };
}

/** Como em dados/plano/acompanhar.ts: quem aceitou ficar com o mais importante decide de novo. */
export function comRespostas(d: DadosDoEdital, { materias, niveis, prova, minutosPorDia, soOMaisImportante = false }: Partial<Respostas>): DadosDoEdital {
  const novas = materias ? materias.map((m) => guardarMateria(m, d.materias.find((x) => x.id === m.id))) : d.materias;
  return {
    ...d,
    prova: prova ? guardarProva(d.prova, prova) : d.prova,
    materias: niveis ? novas.map((m) => ({ ...m, nivel: niveis[m.id] ?? null })) : novas,
    minutosPorDia: minutosPorDia ?? d.minutosPorDia,
    soOMaisImportante,
  };
}

/** A mesma leitura que o servidor faz para montar o plano. O teste compara as duas. */
export function lerRespostas(d: DadosDoEdital | null): Respostas {
  const prova = d?.prova;
  return {
    cargo: d?.cargo?.nome.valor ?? null,
    prova: prova?.confirmada && prova.data.valor !== null ? { data: prova.data.valor, estimativa: prova.estimativa } : null,
    materias: (d?.materias ?? []).map((m) => ({
      id: m.id,
      nome: m.nome.valor,
      questoes: m.questoes.valor,
      peso: m.peso.valor,
      assuntos: m.assuntos.map((a) => ({ id: a.id, nome: a.nome.valor })),
      pagina: m.nome.pagina,
      paginaDosAssuntos: m.assuntos.find((a) => a.nome.pagina !== null)?.nome.pagina ?? null,
      pesoDispensado: m.peso.estado === "corrigido" && m.peso.valor === null,
      situacao: situacaoDa(m),
    })),
    minutosPorDia: d?.minutosPorDia ?? { dom: 0, seg: 0, ter: 0, qua: 0, qui: 0, sex: 0, sab: 0 },
    niveis: Object.fromEntries((d?.materias ?? []).flatMap((m) => (m.nivel ? [[m.id, m.nivel]] : []))),
    soOMaisImportante: d?.soOMaisImportante ?? false,
  };
}
function situacaoDa(m: MateriaGuardada): MateriaConferida["situacao"] {
  if (m.nome.pagina === null) return "incluida";
  return [m.nome, m.questoes, m.peso, ...m.assuntos.map((a) => a.nome)].some((c) => c.estado === "corrigido") ? "corrigida" : "lida";
}

/** O que veio do edital. No que a pessoa digitou, quase tudo é nulo. */
export function lerEdital(d: DadosDoEdital | null): Edital {
  const [cargo, data] = [d?.cargo, d?.prova.data];
  const { escolaridade, vagas } = cargo ?? {};
  return {
    orgao: d?.orgao.valor ?? null,
    banca: d?.banca.valor ?? null,
    totalDePaginas: d?.totalDePaginas ?? null,
    paginas: { banca: d?.banca.pagina ?? null, cargos: vagas?.pagina ?? null, data: data?.pagina ?? null },
    cargos: cargo && escolaridade && escolaridade.valor !== null && vagas && vagas.valor !== null
      ? [{ nome: cargo.nome.valor, escolaridade: escolaridade.valor, vagas: vagas.valor }]
      : [],
    prova: data?.estado === "encontrado" ? data.valor : null,
    materias: lerRespostas(d).materias,
    minimoPorMateria: d?.minimoPorMateria.valor ?? null,
  };
}
