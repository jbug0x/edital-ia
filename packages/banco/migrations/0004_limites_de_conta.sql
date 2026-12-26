-- Edital sem conta não é de ninguém. Com FORCE, o dono da tabela não enxerga as linhas, e o DELETE não
-- acharia nada: por isso a pausa, que só esta transação vê.
ALTER TABLE "edital"."editais" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DELETE FROM "edital"."editais" e WHERE NOT EXISTS (SELECT 1 FROM "edital"."contas" c WHERE c.id = e.usuario_id);--> statement-breakpoint
ALTER TABLE "edital"."editais" ADD CONSTRAINT "editais_usuario_id_contas_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "edital"."contas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "editais_da_conta" ON "edital"."editais" USING btree ("usuario_id");--> statement-breakpoint
ALTER TABLE "edital"."editais" FORCE ROW LEVEL SECURITY;--> statement-breakpoint

-- As funções abaixo substituem as da 0003 com a mesma assinatura, e por isso mantêm as permissões.

-- Desfaz a contagem. Contador que volta a zero é apagado, para não ocupar espaço até vencer.
CREATE OR REPLACE FUNCTION edital.devolver_tentativa(p_chaves bytea[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Uma por vez e na ordem de edital.tentar, para as duas não se travarem.
  FOR i IN 1 .. cardinality(p_chaves) LOOP
    UPDATE edital.tentativas SET quantidade = quantidade - 1 WHERE chave = p_chaves[i] AND quantidade > 0;
  END LOOP;
  DELETE FROM edital.tentativas WHERE chave = ANY (p_chaves) AND quantidade = 0;
END $$;--> statement-breakpoint

-- Conta uma tentativa em todas as chaves ou, se alguma já está no limite, em nenhuma.
-- Devolve 0 se pode seguir, ou os segundos que faltam. A trava da linha ordena os processos.
-- A janela vai até 1 hora: nenhum contador bloqueia alguém ou ocupa espaço por mais tempo que isso.
CREATE OR REPLACE FUNCTION edital.tentar(p_chaves bytea[], p_limites integer[], p_janela_s integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_fim timestamptz;
BEGIN
  -- IS NOT TRUE recusa também o nulo.
  IF (p_janela_s BETWEEN 1 AND 3600 AND cardinality(p_chaves) BETWEEN 1 AND 10
      AND cardinality(p_limites) = cardinality(p_chaves)) IS NOT TRUE THEN
    RAISE EXCEPTION 'Limite de tentativas inválido' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  FOR i IN 1 .. cardinality(p_chaves) LOOP
    IF (p_limites[i] >= 1 AND octet_length(p_chaves[i]) = 32) IS NOT TRUE THEN
      RAISE EXCEPTION 'Limite de tentativas inválido' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    INSERT INTO edital.tentativas AS t (chave, quantidade, expira_em)
    VALUES (p_chaves[i], 1, now() + make_interval(secs => p_janela_s))
    ON CONFLICT (chave) DO UPDATE SET
      quantidade = CASE WHEN t.expira_em <= now() THEN 1 ELSE t.quantidade + 1 END,
      expira_em = CASE WHEN t.expira_em <= now() THEN excluded.expira_em ELSE t.expira_em END
    WHERE t.expira_em <= now() OR t.quantidade < p_limites[i];
    IF NOT FOUND THEN
      SELECT t.expira_em INTO v_fim FROM edital.tentativas t WHERE t.chave = p_chaves[i];
      PERFORM edital.devolver_tentativa(p_chaves[1:i - 1]);
      RETURN greatest(1, ceil(extract(epoch FROM v_fim - now())))::integer;
    END IF;
  END LOOP;
  RETURN 0;
END $$;--> statement-breakpoint

-- Uso interno. Cada conta fica com as 10 sessões e os 10 aparelhos mais novos, contando os que nascem
-- aqui. A validade é fixa desde a criação, por isso ordena pela idade. Quem chama já travou a conta.
CREATE OR REPLACE FUNCTION edital.criar_sessao(p_usuario uuid, p_sessao bytea, p_aparelho bytea) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM edital.sessoes WHERE token_hash IN (
    SELECT s.token_hash FROM edital.sessoes s WHERE s.usuario_id = p_usuario ORDER BY s.expira_em DESC OFFSET 9);
  DELETE FROM edital.aparelhos WHERE token_hash IN (
    SELECT a.token_hash FROM edital.aparelhos a WHERE a.usuario_id = p_usuario ORDER BY a.expira_em DESC OFFSET 9);
  INSERT INTO edital.sessoes (token_hash, usuario_id, expira_em) VALUES (p_sessao, p_usuario, now() + interval '30 days');
  INSERT INTO edital.aparelhos (token_hash, usuario_id, expira_em) VALUES (p_aparelho, p_usuario, now() + interval '180 days');
$$;--> statement-breakpoint

-- Só abre se a senha conferida ainda for a atual: uma troca no meio do caminho vence. A trava põe em fila
-- as entradas da mesma conta, para o teto de sessões valer também entre elas.
CREATE OR REPLACE FUNCTION edital.abrir_sessao(p_usuario uuid, p_senha_hash text, p_sessao bytea, p_aparelho bytea, p_sessao_anterior bytea, p_aparelho_anterior bytea)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM edital.contas c WHERE c.id = p_usuario AND c.senha_hash = p_senha_hash FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM edital.sessoes s WHERE s.token_hash = p_sessao_anterior;
  DELETE FROM edital.aparelhos a WHERE a.token_hash = p_aparelho_anterior AND a.usuario_id = p_usuario;
  PERFORM edital.criar_sessao(p_usuario, p_sessao, p_aparelho);
  RETURN true;
END $$;
