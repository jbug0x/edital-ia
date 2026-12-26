import { LIMITES as DO_MOTOR } from "@edital/cronograma";
import { describe, expect, it } from "vitest";
import * as exemplo from "../../dados/plano/acompanhar";
import { montarPlano } from "../../dados/plano/tela";
import { somarDias } from "../../lib/tempo";
import { acompanhamentoDe, hojeDe, paraLinha, type Edital } from "./acompanhar";
import { diaNoFuso, ehFuso } from "./dia";
import { dadosDeTeste } from "./exemplo-de-teste";
import { lerDados, lerGuardados, paraGuardar, type DadosDoEdital } from "./formato";
import { LIMITES } from "./limites";

const TERCA = "2027-01-12";
/** Meio-dia em São Paulo. */
const meioDia = (dia: string) => new Date(`${dia}T15:00:00Z`);

describe("que dia é hoje", () => {
  it.each([
    ["America/Sao_Paulo", "2027-01-13T02:59:59Z", "2027-01-12"],
    ["America/Sao_Paulo", "2027-01-13T03:00:00Z", "2027-01-13"],
    ["America/Rio_Branco", "2027-01-13T04:59:59Z", "2027-01-12"],
    ["America/Noronha", "2027-01-13T02:00:00Z", "2027-01-13"],
    ["Europe/Lisbon", "2027-01-13T00:30:00Z", "2027-01-13"],
  ])("%s às %s é %s", (fuso, agora, dia) => expect(diaNoFuso(fuso, new Date(agora))).toBe(dia));

  it("só aceita fuso que existe, pelo nome", () => {
    expect(["America/Manaus", "UTC", "+05:00", "", "Lugar/Nenhum", "America/Sao_Paulo\n"].map(ehFuso)).toEqual([true, true, false, false, false, false]);
  });

  it("mudar de fuso não volta a um dia antes do último registro", () => {
    const edital: Edital = { dados: dadosDeTeste({ fuso: "America/Rio_Branco" }), inicio: TERCA, dadosAntes: null, mudouEm: null };
    expect(hojeDe(edital, [{ data: "2027-01-13" }], new Date("2027-01-13T04:00:00Z"))).toBe("2027-01-13");
  });
});

describe("dados do edital", () => {
  const problemas = (d: unknown) => {
    const lido = lerDados(d, TERCA);
    return "problemas" in lido ? lido.problemas : [];
  };
  const mudar = (como: (d: DadosDoEdital) => void) => {
    const d = structuredClone(dadosDeTeste());
    como(d);
    return d;
  };
  const materia = (d: DadosDoEdital) => d.materias[0] as DadosDoEdital["materias"][number];
  const solto = (d: object) => d as Record<string, unknown>;

  it("aceita, guarda e lê de volta igual", () => {
    expect(lerDados(dadosDeTeste(), TERCA)).toEqual({ dados: dadosDeTeste() });
    expect(lerGuardados(JSON.parse(JSON.stringify(paraGuardar(dadosDeTeste()))))).toEqual(dadosDeTeste());
  });
  it("aceita o que ainda está pela metade, e o fuso é o de São Paulo se não vier", () => {
    const metade = dadosDeTeste({ cargo: null, materias: [], prova: { data: { estado: "nao_encontrado", valor: null, pagina: null }, confirmada: false, estimativa: false } });
    const lido = lerDados({ ...metade, fuso: undefined }, null);
    expect("dados" in lido && lido.dados.fuso).toBe("America/Sao_Paulo");
  });
  it("não lê o que foi guardado em outro formato", () => {
    expect(() => lerGuardados({ ...paraGuardar(dadosDeTeste()), formato: 2 })).toThrow("formato desconhecido");
  });

  it.each<[string, (d: DadosDoEdital) => void, string]>([
    ["encontrado sem página", (d) => void (solto(d.orgao)["pagina"] = null), "orgao.pagina"],
    ["não encontrado com valor", (d) => void (solto(d.banca)["valor"] = "Banca inventada"), "banca.valor"],
    ["matéria sem nome", (d) => void (solto(materia(d).nome)["valor"] = null), "materias.0.nome.valor"],
    ["campo a mais", (d) => void (solto(d)["usuarioId"] = "x"), ""],
    ["caractere nulo", (d) => void (materia(d).nome.valor = "a\0b"), "materias.0.nome.valor"],
    ["meio par de UTF-16", (d) => void (materia(d).nome.valor = "a\ud800"), "materias.0.nome.valor"],
    ["texto enorme", (d) => void (materia(d).nome.valor = "a".repeat(2_001)), "materias.0.nome.valor"],
    ["id com símbolo", (d) => void (materia(d).id = "a:b"), "materias.0.id"],
    ["id __proto__", (d) => void (materia(d).id = "__proto__"), "materias.0.id"],
    ["id de matéria repetido", (d) => void (materia(d).id = "m1"), "materias.1.id"],
    ["id de assunto repetido", (d) => d.materias.forEach((m) => m.assuntos.forEach((a) => (a.id = "x"))), "materias.0.assuntos.1.id"],
    ["peso acima do motor", (d) => void (solto(materia(d).peso)["valor"] = DO_MOTOR.peso + 1), "materias.0.peso.valor"],
    ["data confirmada que não existe", (d) => void (d.prova.data = { estado: "nao_encontrado", valor: null, pagina: null }), "prova.confirmada"],
    ["estimativa que diz vir do edital", (d) => void (d.prova.estimativa = true), "prova.estimativa"],
    ["prova longe demais", (d) => void (solto(d.prova.data)["valor"] = "2040-01-01"), "prova.data"],
    ["13 horas num dia", (d) => void (d.minutosPorDia.seg = 780), "minutosPorDia.seg"],
    ["fuso inventado", (d) => void (d.fuso = "Lugar/Nenhum"), "fuso"],
  ])("recusa %s", (_caso, estragar, caminho) => {
    expect(problemas(mudar(estragar)).map((p) => p.caminho)).toContain(caminho);
  });

  it("ids iguais aos nomes internos do JavaScript não confundem o nível", () => {
    const d = mudar((x) => {
      materia(x).id = "constructor";
      materia(x).nivel = null;
    });
    expect(problemas(d)).toEqual([]);
    expect(montarPlano(acompanhamentoDe({ dados: d, inicio: TERCA, dadosAntes: null, mudouEm: null }, [], meioDia(TERCA)))?.materias[0]?.nivel).toBe("nunca");
  });
  it("o erro diz o lugar e nunca o texto", () => {
    const d = mudar((x) => {
      solto(materia(x).nome)["TEXTO SECRETO"] = "TEXTO SECRETO";
      solto(x)["TEXTO SECRETO"] = {};
      materia(x).id = "TEXTO SECRETO";
    });
    expect(problemas(d).length).toBeGreaterThan(0);
    expect(JSON.stringify(problemas(d))).not.toContain("SECRETO");
  });
  it("limita matérias e assuntos no total", () => {
    expect(problemas(dadosDeTeste({}, { materias: LIMITES.materias, assuntos: LIMITES.assuntos / LIMITES.materias }))).toEqual([]);
    expect(problemas(dadosDeTeste({}, { materias: LIMITES.materias + 1, assuntos: 1 }))).toMatchObject([{ caminho: "materias" }]);
    expect(problemas(dadosDeTeste({}, { materias: 3, assuntos: LIMITES.assuntos / 2 }))).toContainEqual({ caminho: "materias", motivo: "assuntos_demais" });
  });
});

describe("o plano sai do que está guardado, igual ao das telas", () => {
  const novo = (): Edital => ({ dados: dadosDeTeste(), inicio: TERCA, dadosAntes: null, mudouEm: null });
  const comecar = () => exemplo.montar(exemplo.comecar(TERCA, acompanhamentoDe(novo(), [], meioDia(TERCA)).respostas));
  const tarefasDeHoje = (a: exemplo.Acompanhamento) => (exemplo.gerar(a)?.dias[0]?.tarefas ?? []).map((t) => t.id);

  it.each<[string, (dia: number, ids: string[]) => string[]]>([
    ["fazendo tudo", (_, ids) => ids],
    ["faltando um dia de cada quatro", (dia, ids) => (dia % 4 === 2 ? [] : ids)],
    ["deixando uma tarefa aberta por dia", (_, ids) => ids.slice(1)],
  ])("20 dias %s", (_caso, fazer) => {
    let a = comecar();
    for (let dia = 0; dia < 20; dia++) {
      a = exemplo.marcar(a, fazer(dia, tarefasDeHoje(a)));
      const daqui = acompanhamentoDe(novo(), a.registros.map(paraLinha), meioDia(a.hoje));
      expect(daqui.hoje).toBe(a.hoje);
      const [meu, delas] = [montarPlano(daqui), montarPlano(a)];
      expect(meu?.mudanca?.diasAbertos ?? [], a.hoje).toEqual(delas?.mudanca?.diasAbertos ?? []);
      const resumo = (p: typeof meu) => [p?.semanas.map((s) => s.dias.map((d) => [d.data, d.tarefas])), p?.materias, p?.minutos, p?.falta];
      expect(resumo(meu), a.hoje).toEqual(resumo(delas));
      a = exemplo.avancar(a, 1);
    }
  });

  it("uma semana sem abrir: mostra o que ficou aberto desde o último dia", () => {
    const feitas = exemplo.marcar(comecar(), tarefasDeHoje(comecar())).registros.map(paraLinha);
    const a = acompanhamentoDe(novo(), feitas, meioDia(somarDias(TERCA, 7)));
    const abertos = ["2027-01-13", "2027-01-14", "2027-01-15", "2027-01-16", "2027-01-18"];
    expect(exemplo.abertasDeAntes(a).map((d) => d.data)).toEqual(abertos);
    expect(a.diasAbertos).toEqual(abertos);
  });

  it("mudar as horas hoje mostra a mudança só até o próximo dia de estudo", () => {
    const dados = dadosDeTeste({ minutosPorDia: { dom: 0, seg: 60, ter: 60, qua: 60, qui: 60, sex: 60, sab: 60 } });
    const edital: Edital = { dados, inicio: TERCA, dadosAntes: dadosDeTeste(), mudouEm: TERCA };
    const a = acompanhamentoDe(edital, [], meioDia(TERCA));
    expect(montarPlano(a)?.mudanca?.minutos).toMatchObject({ de: expect.any(Number) });
    const feitas = exemplo.marcar(a, tarefasDeHoje(a)).registros.map(paraLinha);
    expect(montarPlano(acompanhamentoDe(edital, feitas, meioDia(somarDias(TERCA, 1))))?.mudanca).toBeNull();
  });

  it("depois da prova o plano está encerrado e não quebra, nem anos depois", () => {
    for (const dia of ["2027-06-20", "2027-07-01", "2040-01-01"]) {
      const a = acompanhamentoDe(novo(), [], meioDia(dia));
      expect(montarPlano(a)?.situacao, dia).toBe("encerrado");
      expect(a.diasAbertos.at(-1)).toBe("2027-06-19");
    }
  });
});
