-- FORCE faz a RLS valer também para o dono da tabela.
ALTER TABLE "edital"."editais" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT USAGE ON SCHEMA "edital" TO "edital_app", "edital_worker";--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "edital"."editais" TO "edital_app";--> statement-breakpoint
GRANT SELECT, UPDATE ON "edital"."editais" TO "edital_worker";
