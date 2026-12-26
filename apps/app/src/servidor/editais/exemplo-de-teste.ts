import type { DadosDoEdital } from "./formato";

/** Edital FICTÍCIO, só para os testes. */
export function dadosDeTeste(parte: Partial<DadosDoEdital> = {}, { materias = 3, assuntos = 5 } = {}): DadosDoEdital {
  const lido = <T>(valor: T, pagina = 1) => ({ estado: "encontrado" as const, valor, pagina });
  const ausente = { estado: "nao_encontrado" as const, valor: null, pagina: null };
  return {
    orgao: lido("Prefeitura Fictícia"),
    banca: ausente,
    minimoPorMateria: ausente,
    totalDePaginas: 80,
    cargo: { nome: lido("Cargo Fictício", 3), escolaridade: lido("Nível médio", 3), vagas: ausente },
    prova: { data: lido("2027-06-20", 2), confirmada: true, estimativa: false },
    materias: Array.from({ length: materias }, (_, m) => ({
      id: `m${m}`,
      nome: lido(`Matéria ${m}`, 12),
      questoes: lido(10 + (m % 50), 12),
      peso: { estado: "corrigido" as const, valor: 2, pagina: 12 },
      nivel: m === 0 ? ("ja_vi" as const) : null,
      assuntos: Array.from({ length: assuntos }, (_, a) => ({ id: `m${m}-${a}`, nome: lido(`Assunto ${m}.${a}`, 60), nivel: null })),
    })),
    minutosPorDia: { dom: 0, seg: 120, ter: 120, qua: 120, qui: 120, sex: 120, sab: 240 },
    soOMaisImportante: false,
    fuso: "America/Sao_Paulo",
    ...parte,
  };
}
