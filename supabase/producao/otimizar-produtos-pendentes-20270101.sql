-- Mantém autenticação, privilégios, recorte de datas, filtros e paginação.
DO $migracao$
DECLARE
  v_def text;
  v_antes jsonb;
  v_depois jsonb;
  v_busca text;
  v_limite integer;
  v_pagina integer;
BEGIN
  v_def := pg_get_functiondef('public.bigmais_exp_produtos_pendentes_v1(text,integer,integer)'::regprocedure);
  IF md5(v_def) <> 'b59508d17c5bc2b04ef1fe4911614353' THEN RAISE EXCEPTION 'Definição de produtos pendentes divergiu'; END IF;
  -- Testa paginação, pesquisa e lista completa na mesma transação.
  FOR v_busca,v_limite,v_pagina IN SELECT * FROM (VALUES (NULL::text,25,0),(NULL::text,25,1),('0',10,0),('produto',50,0)) t(b,l,p)
  LOOP
    v_antes := ( WITH observados AS MATERIALIZED (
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
     AND (nullif(btrim(v_busca),'') IS NULL
      OR strpos(lower(o.sku),lower(btrim(v_busca)))>0
      OR strpos(lower(o.descricao),lower(btrim(v_busca)))>0
      OR strpos(lower(o.ean),lower(btrim(v_busca)))>0)
 )
 SELECT jsonb_build_object(
   'total',(SELECT count(*) FROM pendentes),
   'registros',coalesce((
     SELECT jsonb_agg(to_jsonb(t) ORDER BY t.ultima_prevista DESC,t.sku)
     FROM (SELECT * FROM pendentes ORDER BY ultima_prevista DESC,sku
           LIMIT v_limite OFFSET v_pagina*v_limite) t
   ),'[]'::jsonb)
 ));
    v_depois := ( WITH base AS MATERIALIZED (
   SELECT i.id, i.sku, i.descricao, i.ean, i.unidade, i.departamento, p.data_prevista
   FROM bigmais_exp.pedidos_itens i
   JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
   WHERE p.data_prevista BETWEEN current_date-90 AND current_date+30
     AND btrim(coalesce(i.sku,'')) ~ '^[0-9A-Za-z._-]{1,80}$'
 ), codigos AS MATERIALIZED (
   SELECT sku,bigmais_exp.normalizar_codigo_produto_exp(sku) chave
   FROM (SELECT DISTINCT sku FROM base) s
 ), ausentes AS MATERIALIZED (
   SELECT s.sku,s.chave FROM codigos s
   WHERE NOT EXISTS (
     SELECT 1 FROM bigmais_exp.produtos c
     WHERE bigmais_exp.normalizar_codigo_produto_exp(c.sku)=s.chave
   )
 ), observados AS MATERIALIZED (
   SELECT btrim(i.sku) sku,
     s.chave,
     left(btrim(coalesce(i.descricao,'')),240) descricao,
     btrim(coalesce(i.ean,'')) ean,
     upper(btrim(coalesce(i.unidade,''))) unidade,
     upper(btrim(coalesce(i.departamento,''))) departamento,
     i.data_prevista,
     count(*) OVER(PARTITION BY s.chave) ocorrencias,
     row_number() OVER(PARTITION BY s.chave ORDER BY i.data_prevista DESC,i.id DESC) rn
   FROM base i JOIN ausentes s ON s.sku=i.sku
 ),pendentes AS MATERIALIZED (
   SELECT o.sku,o.descricao,o.ean,o.unidade,o.departamento,
     o.data_prevista ultima_prevista,o.ocorrencias
   FROM observados o
   WHERE o.rn=1

     AND (nullif(btrim(v_busca),'') IS NULL
      OR strpos(lower(o.sku),lower(btrim(v_busca)))>0
      OR strpos(lower(o.descricao),lower(btrim(v_busca)))>0
      OR strpos(lower(o.ean),lower(btrim(v_busca)))>0)
 )
 SELECT jsonb_build_object(
   'total',(SELECT count(*) FROM pendentes),
   'registros',coalesce((
     SELECT jsonb_agg(to_jsonb(t) ORDER BY t.ultima_prevista DESC,t.sku)
     FROM (SELECT * FROM pendentes ORDER BY ultima_prevista DESC,sku
           LIMIT v_limite OFFSET v_pagina*v_limite) t
   ),'[]'::jsonb)
 ));
    IF v_antes IS DISTINCT FROM v_depois THEN RAISE EXCEPTION 'Resultado de produtos pendentes divergiu'; END IF;
  END LOOP;
  EXECUTE $funcao$CREATE OR REPLACE FUNCTION public.bigmais_exp_produtos_pendentes_v1(p_busca text DEFAULT NULL::text, p_limite integer DEFAULT 25, p_pagina integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_saida jsonb;
BEGIN
 IF NOT bigmais_exp.pode_produtos_acao_v1('consultar_produtos') THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Consulta de produtos pendentes não autorizada';
 END IF;
 IF length(coalesce(p_busca,''))>120 OR p_limite NOT BETWEEN 1 AND 50 OR p_pagina NOT BETWEEN 0 AND 1000 THEN
   RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Filtros inválidos';
 END IF;
 WITH base AS MATERIALIZED (
   SELECT i.id, i.sku, i.descricao, i.ean, i.unidade, i.departamento, p.data_prevista
   FROM bigmais_exp.pedidos_itens i
   JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
   WHERE p.data_prevista BETWEEN current_date-90 AND current_date+30
     AND btrim(coalesce(i.sku,'')) ~ '^[0-9A-Za-z._-]{1,80}$'
 ), codigos AS MATERIALIZED (
   SELECT sku,bigmais_exp.normalizar_codigo_produto_exp(sku) chave
   FROM (SELECT DISTINCT sku FROM base) s
 ), ausentes AS MATERIALIZED (
   SELECT s.sku,s.chave FROM codigos s
   WHERE NOT EXISTS (
     SELECT 1 FROM bigmais_exp.produtos c
     WHERE bigmais_exp.normalizar_codigo_produto_exp(c.sku)=s.chave
   )
 ), observados AS MATERIALIZED (
   SELECT btrim(i.sku) sku,
     s.chave,
     left(btrim(coalesce(i.descricao,'')),240) descricao,
     btrim(coalesce(i.ean,'')) ean,
     upper(btrim(coalesce(i.unidade,''))) unidade,
     upper(btrim(coalesce(i.departamento,''))) departamento,
     i.data_prevista,
     count(*) OVER(PARTITION BY s.chave) ocorrencias,
     row_number() OVER(PARTITION BY s.chave ORDER BY i.data_prevista DESC,i.id DESC) rn
   FROM base i JOIN ausentes s ON s.sku=i.sku
 ),pendentes AS MATERIALIZED (
   SELECT o.sku,o.descricao,o.ean,o.unidade,o.departamento,
     o.data_prevista ultima_prevista,o.ocorrencias
   FROM observados o
   WHERE o.rn=1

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
$function$
$funcao$;
END
$migracao$;
