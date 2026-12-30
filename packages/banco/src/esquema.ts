import { sql } from "drizzle-orm";
import {
  boolean, check, customType, date, foreignKey, index, integer, jsonb, pgPolicy, pgRole, pgSchema, primaryKey, smallint, text, timestamp, unique,
  uuid, type AnyPgColumn,
} from "drizzle-orm/pg-core";

// Os papéis são criados por `banco:preparar`, não pelas migrations.
const papelApp = pgRole("edital_app").existing();
const papelWorker = pgRole("edital_worker").existing();
const papelDono = pgRole("edital_dono").existing();

export const edital = pgSchema("edital");

// Fora de comUsuario a configuração é nula ou vazia: vira NULL e nenhuma linha passa.
const donoDaLinha = sql`usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid`;

const ligadaALimpeza = sql`current_setting('app.limpeza', true) = '1'`;
const daLimpeza = sql`current_setting('app.limpeza', true) = '1' AND dados IS NULL`;

/** Excluir a conta apaga a linha. */
const daConta = () => uuid("usuario_id").references((): AnyPgColumn => contas.id, { onDelete: "cascade" });

/**
 * Por que a leitura do PDF parou. São os códigos do leitor que falam do arquivo, mais `falha_interna`, quando a culpa é nossa.
 * O texto do CHECK repete a lista.
 */
export const FALHAS_DA_LEITURA = [
  "nao_e_pdf", "grande_demais", "paginas_demais", "ocr_demais", "protegido_por_senha", "corrompido", "tempo_esgotado", "falha_interna",
] as const;
export type FalhaDaLeitura = (typeof FALHAS_DA_LEITURA)[number];

/** Toda tabela com dado de usuário precisa de política aqui e de FORCE e grants em uma migration. */
export const editais = edital.table(
  "editais",
  {
    id: uuid().primaryKey().defaultRandom(),
    usuarioId: daConta().notNull(),
    situacao: text({ enum: ["recebido", "processando", "pronto", "falhou"] })
      .notNull()
      .default("recebido"),
    falha: text({ enum: FALHAS_DA_LEITURA }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    /**
     * O que a pessoa conferiu e respondeu. É lido e gravado sempre inteiro. O formato é o de
     * apps/app/src/servidor/dados/formato.ts, com o número dele em `formato`. Nulo: ainda não há.
     */
    dados: jsonb().$type<unknown>(),
    /** Sobe a cada gravação de `dados`. Quem grava diz a versão que leu. */
    versao: integer().notNull().default(0),
    /** O dia em que a pessoa montou o plano. O plano mesmo não é guardado. */
    inicio: date(),
    /** Como `dados` estava antes da primeira mudança de `mudouEm`. Serve só para mostrar o que mudou. */
    dadosAntes: jsonb("dados_antes").$type<unknown>(),
    mudouEm: date("mudou_em"),
  },
  (t) => [
    index("editais_da_conta").on(t.usuarioId),
    // Alvo da chave estrangeira composta de quem pertence a um edital.
    unique("editais_id_e_dono").on(t.id, t.usuarioId),
    check("editais_dados_validos", sql`(dados IS NULL) = (versao = 0) AND versao >= 0
      AND (dados IS NULL OR (jsonb_typeof(dados) = 'object' AND octet_length(dados::text) <= 1000000))`),
    check("editais_mudanca_valida", sql`(dados_antes IS NULL) = (mudou_em IS NULL)
      AND (dados_antes IS NULL OR (jsonb_typeof(dados_antes) = 'object' AND octet_length(dados_antes::text) <= 1000000))`),
    check("editais_inicio_valido", sql`inicio IS NULL OR dados IS NOT NULL`),
    check("editais_situacao_valida", sql`situacao IN ('recebido', 'processando', 'pronto', 'falhou')`),
    check("editais_falha_valida", sql`(falha IS NULL OR situacao = 'falhou') AND falha IN
      ('nao_e_pdf', 'grande_demais', 'paginas_demais', 'ocr_demais', 'protegido_por_senha', 'corrompido', 'tempo_esgotado', 'falha_interna')`),
    pgPolicy("editais_do_usuario", {
      to: [papelApp, papelWorker],
      using: donoDaLinha,
      withCheck: donoDaLinha,
    }),
    // Só dentro de edital.limpar_leituras, que liga esta configuração, e só nos que ninguém concluiu.
    pgPolicy("editais_da_limpeza", { to: papelDono, using: daLimpeza, withCheck: daLimpeza }),
  ],
);

/** O texto de cada página do PDF, para a IA usar depois. É hostil: nunca vai para log, e na tela é só texto. */
export const paginas = edital.table(
  "paginas",
  {
    editalId: uuid("edital_id").notNull(),
    usuarioId: uuid("usuario_id").notNull(),
    /** Página física do PDF, a partir de 1. */
    numero: smallint().notNull(),
    /** "nao_lida": o OCR não acabou a tempo, e o texto guardado pode estar incompleto. */
    origem: text({ enum: ["texto", "ocr", "vazia", "nao_lida"] }).notNull(),
    texto: text().notNull(),
  },
  (t) => [
    primaryKey({ name: "paginas_pk", columns: [t.editalId, t.numero] }),
    foreignKey({ name: "paginas_do_edital", columns: [t.editalId, t.usuarioId], foreignColumns: [editais.id, editais.usuarioId] }).onDelete("cascade"),
    index("paginas_da_conta").on(t.usuarioId),
    check("paginas_validas", sql`numero >= 1 AND origem IN ('texto', 'ocr', 'vazia', 'nao_lida') AND octet_length(texto) <= 2097152`),
    pgPolicy("paginas_do_usuario", { to: [papelApp, papelWorker], using: donoDaLinha, withCheck: donoDaLinha }),
  ],
);

/** Uma linha por PDF recebido, para o limite por dia. Não sai com o edital: apagar e enviar de novo também conta. Dura 24 h. */
export const envios = edital.table(
  "envios",
  {
    editalId: uuid("edital_id").primaryKey(),
    usuarioId: daConta().notNull(),
    enviadoEm: timestamp("enviado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("envios_da_conta").on(t.usuarioId),
    pgPolicy("envios_do_usuario", { to: papelApp, using: donoDaLinha, withCheck: donoDaLinha }),
    pgPolicy("envios_da_limpeza", { to: papelDono, using: ligadaALimpeza, withCheck: ligadaALimpeza }),
  ],
);

/**
 * O que a pessoa fez, uma linha por tarefa. A chave impede contar a mesma tarefa duas vezes. O nome do assunto
 * fica guardado porque ele pode sair do edital em uma retificação.
 */
export const progresso = edital.table(
  "progresso",
  {
    editalId: uuid("edital_id").notNull(),
    usuarioId: uuid("usuario_id").notNull(),
    /** O id que o motor deu à tarefa. */
    tarefa: text().notNull(),
    data: date().notNull(),
    minutos: smallint().notNull(),
    terminouAssunto: boolean("terminou_assunto").notNull(),
    tipo: text({ enum: ["estudo", "revisao", "revisao_geral"] }).notNull(),
    materia: text().notNull(),
    topico: text(),
    assunto: text().notNull(),
    parte: smallint(),
    feitaEm: timestamp("feita_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "progresso_pk", columns: [t.editalId, t.tarefa] }),
    // Composta: ninguém liga progresso ao edital de outra pessoa.
    foreignKey({ name: "progresso_do_edital", columns: [t.editalId, t.usuarioId], foreignColumns: [editais.id, editais.usuarioId] }).onDelete("cascade"),
    index("progresso_da_conta").on(t.usuarioId),
    check("progresso_valido", sql`tipo IN ('estudo', 'revisao', 'revisao_geral') AND minutos BETWEEN 1 AND 1440 AND data >= '2000-01-01'
      AND parte >= 1 AND length(tarefa) BETWEEN 1 AND 300 AND length(materia) <= 200 AND length(topico) <= 200 AND length(assunto) <= 2000`),
    pgPolicy("progresso_do_usuario", { to: papelApp, using: donoDaLinha, withCheck: donoDaLinha }),
  ],
);

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
const momento = (nome: string) => timestamp(nome, { withTimezone: true }).notNull();

/**
 * As tabelas de conta são lidas antes de haver usuário, por isso app e worker não têm acesso direto.
 * Quem as acessa são as funções das migrations 0003 a 0005, que rodam como o dono. Com FORCE, até ele
 * precisa desta política.
 */
const soPelasFuncoes = (tabela: string) =>
  pgPolicy(`${tabela}_pelas_funcoes`, { to: papelDono, using: sql`true`, withCheck: sql`true` });

/** Só existe depois que a pessoa confirma o e-mail. */
export const contas = edital.table(
  "contas",
  {
    id: uuid().primaryKey().defaultRandom(),
    email: text().notNull().unique(),
    senhaHash: text("senha_hash").notNull(),
    criadaEm: momento("criada_em").defaultNow(),
  },
  () => [
    check("contas_email_normalizado", sql`email = lower(email) AND length(email) <= 254`),
    // comUsuario confere por aqui se a conta ainda existe. A permissão é da coluna id e, só para o site, de criada_em.
    pgPolicy("contas_da_pessoa", {
      for: "select",
      to: [papelApp, papelWorker],
      using: sql`id = NULLIF(current_setting('app.usuario_id', true), '')::uuid`,
    }),
    soPelasFuncoes("contas"),
  ],
);

export const sessoes = edital.table(
  "sessoes",
  {
    tokenHash: bytea("token_hash").primaryKey(),
    usuarioId: daConta().notNull(),
    usadaEm: momento("usada_em").defaultNow(),
    expiraEm: momento("expira_em"),
  },
  (t) => [index("sessoes_da_conta").on(t.usuarioId), soPelasFuncoes("sessoes")],
);

/** Navegadores em que a pessoa já entrou. Têm limite de tentativas próprio, que um estranho não gasta. */
export const aparelhos = edital.table(
  "aparelhos",
  {
    tokenHash: bytea("token_hash").primaryKey(),
    usuarioId: daConta().notNull(),
    expiraEm: momento("expira_em"),
  },
  (t) => [index("aparelhos_da_conta").on(t.usuarioId), soPelasFuncoes("aparelhos")],
);

/** Links enviados por e-mail. O de cadastro guarda a senha escolhida até a pessoa confirmar. */
export const linksDeConta = edital.table(
  "links_de_conta",
  {
    tokenHash: bytea("token_hash").primaryKey(),
    finalidade: text({ enum: ["cadastro", "redefinicao"] }).notNull(),
    email: text().notNull(),
    // Preenchido quando a conta já existe: excluir a conta apaga o link, que assim não a recria.
    usuarioId: daConta(),
    senhaHash: text("senha_hash"),
    expiraEm: momento("expira_em"),
  },
  (t) => [
    check("links_de_conta_finalidade_valida", sql`(finalidade = 'cadastro') = (senha_hash IS NOT NULL) AND finalidade IN ('cadastro', 'redefinicao')`),
    index("links_de_conta_do_email").on(t.email),
    index("links_de_conta_da_conta").on(t.usuarioId),
    soPelasFuncoes("links_de_conta"),
  ],
);

/** Contadores de tentativas. A chave é um hash: não mostra o e-mail nem o IP. */
export const tentativas = edital.table(
  "tentativas",
  {
    chave: bytea().primaryKey(),
    quantidade: integer().notNull(),
    expiraEm: momento("expira_em"),
  },
  () => [soPelasFuncoes("tentativas")],
);
