-- DEV: equivalências aprovadas explicitamente; sem alterar pedidos.
CREATE TABLE IF NOT EXISTS bigmais_exp.composicao_equivalencias_grupos_v1 (
  nome text PRIMARY KEY CHECK (length(nome) BETWEEN 2 AND 100),
  unidade text NOT NULL CHECK (unidade IN ('G','ML','UN'))
);
CREATE TABLE IF NOT EXISTS bigmais_exp.composicao_equivalencias_v1 (
  tipo text NOT NULL CHECK(tipo IN ('COMPONENTE','SKU')),
  chave text NOT NULL CHECK(length(chave) BETWEEN 1 AND 160),
  grupo text NOT NULL REFERENCES bigmais_exp.composicao_equivalencias_grupos_v1(nome),
  conteudo numeric(15,3) NOT NULL CHECK(conteudo>0 AND conteudo<=1000000),
  ativo boolean NOT NULL DEFAULT true,
  versao integer NOT NULL DEFAULT 1 CHECK(versao>0),
  atualizado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
  atualizado_por uuid NOT NULL,
  PRIMARY KEY(tipo,chave)
);
CREATE TABLE IF NOT EXISTS bigmais_exp.composicao_equivalencias_auditoria_v1 (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ocorrido_em timestamptz NOT NULL DEFAULT clock_timestamp(),
  usuario uuid NOT NULL,
  antes jsonb,
  depois jsonb NOT NULL
);
ALTER TABLE bigmais_exp.composicao_equivalencias_grupos_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE bigmais_exp.composicao_equivalencias_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE bigmais_exp.composicao_equivalencias_auditoria_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bigmais_exp.composicao_equivalencias_grupos_v1,bigmais_exp.composicao_equivalencias_v1,bigmais_exp.composicao_equivalencias_auditoria_v1 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION bigmais_exp.composicao_equivalencias_admin_v1(p_acao text,p_dados jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb; t text; k text; g text; u text; v numeric; rev integer; ativo_novo boolean; anterior jsonb; depois jsonb; versao_atual integer; unidade_atual text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso negado'; END IF;
  PERFORM bigmais_exp.cargo_exigir_sessao_v1();
  c:=public.bigmais_exp_contexto_acesso();
  IF c->>'perfil' IS DISTINCT FROM 'admin' OR NOT (coalesce(c->'acoes','[]'::jsonb) ?& ARRAY['consultar_produtos','gerenciar_cestas']) THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Equivalências não autorizadas';
  END IF;
  IF p_acao='listar' THEN
    RETURN jsonb_build_object(
      'grupos',coalesce((SELECT jsonb_agg(to_jsonb(gr) ORDER BY gr.nome) FROM bigmais_exp.composicao_equivalencias_grupos_v1 gr),'[]'::jsonb),
      'componentes',coalesce((SELECT jsonb_agg(s.descricao_generica ORDER BY s.descricao_generica) FROM (SELECT DISTINCT descricao_generica FROM bigmais_exp.cestas_composicao_itens_v1) s),'[]'::jsonb),
      'registros',coalesce((SELECT jsonb_agg(to_jsonb(e)-'atualizado_por' ORDER BY e.grupo,e.tipo,e.chave) FROM bigmais_exp.composicao_equivalencias_v1 e),'[]'::jsonb));
  END IF;
  IF p_acao IS DISTINCT FROM 'salvar' OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Operação inválida'; END IF;
  t:=p_dados->>'tipo'; k:=btrim(p_dados->>'chave'); g:=lower(btrim(p_dados->>'grupo')); u:=p_dados->>'unidade';
  v:=(p_dados->>'conteudo')::numeric; rev:=(p_dados->>'versao')::int; ativo_novo:=(p_dados->>'ativo')::boolean;
  IF t IS NULL OR t NOT IN ('COMPONENTE','SKU') OR k IS NULL OR length(k) NOT BETWEEN 1 AND 160 OR g IS NULL OR length(g) NOT BETWEEN 2 AND 100 OR u IS NULL OR u NOT IN ('G','ML','UN') OR v IS NULL OR v<=0 OR v>1000000 OR v<>round(v,3) OR rev IS NULL OR rev<0 OR ativo_novo IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Dados inválidos';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('composicao_equivalencias_v1'));
  SELECT to_jsonb(e),e.versao INTO anterior,versao_atual FROM bigmais_exp.composicao_equivalencias_v1 e WHERE e.tipo=t AND e.chave=k;
  IF coalesce(versao_atual,0)<>rev THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Cadastro alterado. Reconsulte.'; END IF;
  IF ativo_novo AND t='COMPONENTE' AND NOT EXISTS(SELECT 1 FROM bigmais_exp.cestas_composicao_itens_v1 i WHERE i.descricao_generica=k) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Componente inexistente'; END IF;
  IF ativo_novo AND t='SKU' AND (SELECT count(*) FROM bigmais_exp.produtos p WHERE p.sku=k AND upper(p.unidade) IN ('UN','UNIDADE'))<>1 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='SKU de embalagem não identificado de forma única'; END IF;
  IF ativo_novo AND t='SKU' AND EXISTS(SELECT 1 FROM bigmais_exp.produtos p JOIN bigmais_exp.cestas_composicoes_v1 c ON c.produto_id=p.id WHERE p.sku=k) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Uma composição não pode ser componente equivalente'; END IF;
  INSERT INTO bigmais_exp.composicao_equivalencias_grupos_v1(nome,unidade) VALUES(g,u) ON CONFLICT(nome) DO NOTHING;
  SELECT unidade INTO unidade_atual FROM bigmais_exp.composicao_equivalencias_grupos_v1 WHERE nome=g;
  IF unidade_atual IS DISTINCT FROM u THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Unidade do grupo é fixa'; END IF;
  INSERT INTO bigmais_exp.composicao_equivalencias_v1(tipo,chave,grupo,conteudo,ativo,versao,atualizado_por)
    VALUES(t,k,g,v,ativo_novo,rev+1,auth.uid())
    ON CONFLICT(tipo,chave) DO UPDATE SET grupo=excluded.grupo,conteudo=excluded.conteudo,ativo=excluded.ativo,versao=excluded.versao,atualizado_por=excluded.atualizado_por,atualizado_em=clock_timestamp()
    RETURNING to_jsonb(composicao_equivalencias_v1.*) INTO depois;
  INSERT INTO bigmais_exp.composicao_equivalencias_auditoria_v1(usuario,antes,depois) VALUES(auth.uid(),anterior,depois);
  RETURN jsonb_build_object('sucesso',true,'versao',rev+1);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.composicao_equivalencias_admin_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION bigmais_exp.composicao_equivalencias_admin_v1(text,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.bigmais_exp_composicao_equivalencias_v1(p_acao text,p_dados jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT bigmais_exp.composicao_equivalencias_admin_v1(p_acao,p_dados);
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_composicao_equivalencias_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_composicao_equivalencias_v1(text,jsonb) TO authenticated;
