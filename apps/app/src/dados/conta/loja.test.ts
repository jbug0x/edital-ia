import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LIMITES as DO_MOTOR } from "@edital/cronograma";
import { montarPlano } from "../plano/tela";
import { separarTextos } from "../plano/transporte";
import { LIMITES } from "../../lib/limites";
import { acompanhamentoDe, type LinhaDeProgresso } from "../../servidor/editais/acompanhar";
import { dadosDeTeste } from "../../servidor/editais/exemplo-de-teste";
import { lerDados, type DadosDoEdital } from "../../servidor/editais/formato";
import { LIMITES as DO_SERVIDOR } from "../../servidor/editais/limites";
import type { MateriaConferida } from "../tipos";
import { comRespostas, lerEdital, lerRespostas, novosDados } from "./formato";
import { juntar } from "./juntar";
import { comMarcas, criarLoja } from "./loja";

const HOJE = "2027-01-12";

/** Um servidor de mentira, com as regras do contrato que importam para a loja. */
function servidor() {
  const editais = new Map<string, { versao: number; dados: DadosDoEdital; inicio: string | null; feitas: string[] }>();
  const pedidos: string[] = [];
  let dona = "ana";
  const falhas = new Map<string, () => Response | Promise<Response>>();
  const erro = (codigo: string, status: number) => Response.json({ erro: codigo }, { status });
  const plano = (id: string) => {
    const e = editais.get(id);
    if (!e) return erro("nao_encontrado", 404);
    const a = acompanhamentoDe({ dados: e.dados, inicio: e.inicio, dadosAntes: null, mudouEm: null }, [] as LinhaDeProgresso[], new Date(`${HOJE}T15:00:00Z`));
    return Response.json(separarTextos({ versao: e.versao, hoje: HOJE, inicio: e.inicio, plano: montarPlano(a), feitas: e.feitas }));
  };
  const buscar = vi.fn(async (caminho: string, opcoes: { method: string; body?: string }) => {
    const chave = `${opcoes.method} ${caminho}`;
    pedidos.push(chave);
    const forcada = falhas.get(chave);
    if (forcada) {
      falhas.delete(chave);
      return forcada();
    }
    const corpo = opcoes.body ? JSON.parse(opcoes.body) : {};
    const [, , recurso, id = "", resto] = caminho.split("/");
    const edital = editais.get(id);
    if (recurso === "plano") {
      if (edital && opcoes.method === "POST") edital.inicio ??= HOJE;
      if (edital && resto === "tarefas") {
        if (opcoes.method !== "PUT") return new Response(null, { status: 405 });
        edital.feitas = [...edital.feitas.filter((t) => !corpo.tarefas.includes(t)), ...(corpo.acao === "desmarcar" ? [] : corpo.tarefas)];
      }
      return plano(id);
    }
    if (!id && opcoes.method === "GET") {
      return Response.json({ conta: dona, editais: [...editais].map(([um, e]) => ({ id: um, inicio: e.inicio, orgao: e.dados.orgao.valor, cargo: e.dados.cargo?.nome.valor ?? null, prova: e.dados.prova.data.valor })) });
    }
    if (opcoes.method === "GET") return edital ? Response.json({ id, versao: edital.versao, inicio: edital.inicio, dados: edital.dados }) : erro("nao_encontrado", 404);
    if (opcoes.method === "DELETE") return editais.delete(id) ? new Response(null, { status: 204 }) : erro("nao_encontrado", 404);
    const lido = lerDados(corpo.dados, null);
    if ("problemas" in lido) return erro("dados_invalidos", 400);
    if (opcoes.method === "POST") {
      const novo = `novo-${editais.size}`;
      editais.set(novo, { versao: 1, dados: lido.dados, inicio: null, feitas: [] });
      return Response.json({ id: novo, versao: 1 }, { status: 201 });
    }
    if (!edital) return erro("nao_encontrado", 404);
    if (edital.versao !== corpo.versao) return erro("versao_antiga", 409);
    Object.assign(edital, { dados: lido.dados, versao: edital.versao + 1 });
    return Response.json({ id, versao: edital.versao });
  });
  vi.stubGlobal("fetch", buscar);
  return {
    editais,
    pedidos,
    falhar: (chave: string, como: () => Response | Promise<Response>) => falhas.set(chave, como),
    por: (id: string, dados = dadosDeTeste(), inicio: string | null = HOJE) => editais.set(id, { versao: 1, dados, inicio, feitas: [] }),
    /** Outra pessoa entrou neste navegador. */
    trocarConta: (quem: string) => void (dona = quem),
    /** Outro aparelho gravou. */
    mudarFora(id: string, mudar: (d: DadosDoEdital) => DadosDoEdital) {
      const e = editais.get(id);
      if (e) Object.assign(e, { dados: mudar(e.dados), versao: e.versao + 1 });
    },
  };
}

let s: ReturnType<typeof servidor>;
const aoSair = vi.fn();
let lembrado: string | null;
const novaLoja = () => criarLoja({ aoSair, memoria: { ler: () => lembrado, guardar: (id) => void (lembrado = id) }, fuso: () => "America/Sao_Paulo" });
async function abrir() {
  const loja = novaLoja();
  loja.comecar();
  await vi.waitFor(() => expect(loja.ler().situacao).not.toBe("carregando"));
  return loja;
}
const vistas = (loja: ReturnType<typeof criarLoja>) => lerRespostas(loja.ler().aberto?.dados ?? null);
const horas = (seg: number) => ({ dom: 0, seg, ter: 0, qua: 0, qui: 0, sex: 0, sab: 0 });
const renomear = (lista: MateriaConferida[], id: string, nome: string) => lista.map((m) => (m.id === id ? { ...m, nome } : m));
const sairDaSessao = () => Response.json({ erro: "sem_sessao" }, { status: 401 });

beforeEach(() => {
  s = servidor();
  lembrado = null;
  aoSair.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("formato", () => {
  it("lê como o servidor lê", () => {
    const dados = dadosDeTeste();
    const { respostas } = acompanhamentoDe({ dados, inicio: null, dadosAntes: null, mudouEm: null }, []);
    expect(lerRespostas(dados)).toEqual(respostas);
  });
  it("o que não mudou continua lido, com a página", () => {
    const dados = dadosDeTeste();
    const { materias } = lerRespostas(dados);
    const novos = comRespostas(dados, { materias: renomear(materias, "m1", "Direito") });
    expect(novos.materias[1]?.nome).toEqual({ estado: "corrigido", valor: "Direito", pagina: 12 });
    expect([novos.materias[0], novos.materias[2], novos.materias[1]?.questoes]).toEqual([dados.materias[0], dados.materias[2], dados.materias[1]?.questoes]);
    expect(novos.materias[0]?.nivel).toBe("ja_vi");
  });
  it("o que a pessoa digita passa na validação do servidor, e nada vira \"encontrado\"", () => {
    const digitada = { id: "a", nome: "<b>Crase</b>", questoes: null, peso: null, pesoDispensado: true, assuntos: [{ id: "x", nome: "Um" }], pagina: null, paginaDosAssuntos: null, situacao: "incluida" as const };
    const dados = comRespostas(novosDados("Cargo", null), { materias: [digitada], prova: { data: "2027-06-20", estimativa: true } });
    expect(lerDados(dados, null)).toEqual({ dados });
    expect(JSON.stringify(dados)).not.toContain('"encontrado"');
    expect(lerRespostas(dados).materias).toEqual([digitada]);
    expect(lerEdital(dados)).toMatchObject({ orgao: null, totalDePaginas: null, prova: null });
  });
  it("os limites da tela são os do servidor", () => {
    const { materias, assuntos, letras, letrasDoAssunto, diasAteAProva, tarefasPorPedido } = DO_SERVIDOR;
    expect(LIMITES).toEqual({ materias, assuntos, letras, letrasDoAssunto, diasAteAProva, tarefasPorPedido, questoes: DO_MOTOR.questoes, peso: DO_MOTOR.peso });
    const com = (nome: string) => "dados" in lerDados(novosDados(nome, null), null);
    expect([com("a".repeat(LIMITES.letras)), com("a".repeat(LIMITES.letras + 1))]).toEqual([true, false]);
    const em = (dias: number) => {
      const data = new Date(Date.parse(`${HOJE}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
      return "dados" in lerDados(comRespostas(dadosDeTeste(), { prova: { data, estimativa: true } }), HOJE, new Date(`${HOJE}T15:00:00Z`));
    };
    expect([em(LIMITES.diasAteAProva), em(LIMITES.diasAteAProva + 1)]).toEqual([true, false]);
  });
});

describe("juntar com o que mudou em outro aparelho", () => {
  const visto = lerRespostas(dadosDeTeste());
  const { materias } = visto;
  const nomes = (parte: ReturnType<typeof juntar>) => parte?.materias?.map((m) => m.nome);
  it("mudanças em lugares diferentes ficam as duas", () => {
    const atual = { ...visto, materias: renomear(materias, "m0", "Lá"), minutosPorDia: horas(30) };
    expect(nomes(juntar({ materias: renomear(materias, "m1", "Aqui") }, visto, atual))).toEqual(["Lá", "Aqui", "Matéria 2"]);
  });
  it("tirar aqui e incluir lá", () => {
    const nova = { ...(materias[0] as MateriaConferida), id: "nova", nome: "Nova" };
    expect(nomes(juntar({ materias: materias.slice(1) }, visto, { ...visto, materias: [...materias, nova] }))).toEqual(["Matéria 1", "Matéria 2", "Nova"]);
    expect(nomes(juntar({ materias: materias.toSpliced(1, 0, nova) }, visto, visto))).toEqual(["Matéria 0", "Nova", "Matéria 1", "Matéria 2"]);
  });
  it("a mesma coisa mudada nos dois é conflito, a não ser que tenha ficado igual", () => {
    const la = { ...visto, materias: renomear(materias, "m1", "Lá"), minutosPorDia: horas(30), niveis: { m0: "domino" as const } };
    expect(juntar({ materias: renomear(materias, "m1", "Aqui") }, visto, la)).toBeNull();
    expect(juntar({ materias: materias.filter((m) => m.id !== "m1") }, visto, la)).toBeNull();
    expect(juntar({ materias: renomear(materias, "m1", "Aqui") }, visto, { ...visto, materias: materias.slice(0, 1) })).toBeNull();
    expect(juntar({ minutosPorDia: horas(60) }, visto, la)).toBeNull();
    expect(juntar({ niveis: { m0: "nunca" } }, visto, la)).toBeNull();
    expect(juntar({ minutosPorDia: horas(30), materias: renomear(materias, "m1", "Lá") }, visto, la)).not.toBeNull();
  });
  it("quem não mexeu no nível não apaga o que veio de lá", () => {
    expect(juntar({ niveis: { ...visto.niveis, m1: "domino" } }, visto, { ...visto, niveis: { ...visto.niveis, m2: "ja_vi" } })?.niveis).toEqual({ m0: "ja_vi", m1: "domino", m2: "ja_vi" });
  });
});

describe("loja", () => {
  it("abre o último deste aparelho e, sem ele, o mais novo com plano", async () => {
    s.por("a", dadosDeTeste(), null);
    s.por("b");
    expect((await abrir()).ler().aberto?.id).toBe("b");
    lembrado = "a";
    expect((await abrir()).ler().aberto?.id).toBe("a");
  });
  it("do edital novo ao plano, com a tarefa marcada por PUT", async () => {
    const loja = await abrir();
    expect(loja.ler().aberto).toBeNull();
    expect(await loja.criar("Cargo", "Órgão")).toEqual({ ok: true });
    const id = loja.ler().aberto?.id ?? "";
    const { materias, minutosPorDia } = lerRespostas(dadosDeTeste());
    expect(await loja.responder(id, { materias, prova: { data: "2027-06-20", estimativa: false } }, vistas(loja))).toEqual({ ok: true });
    expect(await loja.responder(id, { minutosPorDia }, vistas(loja))).toEqual({ ok: true });
    expect(loja.ler().aberto?.plano).toBeNull();
    expect(await loja.montarPlano()).toEqual({ ok: true });
    const tarefa = loja.ler().aberto?.plano?.semanas[0]?.dias.flatMap((d) => d.tarefas)[0]?.id ?? "";
    const marcando = loja.marcar(tarefa);
    expect(comMarcas(loja.ler().aberto?.feitas ?? [], loja.ler().marcas)).toEqual([tarefa]);
    expect(await marcando).toEqual({ ok: true });
    expect(s.editais.get(id)?.feitas).toEqual([tarefa]);
    expect(loja.ler().marcas).toEqual([]);
    expect(s.pedidos.at(-1)).toBe(`PUT /api/plano/${id}/tarefas`);
  });
  it("duas mudanças seguidas, feitas sobre a mesma tela, ficam as duas", async () => {
    s.por("a");
    const loja = await abrir();
    const visto = vistas(loja);
    const respostas = await Promise.all([
      loja.responder("a", { materias: renomear(visto.materias, "m0", "Um") }, visto),
      loja.responder("a", { materias: renomear(visto.materias, "m1", "Dois") }, visto),
    ]);
    expect(respostas).toEqual([{ ok: true }, { ok: true }]);
    expect(s.editais.get("a")?.dados.materias.map((m) => m.nome.valor)).toEqual(["Um", "Dois", "Matéria 2"]);
  });
  it("409: junta o que é diferente e recusa o que é igual, sem apagar nada", async () => {
    s.por("a");
    const loja = await abrir();
    const visto = vistas(loja);
    s.mudarFora("a", (d) => ({ ...d, minutosPorDia: horas(30) }));
    expect(await loja.responder("a", { materias: renomear(visto.materias, "m0", "Um") }, visto)).toEqual({ ok: true });
    expect(s.editais.get("a")?.dados).toMatchObject({ minutosPorDia: horas(30), materias: [{ nome: { valor: "Um" } }, {}, {}] });

    s.mudarFora("a", (d) => ({ ...d, minutosPorDia: horas(90) }));
    expect(await loja.responder("a", { minutosPorDia: horas(60) }, vistas(loja))).toMatchObject({ ok: false, falha: { codigo: "versao_antiga" } });
    expect(s.editais.get("a")?.dados.minutosPorDia.seg).toBe(90);
    expect(vistas(loja).minutosPorDia.seg, "a tela já tem a de lá").toBe(90);
    expect(await loja.responder("a", { minutosPorDia: horas(60) }, vistas(loja))).toEqual({ ok: true });
    expect(s.editais.get("a")?.dados.minutosPorDia.seg).toBe(60);
  });
  it("o que foi atualizado enquanto a pessoa digitava também é conflito", async () => {
    s.por("a");
    const loja = await abrir();
    const visto = vistas(loja);
    s.mudarFora("a", (d) => ({ ...d, minutosPorDia: horas(90) }));
    loja.atualizar();
    await vi.waitFor(() => expect(vistas(loja).minutosPorDia.seg).toBe(90));
    expect(await loja.responder("a", { minutosPorDia: horas(60) }, visto)).toMatchObject({ falha: { codigo: "versao_antiga" } });
    expect(s.editais.get("a")?.dados.minutosPorDia.seg).toBe(90);
  });
  it("edital apagado em outro aparelho não vira outro edital", async () => {
    s.por("b");
    s.por("a");
    lembrado = "a";
    const loja = await abrir();
    s.editais.delete("a");
    expect(await loja.responder("a", { minutosPorDia: horas(60) }, vistas(loja))).toMatchObject({ falha: { codigo: "nao_encontrado" } });
    loja.atualizar();
    await new Promise((pronto) => setTimeout(pronto, 20));
    expect(loja.ler().aberto?.id).toBe("a");
    expect(s.editais.get("b")?.versao).toBe(1);
  });
  it("sessão vencida: ao abrir, vai entrar; com a tela aberta, avisa e mantém tudo", async () => {
    s.por("a");
    s.falhar("GET /api/editais", sairDaSessao);
    const fechada = novaLoja();
    fechada.comecar();
    await vi.waitFor(() => expect(aoSair).toHaveBeenCalledOnce());
    const loja = await abrir();
    s.falhar("PUT /api/plano/a/tarefas", sairDaSessao);
    expect(await loja.marcar("x")).toMatchObject({ falha: { codigo: "sem_sessao" } });
    expect([loja.ler().situacao, loja.ler().marcas]).toEqual(["pronto", []]);
    s.falhar("GET /api/editais", sairDaSessao);
    loja.atualizar();
    await new Promise((pronto) => setTimeout(pronto, 20));
    expect(aoSair).toHaveBeenCalledOnce();
  });
  it("a pessoa saiu em outra aba: a tela esvazia na hora, e resposta atrasada não traz nada de volta", async () => {
    s.por("a");
    const loja = await abrir();
    let responder = () => {};
    const chegou = new Promise<void>((pronto) => (responder = pronto));
    const atrasado = await (await fetch("/api/editais", { method: "GET" } as RequestInit)).json();
    s.falhar("GET /api/editais", async () => (await chegou, Response.json(atrasado)));
    loja.atualizar();
    loja.sair();
    expect(aoSair).toHaveBeenCalledOnce();
    expect(loja.ler()).toMatchObject({ situacao: "carregando", aberto: null, lista: [] });
    responder();
    await new Promise((pronto) => setTimeout(pronto, 20));
    expect(loja.ler()).toMatchObject({ situacao: "carregando", aberto: null, lista: [] });
  });
  it("entrou em outra aba: a mesma pessoa não perde nada, e com outra a tela esvazia", async () => {
    s.por("a");
    const loja = await abrir();
    const antes = loja.ler();
    loja.conferirConta();
    await new Promise((pronto) => setTimeout(pronto, 20));
    expect(loja.ler()).toBe(antes);
    s.trocarConta("bia");
    loja.conferirConta();
    await vi.waitFor(() => expect(aoSair).toHaveBeenCalledOnce());
    expect(loja.ler()).toMatchObject({ aberto: null, lista: [] });
  });
  it("sem o aviso entre abas, a conta trocada é percebida no próximo pedido", async () => {
    s.por("a");
    const loja = await abrir();
    s.trocarConta("bia");
    loja.atualizar();
    await vi.waitFor(() => expect(aoSair).toHaveBeenCalledOnce());
    expect(loja.ler().aberto).toBeNull();
  });
  it("rede caída: ao abrir, dá para tentar de novo; depois de salvar, não grava duas vezes", async () => {
    s.por("a");
    const caiu = () => Promise.reject(new TypeError("Failed to fetch"));
    s.falhar("GET /api/plano/a", caiu);
    const loja = await abrir();
    expect(loja.ler()).toMatchObject({ situacao: "erro", falha: { codigo: "sem_internet" } });
    loja.tentarDeNovo();
    await vi.waitFor(() => expect(loja.ler().situacao).toBe("pronto"));
    // Gravou, e só o plano novo não veio.
    s.falhar("GET /api/plano/a", caiu);
    expect(await loja.responder("a", { minutosPorDia: horas(60) }, vistas(loja))).toEqual({ ok: true });
    expect(loja.ler().situacao).toBe("erro");
    loja.tentarDeNovo();
    await vi.waitFor(() => expect(loja.ler().situacao).toBe("pronto"));
    expect(vistas(loja).minutosPorDia.seg).toBe(60);
    // A resposta se perdeu, mas gravou: repetir não é conflito.
    const visto = vistas(loja);
    s.falhar("PUT /api/editais/a", () => (s.mudarFora("a", (d) => ({ ...d, minutosPorDia: horas(120) })), caiu()));
    expect(await loja.responder("a", { minutosPorDia: horas(120) }, visto)).toMatchObject({ falha: { codigo: "sem_internet" } });
    expect(await loja.responder("a", { minutosPorDia: horas(120) }, visto)).toEqual({ ok: true });
  });
  it("apagar o aberto abre outro, e apagar o último deixa a conta vazia", async () => {
    s.por("b");
    s.por("a");
    lembrado = "a";
    const loja = await abrir();
    expect(await loja.apagar("a")).toEqual({ ok: true });
    expect(loja.ler().aberto?.id).toBe("b");
    await loja.apagar("b");
    expect(loja.ler()).toMatchObject({ aberto: null, lista: [], situacao: "pronto" });
  });
});
