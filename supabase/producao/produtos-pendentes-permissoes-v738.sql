-- v7.3.8: funções e permissões granulares no módulo Produtos.
-- Não altera pedidos, designações, estoques ou dados comerciais de origem.
CREATE OR REPLACE FUNCTION bigmais_exp.acoes_perfil_base_exp(p_perfil text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 SELECT CASE p_perfil
 WHEN 'admin' THEN ARRAY['consultar_produtos','cadastrar_produtos','editar_produtos','excluir_produtos','gerenciar_departamentos','gerenciar_cestas','imprimir_cestas']::text[] || ARRAY['consultar','criar_dev_trc','editar_dev_trc','criar_estorno','encaminhar_financeiro','concluir_estorno','consultar_entregas','criar_entregas','editar_entregas','excluir_entregas','fechar_competencias','gerenciar_usuarios']::text[] || ARRAY['consultar_lojas','cadastrar_lojas','editar_lojas','consultar_entregadores','cadastrar_entregadores','editar_entregadores','inativar_entregadores','alterar_tarifas']::text[] || ARRAY['concluir_dev_trc','cancelar_solicitacoes','reabrir_solicitacoes','cancelar_estorno_financeiro','emitir_relatorios']::text[] || ARRAY['consultar_usuarios','cadastrar_usuarios','editar_usuarios','inativar_usuarios','redefinir_senhas','gerenciar_perfis']::text[] || ARRAY['consultar_separacao_producao','consultar_designacoes_producao','emitir_mapas_producao','consultar_relatorios_producao','consultar_pedidos_producao','gerenciar_designacoes_producao','conferir_retiradas_producao','importar_pedidos_producao']::text[]
 || ARRAY['cadastrar_colaboradores','consultar_advertencias','consultar_agenda','consultar_atestados','consultar_auditoria_colaboradores','consultar_colaboradores','consultar_ferias_folgas','consultar_jornadas','consultar_registros_funcionais','editar_colaboradores','gerenciar_eventos','gerenciar_ferias_folgas','gerenciar_jornadas','gerenciar_registros_funcionais','inativar_vinculo_colaborador','registrar_advertencias','registrar_atestados','vincular_colaboradores']::text[]
 WHEN 'atendimento' THEN ARRAY['consultar_produtos','imprimir_cestas']::text[] || ARRAY['consultar','criar_dev_trc','editar_dev_trc','criar_estorno','consultar_entregas','criar_entregas','editar_entregas','excluir_entregas']::text[]
 WHEN 'financeiro' THEN ARRAY['consultar','encaminhar_financeiro','concluir_estorno']::text[]
 ELSE NULL::text[] END;
$function$
;

-- O catálogo existente possuía limite físico de 57 ações, inferior ao novo conjunto.
ALTER TABLE bigmais_exp.acessos_auth_exp DROP CONSTRAINT acessos_auth_exp_acoes_check;
ALTER TABLE bigmais_exp.acessos_auth_exp ADD CONSTRAINT acessos_auth_exp_acoes_check
 CHECK (cardinality(acoes) BETWEEN 0 AND 128 AND acoes <@ bigmais_exp.acoes_perfil_base_exp('admin'));
ALTER TABLE bigmais_exp.modelos_perfil_exp DROP CONSTRAINT exp54_modelo_acoes_ck;
ALTER TABLE bigmais_exp.modelos_perfil_exp ADD CONSTRAINT exp54_modelo_acoes_ck
 CHECK (cardinality(acoes) BETWEEN 0 AND 128);

INSERT INTO bigmais_exp.catalogo_permissoes_exp(codigo,modulo,descricao,escopo,estado,dependencias,sensivel)
VALUES
('consultar_produtos','Produtos','Consultar produtos e pendentes','global','existente',ARRAY[]::text[],false),
('cadastrar_produtos','Produtos','Cadastrar, importar e completar pendentes','global','existente',ARRAY['consultar_produtos']::text[],true),
('editar_produtos','Produtos','Editar cadastro de produtos','global','existente',ARRAY['consultar_produtos']::text[],true),
('excluir_produtos','Produtos','Excluir produtos sem vínculos','global','existente',ARRAY['consultar_produtos']::text[],true),
('gerenciar_departamentos','Produtos','Criar departamentos de produtos','global','existente',ARRAY['consultar_produtos']::text[],true),
('gerenciar_cestas','Produtos','Criar e editar composições de cestas','global','existente',ARRAY['consultar_produtos']::text[],true),
('imprimir_cestas','Produtos','Imprimir listas e etiquetas de cestas','global','existente',ARRAY['consultar_produtos']::text[],false)
ON CONFLICT(codigo) DO UPDATE SET
  modulo=excluded.modulo,descricao=excluded.descricao,escopo=excluded.escopo,
  estado=excluded.estado,dependencias=excluded.dependencias,sensivel=excluded.sensivel;

-- Preservar acessos atuais: admin tem todas as funções; atendimento mantém consulta/impressão.
UPDATE bigmais_exp.acessos_auth_exp a
SET acoes=ARRAY(
  SELECT DISTINCT x
  FROM unnest(coalesce(a.acoes,ARRAY[]::text[])||
    CASE WHEN a.perfil='admin' AND a.tipo_acesso='admin'
      THEN ARRAY['consultar_produtos','cadastrar_produtos','editar_produtos','excluir_produtos','gerenciar_departamentos','gerenciar_cestas','imprimir_cestas']::text[]
    WHEN a.perfil='atendimento' AND a.tipo_acesso='operacional'
      THEN ARRAY['consultar_produtos','imprimir_cestas']::text[]
    ELSE ARRAY[]::text[] END) x ORDER BY x
)
WHERE a.ativo AND ((a.perfil='admin' AND a.tipo_acesso='admin')
  OR (a.perfil='atendimento' AND a.tipo_acesso='operacional'));

CREATE OR REPLACE FUNCTION bigmais_exp.pode_produtos_acao_v1(p_acao text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $f$
 SELECT EXISTS(
  SELECT 1 FROM bigmais_exp.acessos_auth_exp a
  WHERE a.auth_id=(SELECT auth.uid()) AND a.ativo
    AND a.tipo_acesso IN ('operacional','admin')
    AND 'consultar_produtos'=ANY(a.acoes)
    AND p_acao=ANY(a.acoes)
 );
$f$;
REVOKE ALL ON FUNCTION bigmais_exp.pode_produtos_acao_v1(text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION bigmais_exp.pode_catalogo_exp()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $f$ SELECT bigmais_exp.pode_produtos_acao_v1('consultar_produtos'); $f$;

CREATE OR REPLACE FUNCTION bigmais_exp.pode_gerenciar_produtos_v1()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $f$ SELECT bigmais_exp.pode_produtos_acao_v1('cadastrar_produtos'); $f$;

CREATE OR REPLACE FUNCTION public.bigmais_exp_produto_detalhar_v1(p_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_row bigmais_exp.produtos%ROWTYPE;v_bloqueios jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT (bigmais_exp.pode_produtos_acao_v1('editar_produtos') OR bigmais_exp.pode_produtos_acao_v1('excluir_produtos')) THEN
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
END;$function$
;

CREATE OR REPLACE FUNCTION public.bigmais_exp_produto_atualizar_v1(p_id text, p_original jsonb, p_novos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_row bigmais_exp.produtos%ROWTYPE;v_antes jsonb;
 v_descricao text;v_ean text;v_unidade text;v_departamento text;
BEGIN
  IF auth.uid() IS NULL OR NOT bigmais_exp.pode_produtos_acao_v1('editar_produtos') THEN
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
END;$function$
;

CREATE OR REPLACE FUNCTION public.bigmais_exp_produto_excluir_v1(p_id text, p_original jsonb, p_sku_confirmacao text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_row bigmais_exp.produtos%ROWTYPE;v_antes jsonb;v_bloqueios jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT bigmais_exp.pode_produtos_acao_v1('excluir_produtos') THEN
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
END;$function$
;

CREATE OR REPLACE FUNCTION public.bigmais_exp_catalogo_departamento_criar_v1(p_nome text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_nome text;v_ja boolean;v_inseridos integer;
BEGIN
  IF auth.uid() IS NULL OR NOT bigmais_exp.pode_produtos_acao_v1('gerenciar_departamentos') THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Gestão de departamentos não autorizada';
  END IF;
  v_nome:=upper(btrim(regexp_replace(coalesce(p_nome,''),'[[:space:]]+',' ','g')));
  IF length(v_nome) NOT BETWEEN 2 AND 120
    OR v_nome ~ '[[:cntrl:]]' OR v_nome !~ '[[:alnum:]]'
  THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Informe nome válido de departamento (2 a 120 caracteres)';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM bigmais_exp.produtos p
    WHERE upper(btrim(p.departamento))=v_nome
  ) INTO v_ja;
  INSERT INTO bigmais_exp.catalogo_departamentos_v1(nome,criado_por)
  VALUES(v_nome,auth.uid()) ON CONFLICT (nome) DO NOTHING;
  GET DIAGNOSTICS v_inseridos=ROW_COUNT;
  RETURN jsonb_build_object('departamento',v_nome,'criado',(v_inseridos=1 AND NOT v_ja));
END;$function$
;

CREATE OR REPLACE FUNCTION public.bigmais_exp_cestas_gravar_v1(p_produto_id text, p_versao integer, p_itens jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cesta uuid; v_versao integer; r jsonb; v_ordem integer:=0;
  v_descricao text; v_qtd integer; v_peso numeric(10,3); v_volumes integer;
BEGIN
  IF NOT bigmais_exp.pode_produtos_acao_v1('gerenciar_cestas') THEN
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
$function$
;

-- Pendências em pedidos recentes: consulta agregada, sem gravação prévia nem dados pessoais.
CREATE OR REPLACE FUNCTION public.bigmais_exp_produtos_pendentes_v1(
 p_busca text DEFAULT NULL,p_limite integer DEFAULT 25,p_pagina integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $f$
DECLARE v_saida jsonb;
BEGIN
 IF NOT bigmais_exp.pode_produtos_acao_v1('consultar_produtos') THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Consulta de produtos pendentes não autorizada';
 END IF;
 IF length(coalesce(p_busca,''))>120 OR p_limite NOT BETWEEN 1 AND 50 OR p_pagina NOT BETWEEN 0 AND 1000 THEN
   RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Filtros inválidos';
 END IF;
 WITH observados AS MATERIALIZED (
   SELECT btrim(i.sku) sku,
     bigmais_exp.normalizar_codigo_produto_exp(i.sku) chave,
     left(btrim(coalesce(i.descricao,'')),240) descricao,
     btrim(coalesce(i.ean,'')) ean,
     upper(btrim(coalesce(i.unidade,''))) unidade,
     upper(btrim(coalesce(i.departamento,''))) departamento,
     p.data_prevista,
     count(*) OVER(PARTITION BY bigmais_exp.normalizar_codigo_produto_exp(i.sku)) ocorrencias,
     row_number() OVER(
       PARTITION BY bigmais_exp.normalizar_codigo_produto_exp(i.sku)
       ORDER BY p.data_prevista DESC,i.id DESC
     ) rn
   FROM bigmais_exp.pedidos_itens i
   JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
   WHERE p.data_prevista BETWEEN current_date-90 AND current_date+30
     AND btrim(coalesce(i.sku,'')) ~ '^[0-9A-Za-z._-]{1,80}$'
 ),pendentes AS MATERIALIZED (
   SELECT o.sku,o.descricao,o.ean,o.unidade,o.departamento,
     o.data_prevista ultima_prevista,o.ocorrencias
   FROM observados o
   WHERE o.rn=1
     AND NOT EXISTS(
       SELECT 1 FROM bigmais_exp.produtos c
       WHERE bigmais_exp.normalizar_codigo_produto_exp(c.sku)=o.chave)
     AND (nullif(btrim(p_busca),'') IS NULL
      OR strpos(lower(o.sku),lower(btrim(p_busca)))>0
      OR strpos(lower(o.descricao),lower(btrim(p_busca)))>0
      OR strpos(lower(o.ean),lower(btrim(p_busca)))>0)
 )
 SELECT jsonb_build_object(
   'total',(SELECT count(*) FROM pendentes),
   'registros',coalesce((
     SELECT jsonb_agg(to_jsonb(t) ORDER BY t.ultima_prevista DESC,t.sku)
     FROM (SELECT * FROM pendentes ORDER BY ultima_prevista DESC,sku
           LIMIT p_limite OFFSET p_pagina*p_limite) t
   ),'[]'::jsonb)
 ) INTO v_saida;
 RETURN v_saida;
END;
$f$;
REVOKE ALL ON FUNCTION public.bigmais_exp_produtos_pendentes_v1(text,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_produtos_pendentes_v1(text,integer,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_produto_pendente_concluir_v1(
 p_sku text,p_ean text,p_descricao text,p_unidade text,p_departamento text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $f$
BEGIN
 IF NOT bigmais_exp.pode_produtos_acao_v1('cadastrar_produtos') THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Cadastro de pendente não autorizado';
 END IF;
 IF nullif(btrim(p_sku),'') IS NULL OR length(btrim(p_sku))>80
  OR NOT EXISTS(
    SELECT 1 FROM bigmais_exp.pedidos_itens i
    JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
    WHERE p.data_prevista BETWEEN current_date-90 AND current_date+30
      AND bigmais_exp.normalizar_codigo_produto_exp(i.sku)=
          bigmais_exp.normalizar_codigo_produto_exp(p_sku)
  ) THEN
   RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='SKU não é uma pendência recente. Atualize a lista.';
 END IF;
 IF length(btrim(coalesce(p_descricao,''))) NOT BETWEEN 2 AND 240
  OR upper(btrim(coalesce(p_unidade,''))) NOT IN ('PESO','UNIDADE')
  OR length(btrim(coalesce(p_departamento,''))) NOT BETWEEN 2 AND 120
  OR NOT EXISTS(
    SELECT 1 FROM bigmais_exp.produtos c
      WHERE upper(btrim(c.departamento))=upper(btrim(p_departamento))
    UNION ALL
    SELECT 1 FROM bigmais_exp.catalogo_departamentos_v1 d
      WHERE d.nome=upper(btrim(p_departamento))
  ) THEN
   RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Revise descrição, unidade ou escolha um departamento válido';
 END IF;
 RETURN public.bigmais_exp_produtos_cadastrar_v1(
   jsonb_build_array(jsonb_build_object(
     'sku',btrim(p_sku),'ean',coalesce(btrim(p_ean),''),
     'descricao',btrim(p_descricao),'unidade',upper(btrim(p_unidade)),
     'departamento',upper(btrim(p_departamento))
   )));
END;
$f$;
REVOKE ALL ON FUNCTION public.bigmais_exp_produto_pendente_concluir_v1(text,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_produto_pendente_concluir_v1(text,text,text,text,text) TO authenticated;