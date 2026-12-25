CREATE SCHEMA "edital";
--> statement-breakpoint
CREATE TABLE "edital"."editais" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"situacao" text DEFAULT 'recebido' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "editais_situacao_valida" CHECK (situacao IN ('recebido', 'processando', 'pronto', 'falhou'))
);
--> statement-breakpoint
ALTER TABLE "edital"."editais" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "editais_do_usuario" ON "edital"."editais" AS PERMISSIVE FOR ALL TO "edital_app", "edital_worker" USING (usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid) WITH CHECK (usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid);