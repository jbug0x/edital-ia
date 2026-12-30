import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  abrirSessao, confirmarCadastro, contaDaSessao, contaParaEntrar, devolverTentativa, excluirConta, fecharSessao, lerLink, limparContas,
  novaEntrada, novoToken, pedirCadastro, pedirRedefinicao, redefinirSenha, senhaDaSessao, tentar, trocarSenha,
} from "../src/contas.ts";
import { comUsuario, ContaInexistente, criarBanco, editais } from "../src/index.ts";
import { abrirPool, codigoDe, comContexto, desfazendo, SEM_PERMISSAO, url } from "./ajudas.ts";

const admin = abrirPool("URL_BANCO_ADMIN");
const app = abrirPool("URL_BANCO_APP");
const worker = abrirPool("URL_BANCO_WORKER");
const { db, encerrar } = criarBanco(url("URL_BANCO_APP"));
/** Outro processo do site: outro pool, sem nada em comum além do banco. */
const outro = criarBanco(url("URL_BANCO_APP"));
const doWorker = criarBanco(url("URL_BANCO_WORKER"));

const DOMINIO = "@contas.exemplo.test";
const novoEmail = () => `${randomBytes(6).toString("hex")}${DOMINIO}`;
const SEM = { sessao: undefined, aparelho: undefined };
const TABELAS = ["contas", "sessoes", "aparelhos", "links_de_conta", "tentativas"];

async function criarConta(email = novoEmail()) {
  const token = novoToken();
  const entrada = novaEntrada();
  expect(await pedirCadastro(db, email, "hash-1", token)).toBe(true);
  expect(await confirmarCadastro(db, token, entrada)).toBe(true);
  const conta = await contaDaSessao(db, entrada.sessao);
  if (!conta) throw new Error("conta não criada");
  return { ...conta, ...entrada };
}

async function entrar(conta: { id: string }, senhaHash = "hash-1") {
  const nova = novaEntrada();
  return (await abrirSessao(db, { id: conta.id, senhaHash }, nova, SEM)) ? nova : undefined;
}

const contar = async (consulta: string, valores: unknown[]) => (await admin.query(consulta, valores)).rowCount;

let ana: Awaited<ReturnType<typeof criarConta>>;
let bia: Awaited<ReturnType<typeof criarConta>>;
beforeEach(async () => {
  [ana, bia] = await Promise.all([criarConta(), criarConta()]);
});
afterAll(async () => {
  await admin.query("delete from edital.contas where email like $1", [`%${DOMINIO}`]);
  await admin.query("delete from edital.links_de_conta where email like $1", [`%${DOMINIO}`]);
  await Promise.all([admin.end(), app.end(), worker.end(), encerrar(), outro.encerrar(), doWorker.encerrar()]);
});

describe("acesso direto às tabelas de conta", () => {
  it.each(TABELAS)("%s: app e worker não leem nem escrevem", async (tabela) => {
    for (const pool of [app, worker]) {
      for (const comando of [`select * from edital.${tabela}`, `delete from edital.${tabela}`, `insert into edital.${tabela} default values`]) {
        expect(await codigoDe(comContexto(pool, ana.id, (c) => c.query(comando))), comando).toBe(SEM_PERMISSAO);
      }
    }
  });

  it("as únicas colunas concedidas são contas.id e, ao site, contas.criada_em, só da própria conta", async () => {
    const { rows } = await admin.query(
      `select distinct c.relname || '.' || a.attname as coluna, p.papel || ' ' || t.tipo as quem
       from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped,
         unnest(array['edital_app', 'edital_worker']) p(papel), unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) t(tipo)
       where c.relnamespace = 'edital'::regnamespace and c.relname = any($1) and has_column_privilege(p.papel, c.oid, a.attnum, t.tipo)
       order by 2, 1`,
      [TABELAS],
    );
    expect(rows).toEqual([
      { coluna: "contas.criada_em", quem: "edital_app SELECT" },
      { coluna: "contas.id", quem: "edital_app SELECT" },
      { coluna: "contas.id", quem: "edital_worker SELECT" },
    ]);
    for (const pool of [app, worker]) {
      expect((await comContexto(pool, ana.id, (c) => c.query("select id from edital.contas"))).rows).toEqual([{ id: ana.id }]);
      expect((await comContexto(pool, null, (c) => c.query("select id from edital.contas"))).rows).toEqual([]);
    }
    expect((await comContexto(app, ana.id, (c) => c.query("select criada_em from edital.contas"))).rowCount).toBe(1);
  });

  it("cada papel só chama as funções que lhe cabem", async () => {
    const { rows } = await admin.query<{ papel: string; funcoes: string[] }>(`
      select papel, array_agg(p.proname::text order by p.proname) as funcoes
      from pg_proc p, unnest(array['edital_app', 'edital_worker', 'public']) papel
      where p.pronamespace = 'edital'::regnamespace and has_function_privilege(papel, p.oid, 'EXECUTE') group by 1 order by 1`);
    expect(rows).toEqual([
      {
        papel: "edital_app",
        funcoes: [
          "abrir_sessao", "confirmar_cadastro", "conta_da_sessao", "conta_para_entrar", "devolver_tentativa", "excluir_conta", "fechar_sessao",
          "ler_link", "pedir_cadastro", "pedir_redefinicao", "redefinir_senha", "senha_da_sessao", "tentar", "trocar_senha",
        ],
      },
      { papel: "edital_worker", funcoes: ["limpar_contas", "limpar_leituras"] },
    ]);
  });

  it("nenhum token fica legível no banco", async () => {
    const token = novoToken();
    await pedirRedefinicao(db, ana.email, token);
    for (const tabela of ["sessoes", "aparelhos", "links_de_conta"]) {
      const { rows } = await admin.query(`select t::text as linha, encode(token_hash, 'hex') as hex from edital.${tabela} t`);
      expect(rows.length).toBeGreaterThan(0);
      for (const { linha, hex } of rows) {
        expect(hex).toHaveLength(64);
        for (const segredo of [token, ana.sessao, ana.aparelho]) {
          expect(linha).not.toContain(segredo);
          expect(linha).not.toContain(Buffer.from(segredo).toString("hex"));
          expect(hex).not.toBe(Buffer.from(segredo, "base64url").toString("hex"));
        }
      }
    }
  });
});

describe("sessão", () => {
  it("vale só para a própria conta", async () => {
    expect(await contaDaSessao(db, ana.sessao)).toEqual({ id: ana.id, email: ana.email });
    expect(await contaDaSessao(db, bia.sessao)).toEqual({ id: bia.id, email: bia.email });
  });

  it.each([undefined, "", "x", "' or 1=1 --", novoToken()])("recusa token inventado (%#)", async (token) => {
    expect(await contaDaSessao(db, token)).toBeUndefined();
  });

  it.each([
    ["validade máxima", "expira_em = now()"],
    ["7 dias sem uso", "usada_em = now() - interval '7 days'"],
  ])("não volta depois de %s", async (_caso, mudanca) => {
    await admin.query(`update edital.sessoes set ${mudanca} where usuario_id = $1`, [ana.id]);
    expect(await contaDaSessao(db, ana.sessao)).toBeUndefined();
    expect(await senhaDaSessao(db, ana.sessao)).toBeUndefined();
    expect(await trocarSenha(db, ana.sessao, "hash-1", "hash-2", novaEntrada())).toBe(false);
    expect(await contaDaSessao(db, bia.sessao)).toBeDefined();
  });

  it("o uso renova a inatividade, mas não a validade máxima", async () => {
    await admin.query("update edital.sessoes set usada_em = now() - interval '6 days', expira_em = now() + interval '1 day' where usuario_id = $1", [ana.id]);
    expect(await contaDaSessao(db, ana.sessao)).toBeDefined();
    const { rows } = await admin.query(
      "select usada_em > now() - interval '1 minute' as renovada, expira_em < now() + interval '25 hours' as igual from edital.sessoes where usuario_id = $1",
      [ana.id],
    );
    expect(rows).toEqual([{ renovada: true, igual: true }]);
  });

  it("dura no máximo 30 dias", async () => {
    const { rows } = await admin.query("select round(extract(epoch from expira_em - now()) / 86400)::int as dias from edital.sessoes where usuario_id = $1", [ana.id]);
    expect(rows).toEqual([{ dias: 30 }]);
  });

  it("sair fecha só a atual; sair de todos fecha as da conta e nenhuma de outra", async () => {
    const segunda = await entrar(ana);
    await fecharSessao(db, ana.sessao, false);
    expect(await contaDaSessao(db, ana.sessao)).toBeUndefined();
    expect(await contaDaSessao(db, segunda?.sessao)).toBeDefined();
    const terceira = await entrar(ana);
    await fecharSessao(db, terceira?.sessao, true);
    expect(await contaDaSessao(db, segunda?.sessao)).toBeUndefined();
    expect(await contaDaSessao(db, bia.sessao)).toBeDefined();
  });

  it("sessão vencida não consegue derrubar as outras", async () => {
    const segunda = await entrar(ana);
    await admin.query("update edital.sessoes set expira_em = now() where token_hash = sha256($1::text::bytea)", [ana.sessao]);
    await fecharSessao(db, ana.sessao, true);
    expect(await contaDaSessao(db, segunda?.sessao)).toBeDefined();
  });

  it("cada conta fica com as 10 mais novas, mesmo com 30 entradas ao mesmo tempo", async () => {
    await Promise.all(Array.from({ length: 30 }, () => entrar(ana)));
    const ultima = await entrar(ana);
    for (const tabela of ["sessoes", "aparelhos"]) {
      expect(await contar(`select 1 from edital.${tabela} where usuario_id = $1`, [ana.id]), tabela).toBe(10);
    }
    expect(await contaDaSessao(db, ana.sessao)).toBeUndefined();
    expect(await contaDaSessao(db, ultima?.sessao)).toBeDefined();
    expect(await contaDaSessao(db, bia.sessao)).toBeDefined();
  });

  it("entrar troca a sessão anterior por uma nova", async () => {
    const nova = novaEntrada();
    expect(await abrirSessao(db, { id: ana.id, senhaHash: "hash-1" }, nova, ana)).toBe(true);
    expect(await contaDaSessao(db, ana.sessao)).toBeUndefined();
    expect(await contaDaSessao(db, nova.sessao)).toBeDefined();
  });
});

describe("conta excluída", () => {
  it("não passa em comUsuario, nem no site nem no worker, e nada roda", async () => {
    await admin.query("delete from edital.contas where id = $1", [ana.id]);
    let rodou = false;
    for (const banco of [db, doWorker.db]) {
      await expect(comUsuario(banco, ana.id, async () => void (rodou = true))).rejects.toThrow(ContaInexistente);
    }
    expect(rodou).toBe(false);
    expect(await contaDaSessao(db, ana.sessao)).toBeUndefined();
    expect(await comUsuario(db, bia.id, (tx) => tx.select().from(editais))).toEqual([]);
  });

  it("leva junto os editais dela, com a RLS forçada, e nenhum de outra conta", async () => {
    for (const { id } of [ana, bia]) await comUsuario(db, id, (tx) => tx.insert(editais).values([{ usuarioId: id }, { usuarioId: id }]));
    // Como o dono das tabelas, que também obedece à RLS, e não como superusuário.
    await desfazendo(admin, async (c) => {
      await c.query("set local role edital_dono");
      await c.query("delete from edital.contas where id = $1", [ana.id]);
      await c.query("reset role");
      const { rows } = await c.query("select usuario_id from edital.editais where usuario_id = any($1::uuid[])", [[ana.id, bia.id]]);
      expect(rows).toEqual([{ usuario_id: bia.id }, { usuario_id: bia.id }]);
    });
    const { rows } = await admin.query("select relforcerowsecurity as forcada from pg_class where oid = 'edital.editais'::regclass");
    expect(rows).toEqual([{ forcada: true }]);
    // Sem conta, nem o superusuário grava edital: foreign_key_violation.
    expect(await codigoDe(admin.query("insert into edital.editais (usuario_id) values ($1)", [randomUUID()]))).toBe("23503");
  });

  it("um link de redefinição antigo não a recria", async () => {
    const token = novoToken();
    expect(await pedirRedefinicao(db, ana.email, token)).toBe(true);
    await admin.query("delete from edital.contas where id = $1", [ana.id]);
    expect(await redefinirSenha(db, token, "hash-2", novoToken())).toBeUndefined();
    expect(await contaParaEntrar(db, ana.email, undefined)).toBeUndefined();
  });
});

describe("links", () => {
  it("30 usos ao mesmo tempo, em dois processos: só um vale", async () => {
    const cadastro = novoToken();
    const email = novoEmail();
    await pedirCadastro(db, email, "hash-1", cadastro);
    const criadas = await Promise.all(Array.from({ length: 30 }, (_, i) => confirmarCadastro(i % 2 ? db : outro.db, cadastro, novaEntrada())));
    expect(criadas.filter(Boolean)).toHaveLength(1);

    const redefinicao = novoToken();
    await pedirRedefinicao(db, email, redefinicao);
    const trocas = await Promise.all(Array.from({ length: 30 }, (_, i) => redefinirSenha(i % 2 ? db : outro.db, redefinicao, `hash-${i}`, novoToken())));
    expect(trocas.filter(Boolean)).toEqual([email]);
    const vencedora = trocas.findIndex(Boolean);
    expect((await contaParaEntrar(db, email, undefined))?.senhaHash).toBe(`hash-${vencedora}`);
  });

  it("links diferentes do mesmo e-mail ao mesmo tempo: um vale, sem travar", async () => {
    const email = novoEmail();
    const tokens = Array.from({ length: 10 }, novoToken);
    for (const token of tokens) await pedirCadastro(db, email, "hash-1", token);
    const usos = await Promise.all(tokens.map((t) => confirmarCadastro(db, t, novaEntrada())));
    expect(usos.filter(Boolean)).toHaveLength(1);
    expect(await contar("select 1 from edital.links_de_conta where email = $1", [email])).toBe(0);
  });

  it("link vencido, de outra finalidade ou inventado não vale", async () => {
    const [cadastro, redefinicao] = [novoToken(), novoToken()];
    const email = novoEmail();
    await pedirCadastro(db, email, "hash-1", cadastro);
    await pedirRedefinicao(db, ana.email, redefinicao);
    expect(await redefinirSenha(db, cadastro, "x", novoToken())).toBeUndefined();
    expect(await confirmarCadastro(db, redefinicao, novaEntrada())).toBe(false);
    expect(await confirmarCadastro(db, novoToken(), novaEntrada())).toBe(false);
    expect(await lerLink(db, cadastro, "redefinicao")).toBeUndefined();
    await admin.query("update edital.links_de_conta set expira_em = now() where email = any($1)", [[email, ana.email]]);
    expect(await lerLink(db, cadastro, "cadastro")).toBeUndefined();
    expect(await confirmarCadastro(db, cadastro, novaEntrada())).toBe(false);
    expect(await redefinirSenha(db, redefinicao, "x", novoToken())).toBeUndefined();
  });

  it("os prazos são de 24 horas e 30 minutos", async () => {
    const email = novoEmail();
    await pedirCadastro(db, email, "hash-1", novoToken());
    await pedirRedefinicao(db, email, novoToken());
    const { rows } = await admin.query("select finalidade, round(extract(epoch from expira_em - now()) / 60)::int as minutos from edital.links_de_conta where email = $1 order by 1", [email]);
    expect(rows).toEqual([{ finalidade: "cadastro", minutos: 1440 }, { finalidade: "redefinicao", minutos: 30 }]);
  });

  it("redefinir só existe para quem tem conta ou cadastro esperando", async () => {
    expect(await pedirRedefinicao(db, novoEmail(), novoToken())).toBe(false);
    const email = novoEmail();
    await pedirCadastro(db, email, "senha-de-um-estranho", novoToken());
    const token = novoToken();
    expect(await pedirRedefinicao(db, email, token)).toBe(true);
    expect(await redefinirSenha(db, token, "senha-da-pessoa", novoToken())).toBe(email);
    expect((await contaParaEntrar(db, email, undefined))?.senhaHash).toBe("senha-da-pessoa");
  });

  it("não cadastra e-mail que já tem conta", async () => {
    const token = novoToken();
    expect(await pedirCadastro(db, ana.email, "invasora", token)).toBe(false);
    expect(await lerLink(db, token, "cadastro")).toBeUndefined();
  });
});

describe("mudança de senha", () => {
  it("redefinir derruba todas as sessões e aparelhos da conta, e nenhum de outra", async () => {
    const segunda = await entrar(ana);
    const token = novoToken();
    const aparelho = novoToken();
    await pedirRedefinicao(db, ana.email, token);
    await redefinirSenha(db, token, "hash-2", aparelho);
    for (const s of [ana.sessao, segunda?.sessao]) expect(await contaDaSessao(db, s)).toBeUndefined();
    expect((await contaParaEntrar(db, ana.email, ana.aparelho))?.aparelhoConhecido).toBe(false);
    expect((await contaParaEntrar(db, ana.email, aparelho))?.aparelhoConhecido).toBe(true);
    expect(await contaDaSessao(db, bia.sessao)).toBeDefined();
  });

  it("trocar deixa só a sessão nova e cancela links pendentes", async () => {
    const segunda = await entrar(ana);
    const token = novoToken();
    await pedirRedefinicao(db, ana.email, token);
    const nova = novaEntrada();
    expect(await trocarSenha(db, ana.sessao, "hash-errado", "hash-2", nova)).toBe(false);
    expect(await trocarSenha(db, ana.sessao, "hash-1", "hash-2", nova)).toBe(true);
    for (const s of [ana.sessao, segunda?.sessao]) expect(await contaDaSessao(db, s)).toBeUndefined();
    expect(await contaDaSessao(db, nova.sessao)).toBeDefined();
    expect(await redefinirSenha(db, token, "hash-3", novoToken())).toBeUndefined();
  });

  it("entrada com a senha antiga no meio da troca não deixa sessão viva", async () => {
    for (let i = 0; i < 15; i++) {
      const conta = await criarConta();
      const token = novoToken();
      await pedirRedefinicao(db, conta.email, token);
      const entradas = Array.from({ length: 6 }, novaEntrada);
      await Promise.all([
        ...entradas.slice(0, 3).map((e) => abrirSessao(db, { id: conta.id, senhaHash: "hash-1" }, e, SEM)),
        redefinirSenha(outro.db, token, "hash-2", novoToken()),
        ...entradas.slice(3).map((e) => abrirSessao(db, { id: conta.id, senhaHash: "hash-1" }, e, SEM)),
      ]);
      expect(await contar("select 1 from edital.sessoes where usuario_id = $1", [conta.id])).toBe(0);
    }
  });

  it("o aparelho conhecido de uma conta não vale para outra", async () => {
    expect((await contaParaEntrar(db, ana.email, ana.aparelho))?.aparelhoConhecido).toBe(true);
    expect((await contaParaEntrar(db, bia.email, ana.aparelho))?.aparelhoConhecido).toBe(false);
    expect((await contaParaEntrar(db, ana.email, undefined))?.aparelhoConhecido).toBe(false);
  });
});

describe("limite de tentativas", () => {
  it("200 ao mesmo tempo, em dois processos: passam exatamente as permitidas", async () => {
    const limite = [{ nome: randomUUID(), maximo: 10 }];
    const esperas = await Promise.all(Array.from({ length: 200 }, (_, i) => tentar(i % 2 ? db : outro.db, limite, 900)));
    expect(esperas.filter((e) => e === 0)).toHaveLength(10);
    for (const espera of esperas.filter((e) => e > 0)) expect(espera).toBeGreaterThan(890);
  });

  it("quem para no primeiro limite não gasta os seguintes", async () => {
    const [ip, conta] = [randomUUID(), randomUUID()];
    for (let i = 0; i < 8; i++) await tentar(db, [{ nome: ip, maximo: 2 }, { nome: conta, maximo: 5 }], 900);
    const livres = await Promise.all(Array.from({ length: 5 }, () => tentar(db, [{ nome: conta, maximo: 5 }], 900)));
    expect(livres.filter((e) => e === 0)).toHaveLength(3);
  });

  it("devolver abre uma vaga, e só uma, mesmo depois de recusas", async () => {
    const limite = [{ nome: randomUUID(), maximo: 2 }];
    for (let i = 0; i < 5; i++) await tentar(db, limite, 900);
    await devolverTentativa(db, limite);
    expect(await tentar(db, limite, 900)).toBe(0);
    expect(await tentar(db, limite, 900)).toBeGreaterThan(0);
  });

  it("recusa não gasta os limites anteriores nem deixa contador vazio", async () => {
    const [ip, par] = [{ nome: randomUUID(), maximo: 5 }, { nome: randomUUID(), maximo: 1 }];
    expect(await tentar(db, [ip, par], 900)).toBe(0);
    for (let i = 0; i < 10; i++) expect(await tentar(db, [ip, par], 900)).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) expect(await tentar(db, [ip], 900)).toBe(0);
    expect(await tentar(db, [ip], 900)).toBeGreaterThan(0);

    const novo = randomUUID();
    const existe = () => contar("select 1 from edital.tentativas where chave = sha256($1::text::bytea)", [novo]);
    await tentar(db, [{ nome: novo, maximo: 5 }, par], 900);
    expect(await existe()).toBe(0);
    await tentar(db, [{ nome: novo, maximo: 5 }], 900);
    expect(await existe()).toBe(1);
    await devolverTentativa(db, [{ nome: novo, maximo: 5 }]);
    expect(await existe()).toBe(0);
  });

  it("300 pedidos que contam, param e devolvem ao mesmo tempo terminam sem travar e sem sobra", async () => {
    const limites = [{ nome: randomUUID(), maximo: 50 }, { nome: randomUUID(), maximo: 3 }];
    await Promise.all(
      Array.from({ length: 300 }, async (_, i) => {
        const banco = i % 2 ? db : outro.db;
        if ((await tentar(banco, limites, 900)) === 0) await devolverTentativa(banco, limites);
      }),
    );
    for (const { nome } of limites) expect(await contar("select 1 from edital.tentativas where chave = sha256($1::text::bytea)", [nome])).toBe(0);
  });

  it.each([
    ["janela acima de 1 hora", "array[sha256('x')]", "array[1]", "3601"],
    ["janela zero", "array[sha256('x')]", "array[1]", "0"],
    ["janela negativa", "array[sha256('x')]", "array[1]", "-1"],
    ["janela nula", "array[sha256('x')]", "array[1]", "null"],
    ["limite zero", "array[sha256('x')]", "array[0]", "900"],
    ["limite negativo", "array[sha256('x')]", "array[-1]", "900"],
    ["limite nulo", "array[sha256('x')]", "array[null]::int[]", "900"],
    ["segundo limite nulo", "array[sha256('x'), sha256('y')]", "array[1, null]", "900"],
    ["limite de menos", "array[sha256('x'), sha256('y')]", "array[1]", "900"],
    ["lista de limites nula", "array[sha256('x')]", "null", "900"],
    ["sem chave", "array[]::bytea[]", "array[]::int[]", "900"],
    ["chaves nulas", "null", "null", "900"],
    ["chave que não é hash", "array['x'::bytea]", "array[1]", "900"],
    ["chaves demais", "array_fill(sha256('x'), array[11])", "array_fill(1, array[11])", "900"],
  ])("a função recusa %s", async (_caso, chaves, limites, janela) => {
    expect(await codigoDe(app.query(`select edital.tentar(${chaves}, ${limites}, ${janela})`))).toBe("22023");
    expect(await contar("select 1 from edital.tentativas where chave in (sha256('x'), sha256('y'), 'x')", [])).toBe(0);
  });

  it("a janela que venceu recomeça", async () => {
    const limite = [{ nome: randomUUID(), maximo: 1 }];
    expect(await tentar(db, limite, 1)).toBe(0);
    expect(await tentar(db, limite, 1)).toBe(1);
    await new Promise((ok) => setTimeout(ok, 1_100));
    expect(await tentar(db, limite, 1)).toBe(0);
  });
});

it("a limpeza apaga o que venceu e mantém o que vale", async () => {
  const vencida = await entrar(ana);
  const parada = await entrar(ana);
  const email = novoEmail();
  await pedirCadastro(db, email, "hash-1", novoToken());
  await admin.query("update edital.sessoes set expira_em = now() where token_hash = sha256($1::text::bytea)", [vencida?.sessao]);
  await admin.query("update edital.sessoes set usada_em = now() - interval '8 days' where token_hash = sha256($1::text::bytea)", [parada?.sessao]);
  await admin.query("update edital.aparelhos set expira_em = now() where token_hash = sha256($1::text::bytea)", [vencida?.aparelho]);
  await admin.query("update edital.links_de_conta set expira_em = now() where email = $1", [email]);
  await admin.query("insert into edital.tentativas values (sha256('velha'), 3, now() - interval '1 second')");
  await limparContas(doWorker.db);
  expect(await contar("select 1 from edital.sessoes where usuario_id = $1", [ana.id])).toBe(1);
  expect(await contar("select 1 from edital.aparelhos where usuario_id = $1", [ana.id])).toBe(2);
  expect(await contar("select 1 from edital.links_de_conta where email = $1", [email])).toBe(0);
  expect(await contar("select 1 from edital.tentativas where expira_em <= now()", [])).toBe(0);
  expect(await contaDaSessao(db, ana.sessao)).toBeDefined();
});

describe("excluir a conta", () => {
  it("apaga tudo que é da pessoa e nada das outras", async () => {
    await pedirRedefinicao(db, ana.email, novoToken());
    await comUsuario(db, ana.id, (tx) => tx.insert(editais).values({ usuarioId: ana.id }));
    expect(await excluirConta(db, ana.sessao, "hash-1")).toBe(true);
    for (const tabela of ["sessoes", "aparelhos", "links_de_conta", "editais", "progresso"]) {
      expect(await contar(`select 1 from edital.${tabela} where usuario_id = $1`, [ana.id]), tabela).toBe(0);
    }
    expect(await contar("select 1 from edital.contas where id = $1", [ana.id])).toBe(0);
    expect(await contaDaSessao(db, bia.sessao)).toMatchObject({ id: bia.id });
  });

  it("não apaga com a senha antiga, sessão inventada ou sessão vencida", async () => {
    expect(await excluirConta(db, ana.sessao, "hash-velho")).toBe(false);
    expect(await excluirConta(db, novoToken(), "hash-1")).toBe(false);
    await admin.query("update edital.sessoes set usada_em = now() - interval '8 days' where usuario_id = $1", [ana.id]);
    expect(await excluirConta(db, ana.sessao, "hash-1")).toBe(false);
    expect(await contar("select 1 from edital.contas where id = $1", [ana.id])).toBe(1);
  });
});

describe("ordem das travas: a conta antes da sessão", () => {
  // Uma entrada já travou a conta e vai apagar a sessão anterior, parada há mais de 1 hora. Se a outra função
  // travasse essa sessão antes de esperar pela conta, cada uma esperaria pela outra.
  it.each<[string, () => Promise<unknown>]>([
    ["sair de todos", () => fecharSessao(db, ana.sessao, true)],
    ["trocar a senha", () => trocarSenha(db, ana.sessao, "hash-1", "hash-2", novaEntrada())],
    ["excluir a conta", () => excluirConta(db, ana.sessao, "hash-1")],
  ])("%s e entrar ao mesmo tempo não se bloqueiam", async (_caso, outra) => {
    await admin.query("update edital.sessoes set usada_em = now() - interval '2 hours' where usuario_id = $1", [ana.id]);
    const sha = (t: string) => `sha256('${t}'::bytea)`;
    const conexao = await admin.connect();
    try {
      await conexao.query("begin");
      await conexao.query("select 1 from edital.contas where id = $1 for no key update", [ana.id]);
      const { rows } = await conexao.query<{ pid: number }>("select pg_backend_pid() as pid");
      const esperando = codigoDe(outra());
      await expect.poll(() => contar("select 1 from pg_stat_activity where $1 = any(pg_blocking_pids(pid))", [rows[0]?.pid])).toBe(1);
      const nova = novaEntrada();
      const entrou = await codigoDe(
        conexao.query(`select edital.abrir_sessao($1, 'hash-1', ${sha(nova.sessao)}, ${sha(nova.aparelho)}, ${sha(ana.sessao)}, null)`, [ana.id]),
      );
      await conexao.query("commit");
      expect([entrou, await esperando]).toEqual(["sem erro", "sem erro"]);
      // Quem esperou vem depois, e vale também para a sessão que acabou de nascer.
      expect(await contaDaSessao(db, nova.sessao)).toBeUndefined();
    } finally {
      await conexao.query("rollback");
      conexao.release();
    }
  });
});
