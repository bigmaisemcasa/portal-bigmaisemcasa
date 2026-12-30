-- Candidata para o importador interno; sem alteração da API, dos grants ou de dados.
-- O catálogo é resolvido uma vez por SKU e por lote, no snapshot de uma instrução.
SET LOCAL lock_timeout = '3s';
DO $catalogo$
DECLARE
  assinatura constant text := 'bigmais_exp.importar_pedidos_lote_v1(text,text,bigint,text,jsonb)';
  original text;
  novo text;
  acl_antes aclitem[];
  config_antes text[];
  dono_antes oid;
  decl constant text := ' v_new boolean; v_changed boolean; v_count int;';
  ancora constant text := ' INSERT INTO bigmais_exp.importacoes_pedidos(hash_completo,hash_rotas,iniciado_por,status)';
  consulta constant text := '   SELECT count(*),min(p.id),min(p.departamento) INTO v_count,i.produto_id,i.departamento FROM bigmais_exp.produtos p WHERE p.sku=i.sku;';
  mapa constant text := $mapa$ -- Resolver os SKUs distintos antes do loop, preservando a validação original dos itens.
 WITH skus AS MATERIALIZED (
   SELECT DISTINCT x->>'sku' AS sku
   FROM jsonb_array_elements(p_lote) p
   CROSS JOIN LATERAL jsonb_array_elements(
     CASE WHEN jsonb_typeof(p->'itens')='array' THEN p->'itens' ELSE '[]'::jsonb END
   ) x
   WHERE x->>'sku' ~ '^[0-9]{1,32}$'
 ), resolvidos AS (
   SELECT s.sku,count(c.id)::int AS quantidade,min(c.id) AS produto_id,min(c.departamento) AS departamento
   FROM skus s
   LEFT JOIN bigmais_exp.produtos c ON c.sku=s.sku
   GROUP BY s.sku
 )
 SELECT coalesce(jsonb_object_agg(r.sku,jsonb_build_object(
   'quantidade',r.quantidade,'produto_id',r.produto_id,'departamento',r.departamento
 )), '{}'::jsonb) INTO v_catalogo
 FROM resolvidos r;
$mapa$;
  leitura constant text := $leitura$   v_count := coalesce((v_catalogo->i.sku->>'quantidade')::int,0);
   i.produto_id := v_catalogo->i.sku->>'produto_id';
   i.departamento := v_catalogo->i.sku->>'departamento';$leitura$;
BEGIN
  SELECT pg_get_functiondef(p.oid),p.proacl,p.proconfig,p.proowner
    INTO original,acl_antes,config_antes,dono_antes
  FROM pg_proc p WHERE p.oid=to_regprocedure(assinatura);
  IF original IS NULL OR md5(original)<>'f1738bee864cd2900ea139aa73cbf05e' THEN
    RAISE EXCEPTION 'Importador divergente: revisão obrigatória';
  END IF;
  IF (length(original)-length(replace(original,decl,'')))<>length(decl)
    OR (length(original)-length(replace(original,ancora,'')))<>length(ancora)
    OR (length(original)-length(replace(original,consulta,'')))<>length(consulta)
  THEN RAISE EXCEPTION 'Âncoras do importador divergentes'; END IF;
  novo := replace(original,decl,decl||E'\n v_catalogo jsonb;');
  novo := replace(novo,ancora,mapa||ancora);
  novo := replace(novo,consulta,leitura);
  EXECUTE novo;
  IF EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(assinatura)
    AND (p.proacl IS DISTINCT FROM acl_antes OR p.proconfig IS DISTINCT FROM config_antes
      OR p.proowner IS DISTINCT FROM dono_antes OR p.prosecdef))
    OR has_function_privilege('anon',assinatura,'EXECUTE')
    OR has_function_privilege('authenticated',assinatura,'EXECUTE')
    OR has_function_privilege('service_role',assinatura,'EXECUTE')
  THEN RAISE EXCEPTION 'Contrato de segurança alterado'; END IF;
END $catalogo$;
