CREATE TABLE "edital"."envios" (
	"edital_id" uuid PRIMARY KEY NOT NULL,
	"usuario_id" uuid NOT NULL,
	"enviado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "edital"."envios" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "edital"."paginas" (
	"edital_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"numero" smallint NOT NULL,
	"origem" text NOT NULL,
	"texto" text NOT NULL,
	CONSTRAINT "paginas_pk" PRIMARY KEY("edital_id","numero"),
	CONSTRAINT "paginas_validas" CHECK (numero >= 1 AND origem IN ('texto', 'ocr', 'vazia') AND octet_length(texto) <= 2097152)
);
--> statement-breakpoint
ALTER TABLE "edital"."paginas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD COLUMN "falha" text;--> statement-breakpoint
ALTER TABLE "edital"."envios" ADD CONSTRAINT "envios_usuario_id_contas_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "edital"."contas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edital"."paginas" ADD CONSTRAINT "paginas_do_edital" FOREIGN KEY ("edital_id","usuario_id") REFERENCES "edital"."editais"("id","usuario_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "envios_da_conta" ON "edital"."envios" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "paginas_da_conta" ON "edital"."paginas" USING btree ("usuario_id");--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD CONSTRAINT "editais_falha_valida" CHECK ((falha IS NULL OR situacao = 'falhou') AND falha IN
      ('nao_e_pdf', 'grande_demais', 'paginas_demais', 'ocr_demais', 'protegido_por_senha', 'corrompido', 'tempo_esgotado', 'falha_interna'));--> statement-breakpoint
CREATE POLICY "editais_da_limpeza" ON "edital"."editais" AS PERMISSIVE FOR ALL TO "edital_dono" USING (current_setting('app.limpeza', true) = '1' AND dados IS NULL) WITH CHECK (current_setting('app.limpeza', true) = '1' AND dados IS NULL);--> statement-breakpoint
CREATE POLICY "envios_do_usuario" ON "edital"."envios" AS PERMISSIVE FOR ALL TO "edital_app" USING (usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid) WITH CHECK (usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "envios_da_limpeza" ON "edital"."envios" AS PERMISSIVE FOR ALL TO "edital_dono" USING (current_setting('app.limpeza', true) = '1') WITH CHECK (current_setting('app.limpeza', true) = '1');--> statement-breakpoint
CREATE POLICY "paginas_do_usuario" ON "edital"."paginas" AS PERMISSIVE FOR ALL TO "edital_app", "edital_worker" USING (usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid) WITH CHECK (usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid);--> statement-breakpoint

-- Daqui para baixo, escrito à mão. FORCE faz a RLS valer também para o dono da tabela.
ALTER TABLE "edital"."paginas" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "edital"."envios" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- O site só lê o texto: ele sai junto com o edital, em cascata. O worker só grava, uma vez por edital.
GRANT SELECT ON "edital"."paginas" TO "edital_app";--> statement-breakpoint
GRANT INSERT ON "edital"."paginas" TO "edital_worker";--> statement-breakpoint
GRANT UPDATE ("falha") ON "edital"."editais" TO "edital_worker";--> statement-breakpoint
GRANT SELECT, INSERT ON "edital"."envios" TO "edital_app";--> statement-breakpoint

-- Chamada pelo worker de hora em hora. Só mexe em edital que ninguém concluiu, por causa das políticas "_da_limpeza".
-- Recebe os ids dos PDFs que estão no disco e devolve os que ainda serão lidos: os outros podem ser apagados.
CREATE FUNCTION edital.limpar_leituras(p_arquivos uuid[]) RETURNS SETOF uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM set_config('app.limpeza', '1', true);
  -- Com 23 horas, a limpeza de hora em hora não deixa nenhum PDF passar de 24.
  UPDATE edital.editais SET situacao = 'falhou', falha = 'tempo_esgotado'
    WHERE situacao IN ('recebido', 'processando') AND criado_em < now() - interval '23 hours';
  DELETE FROM edital.editais WHERE dados IS NULL AND criado_em < now() - interval '7 days';
  DELETE FROM edital.envios WHERE enviado_em < now() - interval '24 hours';
  RETURN QUERY SELECT e.id FROM edital.editais e
    WHERE e.id = ANY (p_arquivos) AND e.situacao IN ('recebido', 'processando');
  PERFORM set_config('app.limpeza', '', true);
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION edital.limpar_leituras(uuid[]) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION edital.limpar_leituras(uuid[]) TO "edital_worker";
