import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LIMITES as DO_MOTOR } from "@edital/cronograma";
import { montarPlano } from "../plano/tela";
import { separarTextos } from "../plano/transporte";
import { enviarPdf } from "../../lib/leitura";
import { LIMITES } from "../../lib/limites";
import { acompanhamentoDe, type LinhaDeProgresso } from "../../servidor/editais/acompanhar";
import { dadosDeTeste } from "../../servidor/editais/exemplo-de-teste";
import { lerDados, type DadosDoEdital } from "../../servidor/editais/formato";
import { LIMITES as DO_SERVIDOR } from "../../servidor/editais/limites";
import type { MateriaConferida } from "../tipos";
import { comRespostas, lerEdital, lerRespostas, novosDados } from "./formato";
import { juntar } from "./juntar";
import { comMarcas, criarLoja } from "./loja";

vi.mock("../../lib/leitura", async (original) => ({ ...(await original<typeof import("../../lib/leitura")>()), enviarPdf: vi.fn() }));

const HOJE = "2027-01-12";

/** Um servidor de mentira, com as regras do contrato que importam para a loja. */
function servidor() {
  const editais = new Map<string, { versao: number; dados: DadosDoEdital | null; inicio: string | null; feitas: string[]; situacao?: string }>();
  const pedidos: string[] = [];
  let dona = "ana";
  const falhas = new Map<string, () => Response | Promise<Response>>();
  const erro = (codigo: string, status: number) => Response.json({ erro: codigo }, { status });
  const plano = (id: string) => {
    const e = editais.get(id);
    if (!e) return erro("nao_encontrado", 404);
    if (!e.dados) return Response.json(separarTextos({ versao: 0, hoje: HOJE, inicio: null, plano: null, feitas: [] }));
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
      return Response.json({ conta: dona, editais: [...editais].map(([um, e]) => ({
          id: um, versao: e.versao, situacao: e.situacao ?? "pronto", falha: null, criadoEm: "2026-12-30T17:20:00Z",
          inicio: e.inicio, orgao: e.dados?.orgao.valor ?? null, cargo: e.dados?.cargo?.nome.valor ?? null, prova: e.dados?.prova.data.valor ?? null,
        })) });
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
    /** Um PDF de que ninguém passou os dados. */
    porPdf: (id: string, situacao: string) => editais.set(id, { versao: 0, dados: null, inicio: null, feitas: [], situacao }),
    por: (id: string, dados = dadosDeTeste(), inicio: string | null = HOJE) => editais.set(id, { versao: 1, dados, inicio, feitas: [] }),
    /** Outra pessoa entrou neste navegador. */
    trocarConta: (quem: string) => void (dona = quem),
    /** Outro aparelho gravou. */
    mudarFora(id: string, mudar: (d: DadosDoEdital) => DadosDoEdital) {
      const e = editais.get(id);
      if (e?.dados) Object.assign(e, { dados: mudar(e.dados), versao: e.versao + 1 });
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
    expect(s.editais.get("a")?.dados?.materias.map((m) => m.nome.valor)).toEqual(["Um", "Dois", "Matéria 2"]);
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
    expect(s.editais.get("a")?.dados?.minutosPorDia.seg).toBe(90);
    expect(vistas(loja).minutosPorDia.seg, "a tela já tem a de lá").toBe(90);
    expect(await loja.responder("a", { minutosPorDia: horas(60) }, vistas(loja))).toEqual({ ok: true });
    expect(s.editais.get("a")?.dados?.minutosPorDia.seg).toBe(60);
  });
  it("o que foi atualizado enquanto a pessoa digitava também é conflito", async () => {
    s.por("a");
    const loja = await abrir();
    const visto = vistas(loja);
    s.mudarFora("a", (d) => ({ ...d, minutosPorDia: horas(90) }));
    loja.atualizar();
    await vi.waitFor(() => expect(vistas(loja).minutosPorDia.seg).toBe(90));
    expect(await loja.responder("a", { minutosPorDia: horas(60) }, visto)).toMatchObject({ falha: { codigo: "versao_antiga" } });
    expect(s.editais.get("a")?.dados?.minutosPorDia.seg).toBe(90);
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
  it("PDF sem dados não abre sozinho, e passar os dados usa o mesmo edital", async () => {
    s.porPdf("pdf", "pronto");
    const loja = await abrir();
    expect(loja.ler()).toMatchObject({ situacao: "pronto", aberto: null, lista: [{ id: "pdf", versao: 0 }] });
    expect(await loja.preencher("pdf", "Cargo", null)).toEqual({ ok: true });
    expect(s.pedidos).not.toContain("POST /api/editais");
    expect([s.editais.size, loja.ler().aberto?.id, loja.ler().lista[0]?.versao]).toEqual([1, "pdf", 1]);
    // Outra aba, com a tela de antes, não apaga o que já foi digitado.
    expect(await loja.preencher("pdf", "Outro cargo", null)).toMatchObject({ ok: false, falha: { codigo: "versao_antiga" } });
    expect(s.editais.get("pdf")?.dados?.cargo?.nome.valor).toBe("Cargo");
  });
  it("quem tem um plano continua nele enquanto outro PDF é lido", async () => {
    s.porPdf("pdf", "processando");
    s.por("a");
    lembrado = "pdf";
    expect((await abrir()).ler().aberto?.id).toBe("a");
  });
});

describe("envio do PDF", () => {
  const LIMITES_DO_PDF = { megabytes: 1, paginas: 300, escaneadas: 40, porDia: 5 };
  const pdf = (texto = "%PDF-1.7 teste", nome = "edital.pdf") => new File([texto], nome);
  /** O envio espera aqui até o teste responder por ele. */
  let responder: ((resposta: Awaited<ReturnType<typeof enviarPdf>>) => void) | undefined;
  beforeEach(() => {
    responder = undefined;
    vi.mocked(enviarPdf).mockReset().mockImplementation((_arquivo, { aoAndar }) => new Promise((ok) => {
      aoAndar(3, false);
      responder = ok;
    }));
  });
  const chegar = () => vi.waitFor(() => expect(responder).toBeDefined());
  const falha = (codigo: "sem_internet" | "envios_demais", esperarS = 0) => ({ ok: false as const, falha: { codigo, campos: {}, esperarS } });

  it("recusa aqui mesmo o que não é PDF ou é grande, sem pedir nada", async () => {
    const loja = await abrir();
    const antes = s.pedidos.length;
    for (const [arquivo, codigo] of [[pdf("PK", "edital.docx"), "nao_e_pdf"], [pdf("PK disfarçado"), "nao_e_pdf"], [pdf("%PDF-".padEnd(1024 * 1024 + 1)), "grande_demais"]] as const) {
      expect(await loja.enviar(arquivo, LIMITES_DO_PDF)).toBeNull();
      expect(loja.ler().envio).toMatchObject({ situacao: "falhou", falha: { codigo } });
    }
    expect(s.pedidos.length).toBe(antes);
    expect(enviarPdf).not.toHaveBeenCalled();
  });
  it("mostra o andamento e devolve o id, com a leitura já na lista", async () => {
    const loja = await abrir();
    const enviando = loja.enviar(pdf(), LIMITES_DO_PDF);
    await chegar();
    expect(loja.ler().envio).toEqual({ situacao: "enviando", enviados: 3, total: 14, inteiro: false });
    expect(await loja.enviar(pdf(), LIMITES_DO_PDF), "um por vez").toBeNull();
    s.porPdf("novo", "recebido");
    responder?.({ ok: true, dados: { id: "novo" } });
    expect(await enviando).toBe("novo");
    expect(loja.ler()).toMatchObject({ envio: { situacao: "parado" }, lista: [{ id: "novo" }] });
  });
  it("só a resposta se perdeu: a leitura que começou vale", async () => {
    const loja = await abrir();
    const enviando = loja.enviar(pdf(), LIMITES_DO_PDF);
    await chegar();
    s.porPdf("novo", "recebido");
    responder?.(falha("sem_internet"));
    expect(await enviando).toBe("novo");
    expect(loja.ler().envio.situacao).toBe("parado");
  });
  it("diz por que não deu, e com outra leitura andando nem começa", async () => {
    const loja = await abrir();
    const enviando = loja.enviar(pdf(), LIMITES_DO_PDF);
    await chegar();
    responder?.(falha("envios_demais", 7200));
    expect(await enviando).toBeNull();
    expect(loja.ler().envio).toEqual({ situacao: "falhou", falha: { codigo: "envios_demais", campos: {}, esperarS: 7200 } });
    s.porPdf("de-outra-aba", "processando");
    expect(await loja.enviar(pdf(), LIMITES_DO_PDF)).toBeNull();
    expect(loja.ler().envio).toMatchObject({ falha: { codigo: "leitura_em_andamento" } });
    expect(enviarPdf).toHaveBeenCalledOnce();
  });
  it("cancelar para o envio, e a resposta atrasada não muda a tela; sair também para", async () => {
    const loja = await abrir();
    const enviando = loja.enviar(pdf(), LIMITES_DO_PDF);
    await chegar();
    loja.cancelarEnvio();
    expect(vi.mocked(enviarPdf).mock.calls[0]?.[1].sinal.aborted).toBe(true);
    responder?.(falha("sem_internet"));
    expect(await enviando).toBeNull();
    expect(loja.ler().envio).toEqual({ situacao: "parado" });
    void loja.enviar(pdf(), LIMITES_DO_PDF);
    await vi.waitFor(() => expect(enviarPdf).toHaveBeenCalledTimes(2));
    loja.sair();
    expect(vi.mocked(enviarPdf).mock.calls[1]?.[1].sinal.aborted).toBe(true);
  });
});
