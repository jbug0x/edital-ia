import { expect, test } from "vitest";
import { esquemaExtracao, esquemaParaIa, lerRespostaDaIa, NAO_ENCONTRADO } from "./index.ts";

const c = (valor: string | number, pagina = 1) => ({ valor, pagina, linha_inicial: 1, linha_final: 2 });

const resposta = () => ({
  orgao: c("Órgão de teste"),
  banca: NAO_ENCONTRADO as unknown,
  data_prova: c("2027-03-14") as unknown,
  total_de_cargos_no_edital: c(1),
  cargos: [{ nome: c("Cargo A"), escolaridade: NAO_ENCONTRADO, vagas: c(3) as unknown }],
  cargo_detalhado: {
    nome: c("Cargo A"),
    disciplinas: [{ nome: c("Disciplina A"), topicos: [c("Tópico 1")], questoes: c(10), peso: c(1.5), pontos_minimos: NAO_ENCONTRADO }],
    blocos: [{ nome: c("Módulo I"), disciplinas: [c("Disciplina A")], questoes: c(50), peso: NAO_ENCONTRADO, minimo: c(10.5) }],
  },
});

type No = { [chave: string]: unknown };

function nosDoEsquema(no: No): No[] {
  const filhos = [...Object.values((no.properties ?? {}) as No), ...((no.anyOf ?? []) as No[]), no.items];
  return [no, ...filhos.filter((f) => f !== undefined).flatMap((f) => nosDoEsquema(f as No))];
}

test("o schema enviado à IA só usa palavras aceitas pela API", () => {
  const aceitas = ["type", "properties", "required", "additionalProperties", "items", "anyOf", "const", "format"];
  for (const no of nosDoEsquema(esquemaParaIa as No)) {
    expect(aceitas).toEqual(expect.arrayContaining(Object.keys(no)));
    if (no.anyOf) expect(Object.keys(no)).toEqual(["anyOf"]);
    if (no.format) expect(no.format).toBe("date");
    if (no.type === "object") {
      expect(no.additionalProperties).toBe(false);
      expect(no.required).toEqual(Object.keys(no.properties as No));
    }
  }
});

test("o schema enviado à IA fica abaixo do limite de 16 uniões do Haiku 5.5", () => {
  expect(nosDoEsquema(esquemaParaIa as No).filter((no) => no.anyOf)).toHaveLength(13);
});

test("a resposta no formato da IA passa na validação local", () => {
  expect(lerRespostaDaIa(JSON.stringify(resposta()))).toEqual(resposta());
});

test("aceita nao_encontrado com outra capitalização", () => {
  const lida = lerRespostaDaIa(JSON.stringify({ ...resposta(), banca: "Nao_Encontrado" }));
  expect(lida.banca).toBe(NAO_ENCONTRADO);
});

test.each([
  ["data inexistente", { data_prova: c("2027-02-30") }],
  ["data em outro formato", { data_prova: c("14/03/2027") }],
  ["página zero", { orgao: c("Órgão", 0) }],
  ["linha zero", { orgao: { ...c("Órgão"), linha_inicial: 0 } }],
  ["trecho escrito pela IA", { orgao: { ...c("Órgão"), trecho: "Órgão" } }],
  ["campo sem linhas", { orgao: { valor: "Órgão", pagina: 1 } }],
  ["campo nulo", { orgao: null }],
  ["chave desconhecida", { salario: c(1) }],
  ["vagas negativas", { cargos: [{ ...resposta().cargos[0], vagas: c(-1) }] }],
])("recusa %s", (_, mudanca) => {
  expect(esquemaExtracao.safeParse({ ...resposta(), ...mudanca }).success).toBe(false);
});
