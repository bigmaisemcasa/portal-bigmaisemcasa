-- Cópia do SQL de desenvolvimento homologado, aplicada no Supabase oficial em 21/12/2026.
-- Composições genéricas independentes do cadastro comercial e sem alteração de pedidos.
CREATE TABLE IF NOT EXISTS bigmais_exp.cestas_composicoes_v1 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id text NOT NULL UNIQUE REFERENCES bigmais_exp.produtos(id) ON DELETE RESTRICT,
  versao integer NOT NULL DEFAULT 1 CHECK (versao > 0),
  atualizado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
  atualizado_por uuid NOT NULL
);
CREATE TABLE IF NOT EXISTS bigmais_exp.cestas_composicao_itens_v1 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cesta_id uuid NOT NULL REFERENCES bigmais_exp.cestas_composicoes_v1(id) ON DELETE CASCADE,
  ordem integer NOT NULL CHECK (ordem BETWEEN 1 AND 100),
  descricao_generica text NOT NULL CHECK (length(btrim(descricao_generica)) BETWEEN 2 AND 160),
  quantidade integer NOT NULL CHECK (quantidade BETWEEN 1 AND 1000),
  peso_individual_kg numeric(10,3) NOT NULL CHECK (peso_individual_kg BETWEEN 0 AND 1000),
  volumes_por_unidade integer NOT NULL DEFAULT 1 CHECK (volumes_por_unidade BETWEEN 1 AND 100),
  UNIQUE (cesta_id, ordem)
);
CREATE INDEX IF NOT EXISTS cestas_composicao_itens_cesta_id_idx
  ON bigmais_exp.cestas_composicao_itens_v1(cesta_id,ordem);
ALTER TABLE bigmais_exp.cestas_composicoes_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE bigmais_exp.cestas_composicao_itens_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bigmais_exp.cestas_composicoes_v1 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON bigmais_exp.cestas_composicao_itens_v1 FROM PUBLIC,anon,authenticated;

-- A escrita é estritamente administrativa, sempre revalidada pelo auth.uid() no servidor.
CREATE OR REPLACE FUNCTION bigmais_exp.pode_gerenciar_produtos_v1()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM bigmais_exp.acessos_auth_exp a
    WHERE a.auth_id = (SELECT auth.uid()) AND a.ativo
      AND a.tipo_acesso = 'admin' AND a.perfil = 'admin'
      AND 'consultar' = ANY(a.acoes)
  );
$$;
REVOKE ALL ON FUNCTION bigmais_exp.pode_gerenciar_produtos_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION bigmais_exp.pode_gerenciar_produtos_v1() TO service_role;

CREATE OR REPLACE FUNCTION public.bigmais_exp_produtos_cadastrar_v1(p_registros jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
  r jsonb; v_sku text; v_ean text; v_descricao text;
  v_unidade text; v_departamento text; v_id text;
  v_qtd integer; v_inseridos integer := 0;
BEGIN
  IF NOT bigmais_exp.pode_gerenciar_produtos_v1() THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Cadastro de produtos não autorizado';
  END IF;
  IF p_registros IS NULL OR jsonb_typeof(p_registros)<>'array'
    OR jsonb_array_length(p_registros) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Informe de 1 a 100 produtos por lote';
  END IF;
  -- Serializa novos cadastros desta rota, sem intervir no importador operacional.
  PERFORM pg_catalog.pg_advisory_xact_lock(20261220,1);
  FOR r IN SELECT value FROM jsonb_array_elements(p_registros)
  LOOP
    IF jsonb_typeof(r)<>'object' THEN
      RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Registro de produto inválido';
    END IF;
    v_sku:=btrim(coalesce(r->>'sku',''));
    v_ean:=nullif(btrim(coalesce(r->>'ean','')),'');
    IF v_ean='0' THEN v_ean:=NULL; END IF;
    v_descricao:=btrim(coalesce(r->>'descricao',''));
    v_unidade:=nullif(btrim(coalesce(r->>'unidade','')),'');
    v_departamento:=nullif(btrim(coalesce(r->>'departamento','')),'');
    IF length(v_sku) NOT BETWEEN 1 AND 80 OR v_sku !~ '^[0-9A-Za-z._-]+$'
      OR length(v_descricao) NOT BETWEEN 2 AND 240
      OR length(coalesce(v_ean,''))>80 OR length(coalesce(v_unidade,''))>80
      OR length(coalesce(v_departamento,''))>120 THEN
      RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='SKU, descrição ou outros campos inválidos';
    END IF;
    v_id:='produto-'||v_sku;
    IF EXISTS(SELECT 1 FROM bigmais_exp.produtos p
      WHERE p.id=v_id OR bigmais_exp.normalizar_codigo_produto_exp(p.sku)=bigmais_exp.normalizar_codigo_produto_exp(v_sku)) THEN
      RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='SKU já cadastrado: '||v_sku;
    END IF;
    -- EAN igual a 0 no legado representa código não informado; nunca é imposto como UNIQUE.
    IF v_ean IS NOT NULL AND EXISTS(SELECT 1 FROM bigmais_exp.produtos p
      WHERE bigmais_exp.normalizar_codigo_produto_exp(p.ean)=bigmais_exp.normalizar_codigo_produto_exp(v_ean)) THEN
      RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='EAN já cadastrado: '||v_ean;
    END IF;
    INSERT INTO bigmais_exp.produtos(id,sku,ean,descricao,unidade,departamento)
      VALUES (v_id,v_sku,v_ean,v_descricao,v_unidade,v_departamento);
    v_inseridos:=v_inseridos+1;
  END LOOP;
  RETURN jsonb_build_object('sucesso',true,'inseridos',v_inseridos);
END;
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_produtos_cadastrar_v1(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_produtos_cadastrar_v1(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_cestas_listar_v1(p_busca text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
  SELECT CASE WHEN bigmais_exp.pode_catalogo_exp() THEN
    (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'produto_id',c.produto_id,'versao',c.versao,
      'sku',p.sku,'descricao',p.descricao,
      'itens',(SELECT count(*) FROM bigmais_exp.cestas_composicao_itens_v1 i WHERE i.cesta_id=c.id),
      'volumes',(SELECT coalesce(sum(i.quantidade*i.volumes_por_unidade),0) FROM bigmais_exp.cestas_composicao_itens_v1 i WHERE i.cesta_id=c.id),
      'peso_kg',(SELECT coalesce(sum(i.quantidade*i.peso_individual_kg),0) FROM bigmais_exp.cestas_composicao_itens_v1 i WHERE i.cesta_id=c.id)
    ) ORDER BY p.descricao),'[]'::jsonb)
    FROM bigmais_exp.cestas_composicoes_v1 c
    JOIN bigmais_exp.produtos p ON p.id=c.produto_id
    WHERE nullif(btrim(p_busca),'') IS NULL
       OR strpos(lower(p.descricao),lower(btrim(p_busca)))>0
       OR strpos(lower(p.sku),lower(btrim(p_busca)))>0)
  ELSE null END
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_cestas_listar_v1(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_cestas_listar_v1(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_cestas_consultar_v1(p_produto_id text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE v_saida jsonb;
BEGIN
  IF NOT bigmais_exp.pode_catalogo_exp() THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Consulta de cestas não autorizada';
  END IF;
  SELECT jsonb_build_object(
    'produto_id',p.id,'sku',p.sku,'descricao',p.descricao,
    'versao',coalesce(c.versao,0),
    'itens',coalesce(
      (SELECT jsonb_agg(jsonb_build_object(
        'ordem',i.ordem,'descricao_generica',i.descricao_generica,
        'quantidade',i.quantidade,'peso_individual_kg',i.peso_individual_kg,
        'volumes_por_unidade',i.volumes_por_unidade
      ) ORDER BY i.ordem) FROM bigmais_exp.cestas_composicao_itens_v1 i WHERE i.cesta_id=c.id),'[]'::jsonb))
  INTO v_saida
  FROM bigmais_exp.produtos p LEFT JOIN bigmais_exp.cestas_composicoes_v1 c ON c.produto_id=p.id
  WHERE p.id=p_produto_id;
  IF v_saida IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Produto não localizado';
  END IF;
  RETURN v_saida;
END;
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_cestas_consultar_v1(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_cestas_consultar_v1(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_cestas_gravar_v1(p_produto_id text,p_versao integer,p_itens jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
  v_cesta uuid; v_versao integer; r jsonb; v_ordem integer:=0;
  v_descricao text; v_qtd integer; v_peso numeric(10,3); v_volumes integer;
BEGIN
  IF NOT bigmais_exp.pode_gerenciar_produtos_v1() THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Alteração de cestas não autorizada';
  END IF;
  IF p_produto_id IS NULL OR length(p_produto_id)>160 OR p_versao IS NULL OR p_versao<0
    OR p_itens IS NULL OR jsonb_typeof(p_itens)<>'array'
    OR jsonb_array_length(p_itens) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Cesta ou composição inválida';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM bigmais_exp.produtos WHERE id=p_produto_id) THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Cesta não localizada no catálogo';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_produto_id));
  SELECT id,versao INTO v_cesta,v_versao FROM bigmais_exp.cestas_composicoes_v1
    WHERE produto_id=p_produto_id FOR UPDATE;
  IF v_cesta IS NULL THEN
    IF p_versao<>0 THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='A cesta foi modificada; recarregue'; END IF;
    INSERT INTO bigmais_exp.cestas_composicoes_v1(produto_id,atualizado_por)
      VALUES(p_produto_id,auth.uid()) RETURNING id,versao INTO v_cesta,v_versao;
  ELSE
    IF p_versao<>v_versao THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='A cesta foi modificada; recarregue'; END IF;
    UPDATE bigmais_exp.cestas_composicoes_v1
      SET versao=versao+1,atualizado_em=clock_timestamp(),atualizado_por=auth.uid()
      WHERE id=v_cesta RETURNING versao INTO v_versao;
    DELETE FROM bigmais_exp.cestas_composicao_itens_v1 WHERE cesta_id=v_cesta;
  END IF;
  FOR r IN SELECT value FROM jsonb_array_elements(p_itens)
  LOOP
    v_ordem:=v_ordem+1;
    IF jsonb_typeof(r)<>'object' THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Item inválido'; END IF;
    v_descricao:=btrim(coalesce(r->>'descricao_generica',''));
    IF length(v_descricao) NOT BETWEEN 2 AND 160 OR NOT coalesce((r->>'quantidade')~'^[0-9]{1,4}$',false)
       OR NOT coalesce((r->>'volumes_por_unidade')~'^[0-9]{1,3}$',false)
       OR NOT coalesce((r->>'peso_individual_kg')~'^[0-9]{1,4}([.][0-9]{1,3})?$',false)
    THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Confira quantidades, volumes e pesos dos itens'; END IF;
    v_qtd:=(r->>'quantidade')::integer;
    v_peso:=(r->>'peso_individual_kg')::numeric;
    v_volumes:=(r->>'volumes_por_unidade')::integer;
    INSERT INTO bigmais_exp.cestas_composicao_itens_v1
      (cesta_id,ordem,descricao_generica,quantidade,peso_individual_kg,volumes_por_unidade)
      VALUES(v_cesta,v_ordem,v_descricao,v_qtd,v_peso,v_volumes);
  END LOOP;
  RETURN jsonb_build_object('sucesso',true,'produto_id',p_produto_id,'versao',v_versao,
    'itens',v_ordem,
    'volumes',(SELECT sum(quantidade*volumes_por_unidade) FROM bigmais_exp.cestas_composicao_itens_v1 WHERE cesta_id=v_cesta),
    'peso_kg',(SELECT sum(quantidade*peso_individual_kg) FROM bigmais_exp.cestas_composicao_itens_v1 WHERE cesta_id=v_cesta));
END;
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_cestas_gravar_v1(text,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_cestas_gravar_v1(text,integer,jsonb) TO authenticated;
