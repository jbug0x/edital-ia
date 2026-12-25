import { sql } from "drizzle-orm";
import { check, pgPolicy, pgRole, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Os papéis são criados por `banco:preparar`, não pelas migrations.
const papelApp = pgRole("edital_app").existing();
const papelWorker = pgRole("edital_worker").existing();

export const edital = pgSchema("edital");

// Fora de comUsuario a configuração é nula ou vazia: vira NULL e nenhuma linha passa.
const donoDaLinha = sql`usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid`;

/** Toda tabela com dado de usuário precisa de política aqui e de FORCE e grants em uma migration. */
export const editais = edital.table(
  "editais",
  {
    id: uuid().primaryKey().defaultRandom(),
    usuarioId: uuid("usuario_id").notNull(),
    situacao: text({ enum: ["recebido", "processando", "pronto", "falhou"] })
      .notNull()
      .default("recebido"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  () => [
    check("editais_situacao_valida", sql`situacao IN ('recebido', 'processando', 'pronto', 'falhou')`),
    pgPolicy("editais_do_usuario", {
      to: [papelApp, papelWorker],
      using: donoDaLinha,
      withCheck: donoDaLinha,
    }),
  ],
);
