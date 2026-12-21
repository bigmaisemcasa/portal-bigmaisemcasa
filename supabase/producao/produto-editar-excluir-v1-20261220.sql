-- Gestão cautelosa do catálogo experimental. Nenhum objeto do portal oficial é alterado.
-- SKU e ID não podem ser modificados. Exclusão física é permitida SOMENTE
-- quando não houver vínculo conhecido. Antes/depois são auditados.
CREATE TABLE IF NOT EXISTS bigmais_exp.produtos_gestao_auditoria_v1 (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  produto_id text NOT NULL,
  sku text NOT NULL,
  acao text NOT NULL CHECK (acao IN ('EDITAR','EXCLUIR')),
  dados_antes jsonb NOT NULL,
  dados_depois jsonb,
  usuario_id uuid NOT NULL,
  ocorrido_em timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE bigmais_exp.produtos_gestao_auditoria_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bigmais_exp.produtos_gestao_auditoria_v1 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE bigmais_exp.produtos_gestao_auditoria_v1_id_seq FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION bigmais_exp.produto_vinculos_de_exclusao_v1(
 p_id text,p_sku text,p_ean text
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE v_bloqueios jsonb:='[]'::jsonb;v_norm text;v_ean text;
BEGIN
  v_norm:=bigmais_exp.normalizar_codigo_produto_exp(p_sku);
  v_ean:=CASE WHEN nullif(btrim(p_ean),'') IS NULL OR btrim(p_ean)='0'
    THEN NULL ELSE bigmais_exp.normalizar_codigo_produto_exp(p_ean) END;
  IF EXISTS(SELECT 1 FROM bigmais_exp.cestas_composicoes_v1 c WHERE c.produto_id=p_id) THEN
    v_bloqueios:=v_bloqueios||jsonb_build_array('Composição de cesta');
  END IF;
  IF EXISTS(
    SELECT 1 FROM bigmais_exp.pedidos_itens i
    WHERE i.produto_id=p_id
      OR bigmais_exp.normalizar_codigo_produto_exp(i.sku)=v_norm
      OR (v_ean IS NOT NULL AND bigmais_exp.normalizar_codigo_produto_exp(i.ean)=v_ean)
  ) THEN
    v_bloqueios:=v_bloqueios||jsonb_build_array('Itens de pedidos');
  END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_grupos_produtos_v1 x
    WHERE bigmais_exp.normalizar_codigo_produto_exp(x.sku)=v_norm) THEN
    v_bloqueios:=v_bloqueios||jsonb_build_array('Grupos de produção');
  END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.pereciveis_acougue x
    WHERE bigmais_exp.normalizar_codigo_produto_exp(x.sku)=v_norm) THEN
    v_bloqueios:=v_bloqueios||jsonb_build_array('Cadastro de perecíveis do açougue');
  END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_avulsas x
    WHERE bigmais_exp.normalizar_codigo_produto_exp(x.sku)=v_norm
      OR (v_ean IS NOT NULL AND bigmais_exp.normalizar_codigo_produto_exp(x.ean)=v_ean)) THEN
    v_bloqueios:=v_bloqueios||jsonb_build_array('Registros avulsos do açougue');
  END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes x
    WHERE bigmais_exp.normalizar_codigo_produto_exp(x.sku)=v_norm
      OR (v_ean IS NOT NULL AND bigmais_exp.normalizar_codigo_produto_exp(x.ean)=v_ean)) THEN
    v_bloqueios:=v_bloqueios||jsonb_build_array('Sugestões do açougue');
  END IF;
  RETURN v_bloqueios;
END;$$;
REVOKE ALL ON FUNCTION bigmais_exp.produto_vinculos_de_exclusao_v1(text,text,text)
  FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_produto_detalhar_v1(p_id text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE v_row bigmais_exp.produtos%ROWTYPE;v_bloqueios jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT bigmais_exp.pode_gerenciar_produtos_v1() THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Gestão de produtos não autorizada';
  END IF;
  IF nullif(btrim(p_id),'') IS NULL OR length(p_id)>160 THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Identificador de produto inválido';
  END IF;
  SELECT * INTO v_row FROM bigmais_exp.produtos WHERE id=p_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Produto não encontrado. Atualize a consulta'; END IF;
  v_bloqueios:=bigmais_exp.produto_vinculos_de_exclusao_v1(v_row.id,v_row.sku,v_row.ean);
  RETURN jsonb_build_object(
    'produto',jsonb_build_object(
      'id',v_row.id,'sku',v_row.sku,'ean',coalesce(v_row.ean,''),
      'descricao',v_row.descricao,'unidade',coalesce(v_row.unidade,''),
      'departamento',coalesce(v_row.departamento,'')),
    'bloqueios',v_bloqueios,
    'pode_excluir',jsonb_array_length(v_bloqueios)=0
  );
END;$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_produto_detalhar_v1(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_produto_detalhar_v1(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_produto_atualizar_v1(
 p_id text,p_original jsonb,p_novos jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE v_row bigmais_exp.produtos%ROWTYPE;v_antes jsonb;
 v_descricao text;v_ean text;v_unidade text;v_departamento text;
BEGIN
  IF auth.uid() IS NULL OR NOT bigmais_exp.pode_gerenciar_produtos_v1() THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Edição de produtos não autorizada';
  END IF;
  IF nullif(btrim(p_id),'') IS NULL OR length(p_id)>160
    OR jsonb_typeof(p_original) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_novos) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Dados de edição inválidos';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(20261220,1);
  SELECT * INTO v_row FROM bigmais_exp.produtos WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Produto não encontrado. Reconsulte'; END IF;
  v_antes:=jsonb_build_object('id',v_row.id,'sku',v_row.sku,'ean',coalesce(v_row.ean,''),
    'descricao',v_row.descricao,'unidade',coalesce(v_row.unidade,''),
    'departamento',coalesce(v_row.departamento,''));
  IF v_antes<>p_original THEN
    RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='O produto foi alterado em outra sessão. Reabra para conferir antes de salvar';
  END IF;
  IF (p_novos->>'sku') IS DISTINCT FROM v_row.sku THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='SKU é o identificador estável e não pode ser alterado';
  END IF;
  v_ean:=nullif(btrim(coalesce(p_novos->>'ean','')),'');
  v_descricao:=btrim(coalesce(p_novos->>'descricao',''));
  v_unidade:=upper(btrim(coalesce(p_novos->>'unidade','')));
  v_departamento:=upper(btrim(coalesce(p_novos->>'departamento','')));
  IF length(v_descricao) NOT BETWEEN 2 AND 240 OR length(coalesce(v_ean,''))>80
    OR (v_ean IS NOT NULL AND v_ean!~'^[0-9]+$')
    OR v_unidade NOT IN ('UNIDADE','PESO')
    OR length(v_departamento) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Revise descrição, EAN, unidade ou departamento';
  END IF;
  IF NOT EXISTS(
    SELECT 1 FROM bigmais_exp.produtos p WHERE upper(btrim(p.departamento))=v_departamento
    UNION ALL
    SELECT 1 FROM bigmais_exp.catalogo_departamentos_v1 d WHERE d.nome=v_departamento
  ) THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Selecione um departamento cadastrado';
  END IF;
  IF v_ean IS NOT NULL AND v_ean<>'0' AND EXISTS(
    SELECT 1 FROM bigmais_exp.produtos p
    WHERE p.id<>v_row.id
      AND bigmais_exp.normalizar_codigo_produto_exp(p.ean)=bigmais_exp.normalizar_codigo_produto_exp(v_ean)
  ) THEN
    RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='EAN já utilizado por outro produto';
  END IF;
  UPDATE bigmais_exp.produtos
  SET ean=v_ean,descricao=v_descricao,unidade=v_unidade,departamento=v_departamento
  WHERE id=v_row.id;
  INSERT INTO bigmais_exp.produtos_gestao_auditoria_v1(
    produto_id,sku,acao,dados_antes,dados_depois,usuario_id
  ) VALUES(v_row.id,v_row.sku,'EDITAR',v_antes,jsonb_build_object(
    'id',v_row.id,'sku',v_row.sku,'ean',coalesce(v_ean,''),
    'descricao',v_descricao,'unidade',v_unidade,'departamento',v_departamento
  ),auth.uid());
  RETURN jsonb_build_object('sucesso',true,'sku',v_row.sku);
END;$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_produto_atualizar_v1(text,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_produto_atualizar_v1(text,jsonb,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_produto_excluir_v1(
 p_id text,p_original jsonb,p_sku_confirmacao text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE v_row bigmais_exp.produtos%ROWTYPE;v_antes jsonb;v_bloqueios jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT bigmais_exp.pode_gerenciar_produtos_v1() THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Exclusão de produtos não autorizada';
  END IF;
  IF nullif(btrim(p_id),'') IS NULL OR length(p_id)>160
     OR jsonb_typeof(p_original) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Dados de exclusão inválidos';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(20261220,1);
  SELECT * INTO v_row FROM bigmais_exp.produtos WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Produto não encontrado. Reconsulte'; END IF;
  IF btrim(coalesce(p_sku_confirmacao,'')) IS DISTINCT FROM v_row.sku THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Digite o SKU exato para confirmar a exclusão';
  END IF;
  v_antes:=jsonb_build_object('id',v_row.id,'sku',v_row.sku,'ean',coalesce(v_row.ean,''),
    'descricao',v_row.descricao,'unidade',coalesce(v_row.unidade,''),
    'departamento',coalesce(v_row.departamento,''));
  IF v_antes<>p_original THEN
    RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='O produto foi alterado. Reabra antes de excluir';
  END IF;
  v_bloqueios:=bigmais_exp.produto_vinculos_de_exclusao_v1(v_row.id,v_row.sku,v_row.ean);
  IF jsonb_array_length(v_bloqueios)>0 THEN
    RAISE EXCEPTION USING ERRCODE='23503',
      MESSAGE='Exclusão bloqueada: o produto possui vínculos em '||
        array_to_string(ARRAY(SELECT jsonb_array_elements_text(v_bloqueios)),', ');
  END IF;
  -- FKs ON DELETE RESTRICT continuam sendo a proteção final.
  DELETE FROM bigmais_exp.produtos WHERE id=v_row.id;
  INSERT INTO bigmais_exp.produtos_gestao_auditoria_v1(
    produto_id,sku,acao,dados_antes,dados_depois,usuario_id
  ) VALUES(v_row.id,v_row.sku,'EXCLUIR',v_antes,NULL,auth.uid());
  RETURN jsonb_build_object('sucesso',true,'sku',v_row.sku);
END;$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_produto_excluir_v1(text,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_produto_excluir_v1(text,jsonb,text) TO authenticated;
