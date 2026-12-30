-- Reverter somente a definição homologada, sem alterações em registros ou ACL.
SET LOCAL lock_timeout = '3s';
DO $reverter$
DECLARE
  assinatura constant text := 'bigmais_exp.importar_pedidos_lote_v1(text,text,bigint,text,jsonb)';
  original text; restaurado text;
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
  SELECT pg_get_functiondef(to_regprocedure(assinatura)) INTO original;
  IF original IS NULL OR md5(original)<>'7ed84657431a29e902ad7bc51f134dfa'
  THEN RAISE EXCEPTION 'Importador mudou; reavaliar reversão'; END IF;
  restaurado := replace(original,E'\n v_catalogo jsonb;','');
  restaurado := replace(restaurado,mapa,'');
  restaurado := replace(restaurado,leitura,'   SELECT count(*),min(p.id),min(p.departamento) INTO v_count,i.produto_id,i.departamento FROM bigmais_exp.produtos p WHERE p.sku=i.sku;');
  IF md5(restaurado)<>'f1738bee864cd2900ea139aa73cbf05e'
  THEN RAISE EXCEPTION 'Reversão não corresponde à definição anterior'; END IF;
  EXECUTE restaurado;
END $reverter$;
