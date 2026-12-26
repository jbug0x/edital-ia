-- FORCE faz a RLS valer também para o dono das tabelas.
ALTER TABLE "edital"."contas" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "edital"."sessoes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "edital"."aparelhos" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "edital"."links_de_conta" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "edital"."tentativas" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- comUsuario confere se a conta existe. Nenhuma outra coluna é legível, nem na própria linha.
GRANT SELECT (id) ON "edital"."contas" TO "edital_app", "edital_worker";--> statement-breakpoint

-- As funções abaixo rodam como edital_dono. São o único acesso do site às contas antes do login:
-- cada uma responde sobre um e-mail ou um token, e nenhuma lista contas.

-- Conta uma tentativa em cada chave, na ordem, e para na primeira que já está no limite.
-- Devolve 0 se pode seguir, ou os segundos que faltam. A trava da linha ordena os processos.
CREATE FUNCTION edital.tentar(p_chaves bytea[], p_limites integer[], p_janela_s integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_fim timestamptz;
BEGIN
  FOR i IN 1 .. cardinality(p_chaves) LOOP
    INSERT INTO edital.tentativas AS t (chave, quantidade, expira_em)
    VALUES (p_chaves[i], 1, now() + make_interval(secs => p_janela_s))
    ON CONFLICT (chave) DO UPDATE SET
      quantidade = CASE WHEN t.expira_em <= now() THEN 1 ELSE t.quantidade + 1 END,
      expira_em = CASE WHEN t.expira_em <= now() THEN excluded.expira_em ELSE t.expira_em END
    WHERE t.expira_em <= now() OR t.quantidade < p_limites[i];
    IF NOT FOUND THEN
      SELECT t.expira_em INTO v_fim FROM edital.tentativas t WHERE t.chave = p_chaves[i];
      RETURN greatest(1, ceil(extract(epoch FROM v_fim - now())))::integer;
    END IF;
  END LOOP;
  RETURN 0;
END $$;--> statement-breakpoint

-- Desfaz a contagem de uma tentativa que não foi erro de senha.
CREATE FUNCTION edital.devolver_tentativa(p_chaves bytea[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Uma por vez e na ordem de edital.tentar, para as duas não se travarem.
  FOR i IN 1 .. cardinality(p_chaves) LOOP
    UPDATE edital.tentativas SET quantidade = quantidade - 1 WHERE chave = p_chaves[i] AND quantidade > 0;
  END LOOP;
END $$;--> statement-breakpoint

-- Uso interno: ninguém recebe permissão de chamar.
CREATE FUNCTION edital.criar_sessao(p_usuario uuid, p_sessao bytea, p_aparelho bytea) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO edital.sessoes (token_hash, usuario_id, expira_em) VALUES (p_sessao, p_usuario, now() + interval '30 days');
  INSERT INTO edital.aparelhos (token_hash, usuario_id, expira_em) VALUES (p_aparelho, p_usuario, now() + interval '180 days');
$$;--> statement-breakpoint

-- Uso interno. Gasta o link e apaga os outros do mesmo e-mail. A trava deixa um pedido por e-mail de cada vez.
CREATE FUNCTION edital.gastar_link(p_token bytea, p_finalidade text) RETURNS edital.links_de_conta
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_email text;
  v_link edital.links_de_conta;
BEGIN
  SELECT l.email INTO v_email FROM edital.links_de_conta l WHERE l.token_hash = p_token;
  IF NOT FOUND THEN RETURN NULL; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_email, 0));
  DELETE FROM edital.links_de_conta l
    WHERE l.token_hash = p_token AND l.finalidade = p_finalidade AND l.expira_em > now()
    RETURNING l.* INTO v_link;
  IF NOT FOUND THEN RETURN NULL; END IF;
  DELETE FROM edital.links_de_conta l WHERE l.email = v_email;
  RETURN v_link;
END $$;--> statement-breakpoint

CREATE FUNCTION edital.conta_para_entrar(p_email text, p_aparelho bytea)
RETURNS TABLE (id uuid, senha_hash text, aparelho_conhecido boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id, c.senha_hash, EXISTS (
    SELECT 1 FROM edital.aparelhos a WHERE a.token_hash = p_aparelho AND a.usuario_id = c.id AND a.expira_em > now())
  FROM edital.contas c WHERE c.email = p_email
$$;--> statement-breakpoint

-- Só abre se a senha conferida ainda for a atual: uma troca no meio do caminho vence.
CREATE FUNCTION edital.abrir_sessao(p_usuario uuid, p_senha_hash text, p_sessao bytea, p_aparelho bytea, p_sessao_anterior bytea, p_aparelho_anterior bytea)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM edital.contas c WHERE c.id = p_usuario AND c.senha_hash = p_senha_hash FOR SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM edital.sessoes s WHERE s.token_hash = p_sessao_anterior;
  DELETE FROM edital.aparelhos a WHERE a.token_hash = p_aparelho_anterior AND a.usuario_id = p_usuario;
  PERFORM edital.criar_sessao(p_usuario, p_sessao, p_aparelho);
  RETURN true;
END $$;--> statement-breakpoint

-- Sessão que passou da validade ou ficou 7 dias sem uso não volta. O uso é anotado no máximo a cada hora.
CREATE FUNCTION edital.conta_da_sessao(p_sessao bytea) RETURNS TABLE (id uuid, email text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  UPDATE edital.sessoes s SET usada_em = now()
    WHERE s.token_hash = p_sessao AND s.expira_em > now()
      AND s.usada_em > now() - interval '7 days' AND s.usada_em < now() - interval '1 hour';
  RETURN QUERY SELECT c.id, c.email FROM edital.sessoes s JOIN edital.contas c ON c.id = s.usuario_id
    WHERE s.token_hash = p_sessao AND s.expira_em > now() AND s.usada_em > now() - interval '7 days';
END $$;--> statement-breakpoint

CREATE FUNCTION edital.fechar_sessao(p_sessao bytea, p_todas boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_usuario uuid;
BEGIN
  IF p_todas THEN
    SELECT c.id INTO v_usuario FROM edital.conta_da_sessao(p_sessao) c;
    -- Espera uma entrada que esteja no meio, para apagar também a sessão dela.
    PERFORM 1 FROM edital.contas c WHERE c.id = v_usuario FOR NO KEY UPDATE;
    DELETE FROM edital.sessoes s WHERE s.usuario_id = v_usuario;
  END IF;
  DELETE FROM edital.sessoes s WHERE s.token_hash = p_sessao;
END $$;--> statement-breakpoint

-- Devolve false, e não cria nada, se o e-mail já tem conta.
CREATE FUNCTION edital.pedir_cadastro(p_email text, p_senha_hash text, p_token bytea) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_email, 0));
  IF EXISTS (SELECT 1 FROM edital.contas c WHERE c.email = p_email) THEN RETURN false; END IF;
  INSERT INTO edital.links_de_conta (token_hash, finalidade, email, senha_hash, expira_em)
  VALUES (p_token, 'cadastro', p_email, p_senha_hash, now() + interval '24 hours');
  RETURN true;
END $$;--> statement-breakpoint

-- Vale também para cadastro ainda sem confirmação: quem abre o link prova que o e-mail é seu.
-- Sem isso, um estranho gastaria os e-mails de confirmação de alguém e impediria o cadastro.
CREATE FUNCTION edital.pedir_redefinicao(p_email text, p_token bytea) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_usuario uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_email, 0));
  SELECT c.id INTO v_usuario FROM edital.contas c WHERE c.email = p_email;
  IF NOT FOUND AND NOT EXISTS (
    SELECT 1 FROM edital.links_de_conta l WHERE l.email = p_email AND l.finalidade = 'cadastro' AND l.expira_em > now()
  ) THEN RETURN false; END IF;
  INSERT INTO edital.links_de_conta (token_hash, finalidade, email, usuario_id, expira_em)
  VALUES (p_token, 'redefinicao', p_email, v_usuario, now() + interval '30 minutes');
  RETURN true;
END $$;--> statement-breakpoint

-- Olha o link sem gastar, para não calcular o hash da senha à toa.
CREATE FUNCTION edital.ler_link(p_token bytea, p_finalidade text) RETURNS TABLE (email text, senha_hash text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT l.email, l.senha_hash FROM edital.links_de_conta l
  WHERE l.token_hash = p_token AND l.finalidade = p_finalidade AND l.expira_em > now()
$$;--> statement-breakpoint

CREATE FUNCTION edital.confirmar_cadastro(p_token bytea, p_sessao bytea, p_aparelho bytea) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_link edital.links_de_conta := edital.gastar_link(p_token, 'cadastro');
  v_usuario uuid;
BEGIN
  IF v_link.email IS NULL THEN RETURN false; END IF;
  INSERT INTO edital.contas (email, senha_hash) VALUES (v_link.email, v_link.senha_hash)
    ON CONFLICT (email) DO NOTHING RETURNING id INTO v_usuario;
  IF v_usuario IS NULL THEN RETURN false; END IF;
  PERFORM edital.criar_sessao(v_usuario, p_sessao, p_aparelho);
  RETURN true;
END $$;--> statement-breakpoint

-- Derruba todas as sessões e não abre outra: a pessoa entra com a senha nova. O aparelho fica conhecido,
-- para ela conseguir entrar mesmo com a conta sob ataque. Devolve o e-mail, ou nulo se o link não vale.
CREATE FUNCTION edital.redefinir_senha(p_token bytea, p_senha_hash text, p_aparelho bytea) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_link edital.links_de_conta := edital.gastar_link(p_token, 'redefinicao');
  v_usuario uuid;
BEGIN
  IF v_link.email IS NULL THEN RETURN NULL; END IF;
  INSERT INTO edital.contas AS c (email, senha_hash) VALUES (v_link.email, p_senha_hash)
    ON CONFLICT (email) DO UPDATE SET senha_hash = excluded.senha_hash RETURNING c.id INTO v_usuario;
  DELETE FROM edital.sessoes s WHERE s.usuario_id = v_usuario;
  DELETE FROM edital.aparelhos a WHERE a.usuario_id = v_usuario;
  INSERT INTO edital.aparelhos (token_hash, usuario_id, expira_em) VALUES (p_aparelho, v_usuario, now() + interval '180 days');
  RETURN v_link.email;
END $$;--> statement-breakpoint

CREATE FUNCTION edital.senha_da_sessao(p_sessao bytea) RETURNS TABLE (email text, senha_hash text)
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.email, c.senha_hash FROM edital.conta_da_sessao(p_sessao) s JOIN edital.contas c ON c.id = s.id
$$;--> statement-breakpoint

-- Derruba todas as sessões, apaga links pendentes e abre uma sessão nova para quem trocou.
CREATE FUNCTION edital.trocar_senha(p_sessao bytea, p_senha_atual_hash text, p_senha_nova_hash text, p_sessao_nova bytea, p_aparelho bytea)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_usuario uuid;
  v_email text;
BEGIN
  SELECT s.id, s.email INTO v_usuario, v_email FROM edital.conta_da_sessao(p_sessao) s;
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

-- Apaga o que venceu. Chamada pelo worker de hora em hora.
CREATE FUNCTION edital.limpar_contas() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM edital.sessoes WHERE expira_em <= now() OR usada_em <= now() - interval '7 days';
  DELETE FROM edital.aparelhos WHERE expira_em <= now();
  DELETE FROM edital.links_de_conta WHERE expira_em <= now();
  DELETE FROM edital.tentativas WHERE expira_em <= now();
$$;--> statement-breakpoint

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA "edital" FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION
  edital.tentar(bytea[], integer[], integer),
  edital.devolver_tentativa(bytea[]),
  edital.conta_para_entrar(text, bytea),
  edital.abrir_sessao(uuid, text, bytea, bytea, bytea, bytea),
  edital.conta_da_sessao(bytea),
  edital.fechar_sessao(bytea, boolean),
  edital.pedir_cadastro(text, text, bytea),
  edital.pedir_redefinicao(text, bytea),
  edital.ler_link(bytea, text),
  edital.confirmar_cadastro(bytea, bytea, bytea),
  edital.redefinir_senha(bytea, text, bytea),
  edital.senha_da_sessao(bytea),
  edital.trocar_senha(bytea, text, text, bytea, bytea)
TO "edital_app";--> statement-breakpoint
GRANT EXECUTE ON FUNCTION edital.limpar_contas() TO "edital_worker";
