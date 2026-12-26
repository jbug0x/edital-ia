CREATE TABLE "edital"."progresso" (
	"edital_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"tarefa" text NOT NULL,
	"data" date NOT NULL,
	"minutos" smallint NOT NULL,
	"terminou_assunto" boolean NOT NULL,
	"tipo" text NOT NULL,
	"materia" text NOT NULL,
	"topico" text,
	"assunto" text NOT NULL,
	"parte" smallint,
	"feita_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "progresso_pk" PRIMARY KEY("edital_id","tarefa"),
	CONSTRAINT "progresso_valido" CHECK (tipo IN ('estudo', 'revisao', 'revisao_geral') AND minutos BETWEEN 1 AND 1440 AND data >= '2000-01-01'
      AND parte >= 1 AND length(tarefa) BETWEEN 1 AND 300 AND length(materia) <= 200 AND length(topico) <= 200 AND length(assunto) <= 2000)
);
--> statement-breakpoint
ALTER TABLE "edital"."progresso" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD COLUMN "dados" jsonb;--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD COLUMN "versao" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD COLUMN "inicio" date;--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD COLUMN "dados_antes" jsonb;--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD COLUMN "mudou_em" date;--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD CONSTRAINT "editais_id_e_dono" UNIQUE("id","usuario_id");--> statement-breakpoint
ALTER TABLE "edital"."progresso" ADD CONSTRAINT "progresso_do_edital" FOREIGN KEY ("edital_id","usuario_id") REFERENCES "edital"."editais"("id","usuario_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "progresso_da_conta" ON "edital"."progresso" USING btree ("usuario_id");--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD CONSTRAINT "editais_dados_validos" CHECK ((dados IS NULL) = (versao = 0) AND versao >= 0
      AND (dados IS NULL OR (jsonb_typeof(dados) = 'object' AND octet_length(dados::text) <= 1000000)));--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD CONSTRAINT "editais_mudanca_valida" CHECK ((dados_antes IS NULL) = (mudou_em IS NULL)
      AND (dados_antes IS NULL OR (jsonb_typeof(dados_antes) = 'object' AND octet_length(dados_antes::text) <= 1000000)));--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD CONSTRAINT "editais_inicio_valido" CHECK (inicio IS NULL OR dados IS NOT NULL);--> statement-breakpoint
CREATE POLICY "progresso_do_usuario" ON "edital"."progresso" AS PERMISSIVE FOR ALL TO "edital_app" USING (usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid) WITH CHECK (usuario_id = NULLIF(current_setting('app.usuario_id', true), '')::uuid);--> statement-breakpoint

-- Daqui para baixo, escrito à mão. FORCE faz a RLS valer também para o dono da tabela.
ALTER TABLE "edital"."progresso" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Sem UPDATE: marcar insere e desmarcar apaga. O worker não chega ao progresso.
GRANT SELECT, INSERT, DELETE ON "edital"."progresso" TO "edital_app";--> statement-breakpoint
-- O worker tinha a tabela inteira. As colunas novas são da pessoa, e ele não precisa delas.
REVOKE SELECT, UPDATE ON "edital"."editais" FROM "edital_worker";--> statement-breakpoint
GRANT SELECT ("id", "usuario_id", "situacao", "criado_em"), UPDATE ("situacao") ON "edital"."editais" TO "edital_worker";--> statement-breakpoint
-- Para a exportação dos dados. A RLS só mostra a própria conta.
GRANT SELECT ("criada_em") ON "edital"."contas" TO "edital_app";--> statement-breakpoint

-- Uso interno. Como edital.conta_da_sessao, mas só lê. Aquela anota o uso, o que trava a sessão, e quem depois
-- mexe na conta pegaria as travas na ordem inversa de edital.abrir_sessao. A ordem é: e-mail, conta, sessões.
CREATE FUNCTION edital.dono_da_sessao(p_sessao bytea) RETURNS TABLE (id uuid, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id, c.email FROM edital.sessoes s JOIN edital.contas c ON c.id = s.usuario_id
  WHERE s.token_hash = p_sessao AND s.expira_em > now() AND s.usada_em > now() - interval '7 days'
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION edital.dono_da_sessao(bytea) FROM PUBLIC;--> statement-breakpoint

-- As duas abaixo substituem as da 0003 com a mesma assinatura, e por isso mantêm dono e permissões. Só muda quem
-- acha a conta.
CREATE OR REPLACE FUNCTION edital.fechar_sessao(p_sessao bytea, p_todas boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_usuario uuid;
BEGIN
  IF p_todas THEN
    SELECT c.id INTO v_usuario FROM edital.dono_da_sessao(p_sessao) c;
    -- Espera uma entrada que esteja no meio, para apagar também a sessão dela.
    PERFORM 1 FROM edital.contas c WHERE c.id = v_usuario FOR NO KEY UPDATE;
    DELETE FROM edital.sessoes s WHERE s.usuario_id = v_usuario;
  END IF;
  DELETE FROM edital.sessoes s WHERE s.token_hash = p_sessao;
END $$;--> statement-breakpoint

-- Derruba todas as sessões, apaga links pendentes e abre uma sessão nova para quem trocou.
CREATE OR REPLACE FUNCTION edital.trocar_senha(p_sessao bytea, p_senha_atual_hash text, p_senha_nova_hash text, p_sessao_nova bytea, p_aparelho bytea)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_usuario uuid;
  v_email text;
BEGIN
  SELECT s.id, s.email INTO v_usuario, v_email FROM edital.dono_da_sessao(p_sessao) s;
  -- A mesma trava dos links, para uma redefinição ao mesmo tempo não deixar link vivo.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_email, 0));
  UPDATE edital.contas c SET senha_hash = p_senha_nova_hash WHERE c.id = v_usuario AND c.senha_hash = p_senha_atual_hash;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM edital.sessoes s WHERE s.usuario_id = v_usuario;
  DELETE FROM edital.aparelhos a WHERE a.usuario_id = v_usuario;
  DELETE FROM edital.links_de_conta l WHERE l.email = v_email;
  PERFORM edital.criar_sessao(v_usuario, p_sessao_nova, p_aparelho);
  RETURN true;
END $$;--> statement-breakpoint

-- Só apaga se a senha conferida ainda for a atual. Sessões, aparelhos, editais e progresso saem em cascata.
CREATE FUNCTION edital.excluir_conta(p_sessao bytea, p_senha_atual_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_usuario uuid;
  v_email text;
BEGIN
  SELECT s.id, s.email INTO v_usuario, v_email FROM edital.dono_da_sessao(p_sessao) s;
  IF NOT FOUND THEN RETURN false; END IF;
  -- A mesma trava dos links, para um pedido ao mesmo tempo não deixar link que recrie a conta.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_email, 0));
  DELETE FROM edital.contas c WHERE c.id = v_usuario AND c.senha_hash = p_senha_atual_hash;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM edital.links_de_conta l WHERE l.email = v_email;
  RETURN true;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION edital.excluir_conta(bytea, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION edital.excluir_conta(bytea, text) TO "edital_app";
