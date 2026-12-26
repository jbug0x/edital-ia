import "server-only";
import { editais, progresso, type Transacao } from "@edital/banco";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { marcar, marcarAntigas } from "../../dados/plano/acompanhar";
import { montarPlano } from "../../dados/plano/tela";
import type { Plano } from "../../dados/tipos";
import { ErroDaConta } from "../conta/erros";
import { vazia } from "../conta/rota";
import { comContaLogada, type Conta } from "../conta/sessao";
import { acompanhamentoDe, hojeDe, paraLinha, type Edital, type LinhaDeProgresso } from "./acompanhar";
import { diaNoFuso, FUSO_PADRAO } from "./dia";
import { ErroDosEditais } from "./erros";
import { lerDados, lerGuardados, paraGuardar, paraOMotor, type DadosDoEdital, type Problema } from "./formato";
import { LIMITES } from "./limites";
import { rota } from "./rota";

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

export const listar = rota("leitura", {}, () =>
  comContaLogada(async (tx, conta) => {
    const lista = await tx
      .select({
        id: editais.id,
        situacao: editais.situacao,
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
    return NextResponse.json({ editais: lista });
  }),
);

const criacao = z.strictObject({ dados: z.unknown() });
export const criar = rota("escrita", { limite: "gravar", corpo: LIMITES.corpoDosDados }, async ({ corpo }) => {
  const dados = validarDados(validar(criacao, corpo).dados, null);
  return comContaLogada(async (tx, conta) => {
    // Um por vez em cada conta, para dois pedidos juntos não passarem do limite.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${conta.id}, 1))`);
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

export const ver = rota("leitura", {}, ({ id }) =>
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

export const apagar = rota("escrita", { limite: "gravar" }, ({ id }) =>
  comContaLogada(async (tx, conta) => {
    const apagados = await tx.delete(editais).where(doDono(conta, id)).returning({ id: editais.id });
    if (!apagados.length) throw new ErroDosEditais("nao_encontrado");
    return vazia(204);
  }),
);

/* /api/plano/[id] */

/** `plano` é o que as telas leem. Nulo até a pessoa montar, ou se faltar a data ou as matérias. */
export type RespostaDoPlano = { versao: number; hoje: string; inicio: string | null; plano: Plano | null; feitas: string[] };

/** O motor roda fora da transação, para não prender uma conexão enquanto calcula. */
function responderPlano(e: Lido, feito: LinhaDeProgresso[]): NextResponse {
  const base = { versao: e.versao, inicio: e.inicio, feitas: feito.map((p) => p.tarefa) };
  if (!comDados(e)) return NextResponse.json({ ...base, hoje: diaNoFuso(FUSO_PADRAO), plano: null } satisfies RespostaDoPlano);
  const a = acompanhamentoDe(e, feito);
  return NextResponse.json({ ...base, hoje: a.hoje, plano: montarPlano(a) } satisfies RespostaDoPlano);
}
const lerTudo = (id: string) =>
  comContaLogada(async (tx, conta) => [await lerEdital(tx, conta, id), await lerProgresso(tx, conta, id)] as const);

export const verPlano = rota("leitura", { limite: "calcular" }, async ({ id }) => responderPlano(...(await lerTudo(id))));

/** Montar de novo não muda o dia em que o plano começou. */
export const montar = rota("escrita", { limite: "calcular" }, async ({ id }) => {
  const [edital, feito] = await comContaLogada(async (tx, conta) => {
    const lido = await lerEdital(tx, conta, id);
    if (!comDados(lido) || !paraOMotor(lido.dados)) throw new ErroDosEditais("plano_incompleto");
    const inicio = sql<string>`coalesce(${editais.inicio}, ${diaNoFuso(lido.dados.fuso)}::date)`;
    const [montado] = await tx.update(editais).set({ inicio }).where(doDono(conta, id)).returning({ inicio: editais.inicio });
    if (!montado) throw new ErroDosEditais("nao_encontrado");
    return [{ ...lido, ...montado }, await lerProgresso(tx, conta, id)] as const;
  });
  return responderPlano(edital, feito);
});

/* /api/plano/[id]/tarefas */

const marcacao = z.strictObject({
  /** `marcar`: feita hoje. `marcar_antigas`: feita no dia em que estava, que já passou. */
  acao: z.enum(["marcar", "marcar_antigas", "desmarcar"]),
  tarefas: z.array(z.string().min(1).max(300)).min(1).max(LIMITES.tarefasPorPedido),
});

/**
 * Repetir o pedido dá o mesmo resultado. Cada tarefa é uma linha, com a tarefa na chave: dois aparelhos ao mesmo tempo
 * não se sobrescrevem nem contam duas vezes. Minutos, dia e fim do assunto vêm do plano, e não do pedido.
 */
export const anotar = rota("escrita", { limite: "calcular", corpo: 64 * 1024 }, async ({ id, corpo }) => {
  const { acao, tarefas } = validar(marcacao, corpo);
  if (acao === "desmarcar") {
    await comContaLogada(async (tx, conta) => {
      await lerEdital(tx, conta, id);
      await tx.delete(progresso).where(and(eq(progresso.editalId, id), eq(progresso.usuarioId, conta.id), inArray(progresso.tarefa, tarefas)));
    });
    return responderPlano(...(await lerTudo(id)));
  }

  const [edital, feito] = await lerTudo(id);
  const jaFeitas = new Set(feito.map((p) => p.tarefa));
  const faltam = [...new Set(tarefas)].filter((t) => !jaFeitas.has(t));
  if (!faltam.length) return responderPlano(edital, feito);
  if (!comDados(edital) || edital.inicio === null) throw new ErroDosEditais("plano_incompleto");
  const antes = acompanhamentoDe(edital, feito);
  const depois = acao === "marcar" ? marcar(antes, faltam) : marcarAntigas(antes, faltam);
  const novas = depois.registros.slice(antes.registros.length).map(paraLinha);
  if (novas.length !== faltam.length) throw new ErroDosEditais("tarefa_fora_do_plano");

  await comContaLogada(async (tx, conta) => {
    const [total] = await tx.select({ n: count() }).from(progresso).where(eq(progresso.usuarioId, conta.id));
    // Pedidos simultâneos podem passar um pouco daqui. O teto do motor, bem maior, continua longe.
    if ((total?.n ?? 0) + novas.length > LIMITES.progresso) throw new ErroDosEditais("limite_atingido");
    await tx.insert(progresso).values(novas.map((n) => ({ ...n, editalId: id, usuarioId: conta.id }))).onConflictDoNothing();
  });
  return responderPlano(...(await lerTudo(id)));
});

/* /api/conta/exportar */

/** Tudo que a pessoa pode levar (LGPD). Ficam fora só os hashes de senha e de sessão, que não servem para ela. */
export const exportar = rota("leitura", { limite: "exportar" }, () =>
  comContaLogada(async (tx, conta) => {
    const { rows } = await tx.execute<{ criada_em: string }>(sql`select criada_em from edital.contas where id = ${conta.id}`);
    const guardados = await tx.select().from(editais).where(eq(editais.usuarioId, conta.id)).orderBy(asc(editais.criadoEm));
    const feitos = await tx.select().from(progresso).where(eq(progresso.usuarioId, conta.id)).orderBy(asc(progresso.feitaEm), asc(progresso.tarefa));
    return NextResponse.json(
      {
        geradoEm: new Date().toISOString(),
        conta: { email: conta.email, criadaEm: new Date(rows[0]?.criada_em ?? NaN) },
        editais: guardados.map((e) => ({ ...e, progresso: feitos.filter((p) => p.editalId === e.id) })),
      },
      { headers: { "Content-Disposition": 'attachment; filename="meus-dados.json"' } },
    );
  }),
);
