-- Fase 8A: consulta pública de separação com resumo físico das designações seladas.
-- Não expõe dados de clientes, nem troca o formato da resposta do site público.
-- O endpoint preserva seus limites, validação do pedido e janela diária originais.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION bigmais_exp.producao_consulta_separacao_itens_v740(p_pedido_pk bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 WITH ativos AS (
  -- Cada cópia de envio independente preserva descrição, SKU, EAN e quantidade.
  -- Somente pedidos formalmente retirados e envios cancelados saem do resumo atual.
  SELECT s.item_id,di.designacao_id,di.quantidade,s.unidade,
   s.origem->>'descricao' AS descricao,s.origem->>'sku' AS sku,s.origem->>'ean' AS ean,
   di.quantidade_separada,di.concluido_em,
   di.sugestao_sku,di.sugestao_ean,di.sugestao_descricao
  FROM bigmais_exp.producao_designacao_snapshot_v1 s
  JOIN bigmais_exp.producao_designacao_itens di USING(designacao_id,item_id)
  JOIN bigmais_exp.producao_designacoes d ON d.id=s.designacao_id
  WHERE s.pedido_pk=p_pedido_pk AND di.ativo AND NOT di.origem_superada
   AND d.situacao NOT IN ('CANCELADA','CANCELADO')
   AND NOT bigmais_exp.producao_pedido_retirado_v740(s.designacao_id,s.item_id)
  UNION ALL
  -- Histórico 7.3.0 não é reconstituído: mantida sua linha corrente original.
  SELECT item_id,designacao_id,quantidade,unidade,descricao,sku,ean,
    quantidade_separada,concluido_em,sugestao_sku,sugestao_ean,sugestao_descricao
  FROM (
   SELECT DISTINCT ON(di.item_id) di.item_id,di.designacao_id,di.quantidade,di.unidade,
    i.descricao,i.sku,i.ean,di.quantidade_separada,di.concluido_em,
    di.sugestao_sku,di.sugestao_ean,di.sugestao_descricao
   FROM bigmais_exp.producao_designacao_itens di
   JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id
   JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id
   WHERE i.pedido_pk=p_pedido_pk AND di.ativo AND NOT coalesce(di.origem_superada,false)
    AND d.situacao NOT IN ('CANCELADA','CANCELADO')
    AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 sx WHERE sx.item_id=di.item_id)
   ORDER BY di.item_id,d.criado_em DESC,d.id DESC
  ) legado
 ), totais AS (
  SELECT a.item_id,min(a.descricao) AS descricao,min(a.sku) AS sku,min(a.ean) AS ean,
   min(a.unidade) AS unidade,sum(a.quantidade) AS quantidade,
   sum(a.quantidade_separada) FILTER(WHERE a.concluido_em IS NOT NULL) AS quantidade_encontrada,
   bool_or(a.concluido_em IS NULL) AS pendente
  FROM ativos a GROUP BY a.item_id
 ), limitados AS (
  SELECT * FROM totais ORDER BY descricao,item_id LIMIT 500
 )
 SELECT coalesce(jsonb_agg(
  jsonb_build_object(
   'descricao',t.descricao,'sku',t.sku,'ean',t.ean,
   'quantidade',t.quantidade,'unidade',t.unidade,
   'status',CASE WHEN coalesce(t.quantidade_encontrada,0)>0 THEN 'TEM'
     WHEN t.pendente THEN 'PENDENTE' ELSE 'NAO_TEM' END,
   'quantidade_encontrada',t.quantidade_encontrada,
   'sugestoes',CASE WHEN coalesce(t.quantidade_encontrada,0)<t.quantidade THEN
    coalesce((SELECT jsonb_agg(x.v) FROM (
     SELECT jsonb_build_object('descricao',s.descricao,'sku',s.sku,'ean',s.ean,
       'quantidade',s.quantidade,'unidade',s.unidade) AS v
     FROM bigmais_exp.producao_acougue_sugestoes s
     JOIN ativos a ON a.item_id=s.item_id AND a.designacao_id=s.designacao_id
     WHERE a.item_id=t.item_id AND coalesce(s.situacao,'') NOT IN
       ('CANCELADA','CANCELADO','EXCLUIDA','EXCLUIDO')
       AND nullif(btrim(s.descricao),'') IS NOT NULL
     UNION
     SELECT jsonb_build_object('descricao',a.sugestao_descricao,'sku',a.sugestao_sku,'ean',a.sugestao_ean)
     FROM ativos a WHERE a.item_id=t.item_id AND
       (nullif(btrim(a.sugestao_descricao),'') IS NOT NULL OR nullif(btrim(a.sugestao_sku),'') IS NOT NULL)
    ) x),'[]'::jsonb) ELSE '[]'::jsonb END
  ) ORDER BY t.descricao,t.item_id),'[]'::jsonb)
 FROM limitados t;
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_consulta_separacao_itens_v740(bigint)
 FROM PUBLIC,anon,authenticated,service_role;

-- Mantém rate limiting, validação pública e interface da função existente.
-- Somente a projeção das linhas é substituída por um resumo acumulado.
DO $patch$
DECLARE f text; ini int; fim int; marco text:=' into v_itens from itens;';
BEGIN
 SELECT pg_get_functiondef('bigmais_consulta_privada.consultar_separacao_v1(text,text)'::regprocedure) INTO f;
 ini:=strpos(f,'with ult as (');
 fim:=strpos(f,marco);
 IF ini=0 OR fim<=ini
   OR strpos(f,'separacao_limites_v1')=0
   OR strpos(f,'v_n>300')=0 OR strpos(f,'v_n>60')=0
   OR strpos(f,'coalesce(cardinality(v_ids),0)<>1')=0
 THEN RAISE EXCEPTION 'Contrato da consulta pública divergente';END IF;
 f:=substr(f,1,ini-1)||
  'select bigmais_exp.producao_consulta_separacao_itens_v740(v_ids[1]) into v_itens;'||
  substr(f,fim+length(marco));
 EXECUTE f;
END $patch$;
COMMIT;
