import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
// Caminho relativo de propósito: o leitor em produção não depende da extração, só este teste.
import { conferirExtracao, type Extracao, linhasDaPagina, NAO_ENCONTRADO as N, type Pagina } from "../../../packages/extracao/src/index.ts";
import { lerNumeros } from "../../../packages/extracao/src/numeros.ts";
import { Leitor } from "./leitor.ts";

/**
 * Editais reais SEM ficha, que não serviram para calibrar a conferência. Cada valor foi lido na tabela
 * da página indicada pelo QA, não pelo dono: [nome, valor certo, primeira linha, última linha].
 */
type Tipo = "questoes" | "peso" | "vagas";
type Caso = [nome: string, certo: number, inicial: number, final: number];
const TABELAS: [edital: string, pagina: number, tipo: Tipo, casos: Caso[]][] = [
  ["rfb-2026", 21, "questoes", [["Língua Portuguesa", 10, 39, 39], ["Língua Inglesa", 6, 40, 40], ["Raciocínio Lógico-Matemático e Estatística", 6, 41, 41], ["Direito Constitucional", 8, 42, 42], ["Economia e Finanças Públicas", 6, 44, 44], ["Fluência em Dados", 10, 46, 46]]],
  ["rfb-2026", 22, "questoes", [["Auditoria", 10, 8, 8], ["Direito Tributário", 12, 9, 9], ["Direito Previdenciário", 10, 10, 10], ["Legislação Aduaneira", 12, 13, 13]]],
  ["cristalina-educacao-2026", 19, "questoes", [["Língua Portuguesa", 20, 21, 21], ["Matemática Básica", 15, 23, 23]]],
  ["cristalina-educacao-2026", 19, "peso", [["Língua Portuguesa", 2.5, 21, 21], ["Matemática Básica", 2.5, 23, 23]]],
  ["cristalina-educacao-2026", 2, "vagas", [["Auxiliar de Serviços Gerais Escolar – Zona Urbana", 85, 11, 13], ["Merendeiro Escolar – Zona Urbana", 63, 23, 25], ["Merendeiro Escolar – Zona Rural", 17, 26, 28], ["Agente de Apoio Educacional – Distrito de Campos Lindos", 31, 38, 40]]],
  ["pc-pe-2026", 27, "questoes", [["Noções de Direito", 20, 7, 7], ["Direito Constitucional", 12, 27, 29], ["Direito Penal", 15, 33, 33], ["Legislação Estadual", 5, 41, 41], ["Direito Civil e Empresarial", 6, 44, 46]]],
  ["dpe-pb-2026", 16, "questoes", [["Conhecimentos Gerais", 20, 52, 52], ["Conhecimentos Específicos", 40, 54, 54]]],
  ["dpe-pb-2026", 16, "peso", [["Conhecimentos Gerais", 1, 52, 52], ["Conhecimentos Específicos", 2, 54, 54]]],
  ["dpe-pb-2026", 2, "vagas", [["Técnico da Defensoria – Sem Especialidade", 9, 17, 21]]],
  ["jequie-camara-2025", 10, "questoes", [["Língua Portuguesa", 15, 31, 31], ["Raciocínio Lógico e Matemático", 10, 32, 34], ["Conhecimentos específicos ao cargo", 20, 43, 45]]],
  ["jequie-camara-2025", 10, "peso", [["Língua Portuguesa", 2, 31, 31], ["Conhecimentos específicos ao cargo", 2, 43, 45]]],
  ["altos-2026", 1, "vagas", [["AUXILIAR DE SERVIÇOS DIVERSOS", 74, 28, 28], ["AGENTE ADMINISTRATIVO", 60, 35, 35], ["ATENDENTE DE CONSULTÓRIO", 5, 37, 37]]],
  ["altos-2026", 3, "vagas", [["TÉCNICO DE ENFERMAGEM PSF 1", 10, 18, 18], ["ENFERMEIRO 1", 12, 31, 31]]],
  ["camara-ponta-pora-2026", 6, "vagas", [["Analista de Licitação e Contratos", 2, 29, 29], ["Analista de Sistemas", 1, 30, 30], ["Assistente Administrativo", 12, 35, 35]]],
  ["fundacao-osorio-2025", 31, "vagas", [["Língua Portuguesa", 2, 11, 11], ["Pedagogia", 4, 14, 14]]],
  ["cbm-ma-2026", 25, "questoes", [["Conhecimentos gerais", 30, 21, 21], ["Conhecimentos específicos", 70, 22, 22]]],
];

/** Linhas a mais que a IA poderia citar de cada lado. */
const FOLGA = 5;
const PDFS = resolve(import.meta.dirname, "../../../avaliacao/pdfs");
const caminho = (edital: string) => join(PDFS, `${edital}.pdf`);

function conferir(pagina: Pagina, tipo: Tipo, nome: string, valor: number, linha_inicial: number, linha_final: number) {
  const citar = <T>(dado: T) => ({ valor: dado, pagina: pagina.numero, linha_inicial, linha_final });
  const extracao: Extracao = { orgao: N, banca: N, data_prova: N, total_de_cargos_no_edital: N, cargos: [], cargo_detalhado: { nome: N, disciplinas: [], blocos: [] } };
  if (tipo === "vagas") extracao.cargos.push({ nome: citar(nome), escolaridade: N, vagas: citar(valor) });
  else extracao.cargo_detalhado.disciplinas.push({ nome: citar(nome), topicos: [], pontos_minimos: N, questoes: N, peso: N, [tipo]: citar(valor) });
  return conferirExtracao(extracao, [pagina]).find((c) => c.campo.endsWith(tipo))?.estado;
}

describe("tabelas de editais reais sem ficha", () => {
  let leitor: Leitor;
  const lidos = new Map<string, Promise<Pagina[]>>();
  const ler = (edital: string) => {
    const lido = lidos.get(edital) ?? leitor.extrair(readFileSync(caminho(edital))).then((r) => (r.corpo as { paginas: Pagina[] }).paginas);
    lidos.set(edital, lido);
    return lido;
  };
  beforeAll(async () => {
    if (TABELAS.some(([edital]) => existsSync(caminho(edital)))) leitor = await Leitor.subir();
  });
  afterAll(() => leitor?.encerrar());

  for (const [edital, numero, tipo, casos] of TABELAS) {
    const titulo = `${edital}, página ${numero}, ${tipo}`;
    if (!existsSync(caminho(edital))) {
      test.skip(`${titulo}: NÃO RODOU, PDF não baixado`, () => undefined);
      continue;
    }
    test(titulo, { timeout: 60_000 }, async () => {
      const pagina = (await ler(edital))[numero - 1] as Pagina;
      const linhas = linhasDaPagina(pagina.texto);
      const falsos = new Set<string>();
      for (const [nome, certo, inicial, final] of casos) {
        expect(conferir(pagina, tipo, nome, certo, inicial, final), `${nome}: ${certo} é o valor certo`).not.toBe("recusado");
        for (let a = Math.max(1, inicial - FOLGA); a <= inicial; a++) {
          for (let b = final; b <= Math.min(linhas.length, final + FOLGA); b++) {
            const vizinhos = new Set(linhas.slice(a - 1, b).flatMap(lerNumeros).map((n) => n.valor));
            for (const valor of vizinhos) {
              if (valor === certo || (tipo !== "peso" && !Number.isInteger(valor))) continue;
              if (conferir(pagina, tipo, nome, valor, a, b) === "confirmado") falsos.add(`${nome}: ${valor}, e o certo é ${certo}`);
            }
          }
        }
      }
      expect([...falsos]).toEqual([]);
    });
  }
});
