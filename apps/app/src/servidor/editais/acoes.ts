import "server-only";
import { editais, paginas, progresso, type Transacao } from "@edital/banco";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { gerar, marcar, marcarAntigas } from "../../dados/plano/acompanhar";
import { montarPlano } from "../../dados/plano/tela";
import { separarTextos, type RespostaDoPlano } from "../../dados/plano/transporte";
import { ErroDaConta } from "../conta/erros";
import { vazia } from "../conta/rota";
import { comContaLogada, fixarSessao, type Conta } from "../conta/sessao";
import { acompanhamentoDe, diaDeHoje, hojeDe, paraLinha, type Edital, type LinhaDeProgresso } from "./acompanhar";
import { diaNoFuso, FUSO_PADRAO } from "./dia";
import { comPartes } from "./entrega";
import { ErroDosEditais } from "./erros";
import { lerDados, lerGuardados, paraGuardar, paraOMotor, type DadosDoEdital, type Problema } from "./formato";
import { apagarPdfs, EM_LEITURA, travarConta } from "./leitura";
import { LIMITES } from "./limites";
import { rota } from "./rota";
import { calculos, emPartes, type Quem } from "./vez";

/** A RLS já esconde o que é dos outros. O filtro por dono é a segunda barreira. */
const doDono = (conta: Conta, id: string) => and(eq(editais.id, id), eq(editais.usuarioId, conta.id));

async function lerEdital(tx: Transacao, conta: Conta, id: string) {
  const [linha] = await tx.select().from(editais).where(doDono(conta, id));
  if (!linha) throw new ErroDosEditais("nao_encontrado");
  return {
    ...linha,
    dados: linha.dados === null ? null : lerGuardados(linha.dados),
    dadosAntes: linha.dadosAntes === null ? null : lerGuardados(linha.dadosAntes),
  };
}

/** Na ordem em que as tarefas foram feitas. */
const lerProgresso = (tx: Transacao, conta: Conta, id: string): Promise<LinhaDeProgresso[]> =>
  tx.select().from(progresso).where(and(eq(progresso.editalId, id), eq(progresso.usuarioId, conta.id))).orderBy(asc(progresso.feitaEm), asc(progresso.tarefa));

type Lido = Awaited<ReturnType<typeof lerEdital>>;
const comDados = (e: Lido): e is Lido & Edital => e.dados !== null;

const invalidos = (problemas: Problema[]) => new ErroDaConta("dados_invalidos", { problemas });
function validar<T>(formato: z.ZodType<T>, corpo: unknown): T {
  const lido = formato.safeParse(corpo);
  if (lido.success) return lido.data;
  throw invalidos(lido.error.issues.map((i) => ({ caminho: i.path.join("."), motivo: i.code })));
}
function validarDados(bruto: unknown, inicio: string | null): DadosDoEdital {
  const lido = lerDados(bruto, inicio);
  if ("dados" in lido) return lido.dados;
  throw invalidos(lido.problemas.map((p) => ({ ...p, caminho: p.caminho ? `dados.${p.caminho}` : "dados" })));
}

/* /api/editais */

export const listar = rota("leitura", { limite: "ler" }, () =>
  comContaLogada(async (tx, conta) => {
    const lista = await tx
      .select({
        id: editais.id,
        situacao: editais.situacao,
        falha: editais.falha,
        versao: editais.versao,
        inicio: editais.inicio,
        criadoEm: editais.criadoEm,
        orgao: sql<string | null>`${editais.dados} #>> '{orgao,valor}'`,
        cargo: sql<string | null>`${editais.dados} #>> '{cargo,nome,valor}'`,
        prova: sql<string | null>`${editais.dados} #>> '{prova,data,valor}'`,
      })
      .from(editais)
      .where(eq(editais.usuarioId, conta.id))
      .orderBy(desc(editais.criadoEm), asc(editais.id));
    // `conta` deixa a tela perceber que outra pessoa entrou neste navegador.
    return NextResponse.json({ conta: conta.id, editais: lista });
  }),
);

const criacao = z.strictObject({ dados: z.unknown() });
export const criar = rota("escrita", { limite: "gravar", corpo: LIMITES.corpoDosDados }, async ({ corpo }) => {
  const dados = validarDados(validar(criacao, corpo).dados, null);
  return comContaLogada(async (tx, conta) => {
    await travarConta(tx, conta);
    const [total] = await tx.select({ n: count() }).from(editais).where(eq(editais.usuarioId, conta.id));
    if ((total?.n ?? 0) >= LIMITES.editais) throw new ErroDosEditais("limite_atingido");
    const [novo] = await tx
      .insert(editais)
      .values({ usuarioId: conta.id, situacao: "pronto", dados: paraGuardar(dados), versao: 1 })
      .returning({ id: editais.id, versao: editais.versao });
    return NextResponse.json(novo, { status: 201 });
  });
});

/* /api/editais/[id] */

export const ver = rota("leitura", { limite: "ler" }, ({ id }) =>
  comContaLogada(async (tx, conta) => {
    const { situacao, versao, inicio, dados } = await lerEdital(tx, conta, id);
    return NextResponse.json({ id, situacao, versao, inicio, dados });
  }),
);

const edicao = z.strictObject({ versao: z.int().min(0), dados: z.unknown() });
export const editar = rota("escrita", { limite: "gravar", corpo: LIMITES.corpoDosDados }, async ({ id, corpo }) => {
  const { versao, dados: brutos } = validar(edicao, corpo);
  return comContaLogada(async (tx, conta) => {
    const guardado = await lerEdital(tx, conta, id);
    if (EM_LEITURA.some((s) => s === guardado.situacao)) throw new ErroDosEditais("leitura_em_andamento");
    if (guardado.versao !== versao) throw new ErroDosEditais("versao_antiga", { versao: guardado.versao });
    const dados = validarDados(brutos, guardado.inicio);

    let mudanca = {};
    if (comDados(guardado) && guardado.inicio !== null) {
      const hoje = hojeDe({ ...guardado, dados }, []);
      const mudouOPlano = JSON.stringify(paraOMotor(dados)) !== JSON.stringify(paraOMotor(guardado.dados));
      // Só a primeira mudança do dia: a tela compara o plano de agora com o de antes dela.
      if (mudouOPlano && guardado.mudouEm !== hoje) mudanca = { dadosAntes: sql`${editais.dados}`, mudouEm: hoje };
    }
    // A versão vai na condição: se outro aparelho gravou depois da leitura acima, nada muda aqui.
    const [novo] = await tx
      .update(editais)
      .set({ ...mudanca, dados: paraGuardar(dados), versao: versao + 1 })
      .where(and(doDono(conta, id), eq(editais.versao, versao)))
      .returning({ versao: editais.versao });
    if (!novo) throw new ErroDosEditais("versao_antiga", { versao: (await lerEdital(tx, conta, id)).versao });
    return NextResponse.json({ id, versao: novo.versao });
  });
});

/** Também cancela a leitura: o worker percebe que o edital sumiu e para. */
export const apagar = rota("escrita", { limite: "gravar" }, async ({ conta, id }) => {
  const apagados = await comContaLogada((tx) => tx.delete(editais).where(doDono(conta, id)).returning({ id: editais.id }));
  if (!apagados.length) throw new ErroDosEditais("nao_encontrado");
  // O id como o banco escreve, que é o nome do arquivo. O do endereço pode vir de outra forma.
  await apagarPdfs(apagados.map((e) => e.id));
  for (const e of apagados) calculos().prontos.esquecer(conta.id, e.id);
  return vazia(204);
});

/* /api/plano/[id] */

/**
 * Tudo que muda o plano, lido sem trazer os dados: a versão do edital, o começo, o dia de hoje e o que foi feito. Duas
 * leituras com a mesma chave têm o mesmo plano.
 */
async function lerChave(tx: Transacao, conta: Conta, id: string): Promise<string> {
  const [edital] = await tx
    .select({ versao: editais.versao, inicio: editais.inicio, mudouEm: editais.mudouEm, fuso: sql<string | null>`${editais.dados} ->> 'fuso'` })
    .from(editais)
    .where(doDono(conta, id));
  if (!edital) throw new ErroDosEditais("nao_encontrado");
  const [feito] = await tx
    .select({
      ultimo: sql<string | null>`max(${progresso.data})::text`,
      marca: sql<string | null>`md5(string_agg(${progresso.tarefa} || ' ' || ${progresso.feitaEm}::text, ',' order by ${progresso.feitaEm}, ${progresso.tarefa}))`,
    })
    .from(progresso)
    .where(and(eq(progresso.editalId, id), eq(progresso.usuarioId, conta.id)));
  const { versao, inicio, mudouEm, fuso } = edital;
  return JSON.stringify([versao, inicio, diaDeHoje(fuso ?? FUSO_PADRAO, [inicio, mudouEm, feito?.ultimo ?? null]), feito?.marca]);
}
const lerTudo = async (tx: Transacao, conta: Conta, id: string) => [await lerEdital(tx, conta, id), await lerProgresso(tx, conta, id)] as const;

const responderJson = (corpo: Uint8Array) => new NextResponse(corpo as Uint8Array<ArrayBuffer>, { headers: { "Content-Type": "application/json" } });
const pronto = (conta: Conta, id: string, chave: string) => {
  const corpo = calculos().prontos.ler(conta.id, id, chave);
  return corpo && responderJson(corpo);
};

/**
 * Só dentro da vez da conta: assim nenhuma tarefa é marcada entre a leitura da chave e a dos dados. O motor roda fora
 * da transação, para não prender uma conexão enquanto calcula.
 */
async function responderPlano(conta: Conta, id: string, quem: Quem): Promise<NextResponse> {
  const chave = await comContaLogada((tx) => lerChave(tx, conta, id));
  const guardado = pronto(conta, id, chave);
  if (guardado) return guardado;
  const [e, feito] = await comContaLogada((tx) => lerTudo(tx, conta, id));
  const corpo = await emPartes(quem, async (parte) => {
    const resposta: RespostaDoPlano = { versao: e.versao, hoje: diaNoFuso(FUSO_PADRAO), inicio: e.inicio, plano: null, feitas: feito.map((p) => p.tarefa) };
    if (comDados(e)) {
      const a = await parte(() => acompanhamentoDe(e, feito));
      // montarPlano pede estes dois de novo, e `gerar` lembra deles.
      const { antes } = a;
      if (antes) await parte(() => gerar(antes));
      await parte(() => gerar(a));
      Object.assign(resposta, { hoje: a.hoje, plano: await parte(() => montarPlano(a)) });
    }
    return parte(() => new TextEncoder().encode(JSON.stringify(separarTextos(resposta))));
  });
  calculos().prontos.guardar(conta.id, id, chave, corpo);
  return responderJson(corpo);
}
/** Um cálculo por vez em cada conta. */
const naVez = <T>({ conta, sinal }: { conta: Conta; sinal: AbortSignal }, fn: (quem: Quem) => Promise<T>) => {
  const quem = { conta: conta.id, sinal };
  return calculos().daConta(conta.id, quem, () => fn(quem));
};

export const verPlano = rota("leitura", { limite: "calcular" }, async ({ conta, id, sinal }) => {
  const chave = await comContaLogada((tx) => lerChave(tx, conta, id));
  return pronto(conta, id, chave) ?? naVez({ conta, sinal }, (quem) => responderPlano(conta, id, quem));
});

/** Montar de novo não muda o dia em que o plano começou. */
export const montar = rota("escrita", { limite: "calcular" }, ({ conta, id, sinal }) =>
  naVez({ conta, sinal }, async (quem) => {
    await comContaLogada(async (tx) => {
      const lido = await lerEdital(tx, conta, id);
      if (!comDados(lido) || !paraOMotor(lido.dados)) throw new ErroDosEditais("plano_incompleto");
      const inicio = sql<string>`coalesce(${editais.inicio}, ${diaNoFuso(lido.dados.fuso)}::date)`;
      const montado = await tx.update(editais).set({ inicio }).where(doDono(conta, id)).returning({ id: editais.id });
      if (!montado.length) throw new ErroDosEditais("nao_encontrado");
    });
    return responderPlano(conta, id, quem);
  }),
);

/* /api/plano/[id]/tarefas */

/** O id como o motor escreve, com os ids de matéria e de assunto que formato.ts aceita. */
const idDaTarefa = z.string().max(300).regex(/^(?:(?:estudo|revisao):[mt]|geral:m):[A-Za-z0-9][\w.-]{0,99}:r?[1-9]\d{0,5}$/);
const marcacao = z.strictObject({
  /** `marcar`: feita hoje. `marcar_antigas`: feita no dia em que estava, que já passou. */
  acao: z.enum(["marcar", "marcar_antigas", "desmarcar"]),
  tarefas: z.array(idDaTarefa).min(1).max(LIMITES.tarefasPorPedido),
});

/**
 * Repetir o pedido dá o mesmo resultado. Cada tarefa é uma linha, com a tarefa na chave: dois aparelhos ao mesmo tempo
 * não se sobrescrevem nem contam duas vezes. Minutos, dia e fim do assunto vêm do plano, e não do pedido.
 */
export const anotar = rota("escrita", { limite: "calcular", corpo: 64 * 1024 }, ({ conta, id, corpo, sinal }) => {
  const { acao, tarefas } = validar(marcacao, corpo);
  return naVez({ conta, sinal }, async (quem) => {
    if (acao === "desmarcar") {
      await comContaLogada(async (tx) => {
        await lerEdital(tx, conta, id);
        await tx.delete(progresso).where(and(eq(progresso.editalId, id), eq(progresso.usuarioId, conta.id), inArray(progresso.tarefa, tarefas)));
      });
    } else await marcarTarefas(conta, id, acao, tarefas, quem);
    return responderPlano(conta, id, quem);
  });
});

async function marcarTarefas(conta: Conta, id: string, acao: "marcar" | "marcar_antigas", tarefas: string[], quem: Quem): Promise<void> {
  const [edital, feito] = await comContaLogada((tx) => lerTudo(tx, conta, id));
  const jaFeitas = new Set(feito.map((p) => p.tarefa));
  const faltam = [...new Set(tarefas)].filter((t) => !jaFeitas.has(t));
  if (!faltam.length) return;
  if (!comDados(edital) || edital.inicio === null) throw new ErroDosEditais("plano_incompleto");
  const novas = await emPartes(quem, async (parte) => {
    const antes = await parte(() => acompanhamentoDe(edital, feito));
    const depois = await parte(() => (acao === "marcar" ? marcar(antes, faltam) : marcarAntigas(antes, faltam)));
    return depois.registros.slice(antes.registros.length).map(paraLinha);
  });
  if (novas.length !== faltam.length) throw new ErroDosEditais("tarefa_fora_do_plano");

  await comContaLogada(async (tx) => {
    const [total] = await tx.select({ n: count() }).from(progresso).where(eq(progresso.usuarioId, conta.id));
    // Dois servidores no ar, na troca de versão, podem passar um pouco daqui. O teto do motor, bem maior, continua longe.
    if ((total?.n ?? 0) + novas.length > LIMITES.progresso) throw new ErroDosEditais("limite_atingido");
    await tx.insert(progresso).values(novas.map((n) => ({ ...n, editalId: id, usuarioId: conta.id }))).onConflictDoNothing();
  });
}

/* /api/conta/exportar */

/**
 * Tudo que a pessoa pode levar (LGPD), como pedaços de um JSON. Ficam fora só os hashes de senha e de sessão, que não servem para ela. Cada
 * edital é lido inteiro em uma transação própria, que já acabou quando o pedaço sai: quem baixa devagar não segura o banco. O edital apagado no
 * meio do caminho fica de fora.
 */
async function* tudoDaConta(ler: typeof comContaLogada): AsyncGenerator<string, void> {
  const { conta, ids } = await ler(async (tx, { id, email }) => {
    const { rows } = await tx.execute<{ criada_em: string }>(sql`select criada_em from edital.contas where id = ${id}`);
    const lista = await tx.select({ id: editais.id }).from(editais).where(eq(editais.usuarioId, id)).orderBy(asc(editais.criadoEm), asc(editais.id));
    return { conta: { email, criadaEm: new Date(rows[0]?.criada_em ?? NaN) }, ids: lista.map((e) => e.id) };
  });
  yield `{"geradoEm":${JSON.stringify(new Date())},"conta":${JSON.stringify(conta)},"editais":[`;
  let separador = "";
  for (const id of ids) {
    const lido = await ler(async (tx, dona) => {
      const [edital] = await tx.select().from(editais).where(doDono(dona, id));
      if (!edital) return undefined;
      const lidas = await tx
        .select({ numero: paginas.numero, origem: paginas.origem, texto: paginas.texto })
        .from(paginas)
        .where(and(eq(paginas.editalId, id), eq(paginas.usuarioId, dona.id)))
        .orderBy(asc(paginas.numero));
      return { edital: { ...edital, progresso: await lerProgresso(tx, dona, id) }, lidas };
    });
    if (!lido) continue;
    // Uma página por vez: o texto de um edital vira JSON aos poucos.
    yield `${separador}${JSON.stringify(lido.edital).slice(0, -1)},"paginas":[`;
    for (const [i, pagina] of lido.lidas.entries()) yield `${i ? "," : ""}${JSON.stringify(pagina)}`;
    yield "]}";
    separador = ",";
  }
  yield "]}";
}

export const exportar = rota("leitura", { limite: "exportar", emPartes: true }, async ({ conta, pedido }) =>
  comPartes(conta.id, pedido, { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="meus-dados.json"' }, tudoDaConta(await fixarSessao())),
);
