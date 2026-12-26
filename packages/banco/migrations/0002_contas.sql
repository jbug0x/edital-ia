CREATE TABLE "edital"."aparelhos" (
	"token_hash" "bytea" PRIMARY KEY NOT NULL,
	"usuario_id" uuid NOT NULL,
	"expira_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "edital"."aparelhos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "edital"."contas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"senha_hash" text NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contas_email_unique" UNIQUE("email"),
	CONSTRAINT "contas_email_normalizado" CHECK (email = lower(email) AND length(email) <= 254)
);
--> statement-breakpoint
ALTER TABLE "edital"."contas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "edital"."links_de_conta" (
	"token_hash" "bytea" PRIMARY KEY NOT NULL,
	"finalidade" text NOT NULL,
	"email" text NOT NULL,
	"usuario_id" uuid,
	"senha_hash" text,
	"expira_em" timestamp with time zone NOT NULL,
	CONSTRAINT "links_de_conta_finalidade_valida" CHECK ((finalidade = 'cadastro') = (senha_hash IS NOT NULL) AND finalidade IN ('cadastro', 'redefinicao'))
);
--> statement-breakpoint
ALTER TABLE "edital"."links_de_conta" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "edital"."sessoes" (
	"token_hash" "bytea" PRIMARY KEY NOT NULL,
	"usuario_id" uuid NOT NULL,
	"usada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "edital"."sessoes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "edital"."tentativas" (
	"chave" "bytea" PRIMARY KEY NOT NULL,
	"quantidade" integer NOT NULL,
	"expira_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "edital"."tentativas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "edital"."aparelhos" ADD CONSTRAINT "aparelhos_usuario_id_contas_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "edital"."contas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edital"."links_de_conta" ADD CONSTRAINT "links_de_conta_usuario_id_contas_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "edital"."contas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edital"."sessoes" ADD CONSTRAINT "sessoes_usuario_id_contas_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "edital"."contas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "aparelhos_da_conta" ON "edital"."aparelhos" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "links_de_conta_do_email" ON "edital"."links_de_conta" USING btree ("email");--> statement-breakpoint
CREATE INDEX "links_de_conta_da_conta" ON "edital"."links_de_conta" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "sessoes_da_conta" ON "edital"."sessoes" USING btree ("usuario_id");--> statement-breakpoint
CREATE POLICY "aparelhos_pelas_funcoes" ON "edital"."aparelhos" AS PERMISSIVE FOR ALL TO "edital_dono" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "contas_da_pessoa" ON "edital"."contas" AS PERMISSIVE FOR SELECT TO "edital_app", "edital_worker" USING (id = NULLIF(current_setting('app.usuario_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "contas_pelas_funcoes" ON "edital"."contas" AS PERMISSIVE FOR ALL TO "edital_dono" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "links_de_conta_pelas_funcoes" ON "edital"."links_de_conta" AS PERMISSIVE FOR ALL TO "edital_dono" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "sessoes_pelas_funcoes" ON "edital"."sessoes" AS PERMISSIVE FOR ALL TO "edital_dono" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "tentativas_pelas_funcoes" ON "edital"."tentativas" AS PERMISSIVE FOR ALL TO "edital_dono" USING (true) WITH CHECK (true);