import { sql } from "drizzle-orm";
import { check, customType, index, integer, pgPolicy, pgRole, pgSchema, text, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";

// Os papéis são criados por `banco:preparar`, não pelas migrations.
const papelApp = pgRole("edital_app").existing();
const papelWorker = pgRole("edital_worker").existing();
const papelDono = pgRole("edital_dono").existing();

export const edital = pgSchema("edital");

// Fora de comUsuario a configuração é nula ou vazia: vira NULL e nenhuma linha passa.
const donoDaLinha = sql`usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid`;

/** Excluir a conta apaga a linha. */
const daConta = () => uuid("usuario_id").references((): AnyPgColumn => contas.id, { onDelete: "cascade" });

/** Toda tabela com dado de usuário precisa de política aqui e de FORCE e grants em uma migration. */
export const editais = edital.table(
  "editais",
  {
    id: uuid().primaryKey().defaultRandom(),
    usuarioId: daConta().notNull(),
    situacao: text({ enum: ["recebido", "processando", "pronto", "falhou"] })
      .notNull()
      .default("recebido"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("editais_da_conta").on(t.usuarioId),
    check("editais_situacao_valida", sql`situacao IN ('recebido', 'processando', 'pronto', 'falhou')`),
    pgPolicy("editais_do_usuario", {
      to: [papelApp, papelWorker],
      using: donoDaLinha,
      withCheck: donoDaLinha,
    }),
  ],
);

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
const momento = (nome: string) => timestamp(nome, { withTimezone: true }).notNull();

/**
 * As tabelas de conta são lidas antes de haver usuário, por isso app e worker não têm acesso direto.
 * Quem as acessa são as funções das migrations 0003 e 0004, que rodam como o dono. Com FORCE, até ele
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
    // comUsuario confere por aqui se a conta ainda existe. A permissão é só da coluna id.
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
