-- Reversão de banco APENAS depois de reverter o frontend que usa v3.
SET LOCAL lock_timeout='3s';
DO $reverter$
BEGIN
 IF md5(pg_get_functiondef('bigmais_exp.dashboard_rupturas_v2(date,date,text)'::regprocedure))<>'e9ae522c3dad984b45076a2218188467'
 OR md5(pg_get_functiondef('bigmais_exp.dashboard_rupturas_v3(date,date,text,boolean)'::regprocedure))<>'bfc689a6a02555e65bfccc429ac452f2'
 OR md5(pg_get_functiondef('public.bigmais_exp_dashboard_rupturas_v3(date,date,text)'::regprocedure))<>'af4ac1abd178102eaaac6cd5d324af47'
 THEN RAISE EXCEPTION 'Definições divergentes; revisar reversão'; END IF;
 EXECUTE $original$CREATE OR REPLACE FUNCTION bigmais_exp.dashboard_rupturas_v2(p_inicio date, p_fim date, p_loja text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE c jsonb; resultado jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso negado'; END IF;
 PERFORM bigmais_exp.cargo_exigir_sessao_v1();
 c:=public.bigmais_exp_contexto_acesso();
 IF NOT (coalesce(c->'acoes','[]'::jsonb) ?& ARRAY['consultar_dashboard','consultar_dashboard_produtos']) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Relatório não autorizado';
 END IF;
 IF p_inicio IS NULL OR p_fim IS NULL OR NOT isfinite(p_inicio) OR NOT isfinite(p_fim) OR p_inicio>p_fim OR p_fim-p_inicio>92 THEN
   RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Selecione até 93 dias';
 END IF;
 IF p_loja IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c->'lojas') l WHERE l->>'id'=p_loja) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Loja não autorizada';
 END IF;
 WITH lojas AS MATERIALIZED (
   SELECT l->>'id' id,l->>'rotulo' rotulo FROM jsonb_array_elements(c->'lojas') l WHERE p_loja IS NULL OR l->>'id'=p_loja
 ), pedidos AS MATERIALIZED (
   SELECT p.id,p.atualizado_em FROM bigmais_exp.pedidos p JOIN lojas l ON l.id=p.loja_id
   WHERE p.arquivado_em IS NULL AND p.data_prevista BETWEEN p_inicio AND p_fim
    AND p.data_nota_fiscal IS NOT NULL AND p.modalidade IN ('ENTREGA','RETIRADA')
    AND p.status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA')
    AND btrim(p.nota_fiscal) ~ '^[0-9]+$' AND btrim(p.nota_fiscal) !~ '^0+$'
 ), composicoes AS (
   SELECT DISTINCT p.sku FROM bigmais_exp.cestas_composicoes_v1 c
   JOIN bigmais_exp.produtos p ON p.id=c.produto_id
 ), pedidos_com_cesta AS MATERIALIZED (
   SELECT DISTINCT i.pedido_pk FROM bigmais_exp.pedidos_itens i JOIN pedidos p ON p.id=i.pedido_pk JOIN composicoes c ON c.sku=i.sku
 ), linhas AS MATERIALIZED (
   SELECT i.pedido_pk,i.sku,i.descricao,
    coalesce(nullif(upper(btrim(i.departamento)),''),'SEM DEPARTAMENTO') departamento,
    CASE upper(btrim(i.unidade)) WHEN 'UNIDADE' THEN 'UN' WHEN 'PESO' THEN 'KG' ELSE coalesce(nullif(upper(btrim(i.unidade)),''),'NI') END unidade,
    i.qtd_original,i.valor_original,
    coalesce(i.item_cortado,false) cortado,coalesce(i.item_incluido,false) incluido,
    coalesce(i.item_cortado AND i.qtd_origem=0 AND i.qtd_original>0 AND NOT coalesce(i.item_incluido,false),false) removido,
    coalesce(lower(btrim(i.motivo_corte)) IN ('nao encontrado','não encontrado'),false) falta,
    co.sku IS NOT NULL composicao,pc.pedido_pk IS NOT NULL pedido_com_cesta
   FROM bigmais_exp.pedidos_itens i JOIN pedidos p ON p.id=i.pedido_pk LEFT JOIN composicoes co ON co.sku=i.sku LEFT JOIN pedidos_com_cesta pc ON pc.pedido_pk=i.pedido_pk
 ), agrupados AS (
   SELECT departamento,sku,max(descricao) descricao,
    count(*) FILTER(WHERE NOT incluido AND qtd_original>0) solicitadas,
    count(*) FILTER(WHERE removido AND falta) rupturas,
    count(DISTINCT pedido_pk) FILTER(WHERE removido AND falta) pedidos_afetados,
    CASE WHEN count(DISTINCT unidade) FILTER(WHERE removido AND falta)=1 THEN min(unidade) FILTER(WHERE removido AND falta) ELSE 'MISTA' END unidade,
    CASE WHEN count(DISTINCT unidade) FILTER(WHERE removido AND falta)=1 THEN sum(qtd_original) FILTER(WHERE removido AND falta) END quantidade,
    sum(valor_original) FILTER(WHERE removido AND falta) valor,
    count(*) FILTER(WHERE removido AND falta AND valor_original IS NULL) sem_valor
   FROM linhas WHERE NOT composicao AND NOT pedido_com_cesta GROUP BY departamento,sku
 ), ranking AS (
   SELECT a.*,row_number() OVER(PARTITION BY departamento ORDER BY rupturas DESC,valor DESC NULLS LAST,sku) posicao
   FROM agrupados a WHERE rupturas>0
 ), departamentos AS (
   SELECT departamento,count(*) produtos,sum(rupturas) rupturas,sum(valor) valor,sum(sem_valor) sem_valor,
    sum(rupturas) FILTER(WHERE posicao<=10) rupturas_top,
    jsonb_agg(to_jsonb(r) ORDER BY posicao) FILTER(WHERE posicao<=10) itens
   FROM ranking r GROUP BY departamento
 )
 SELECT jsonb_build_object('base_data','data_prevista','inicio',p_inicio,'fim',p_fim,'loja_id',p_loja,
   'lojas',(SELECT coalesce(jsonb_agg(rotulo ORDER BY rotulo),'[]'::jsonb) FROM lojas),
   'ultima_importacao',(SELECT max(atualizado_em) FROM pedidos),
   'pedidos_faturados',(SELECT count(*) FROM pedidos p WHERE NOT EXISTS(SELECT 1 FROM pedidos_com_cesta c WHERE c.pedido_pk=p.id)),
   'pedidos_com_cesta',(SELECT count(*) FROM pedidos_com_cesta),
   'outros_cortes_pedidos_com_cesta',(SELECT count(*) FROM linhas WHERE cortado AND NOT composicao AND pedido_com_cesta),
   'pedidos_afetados',(SELECT count(DISTINCT pedido_pk) FROM linhas WHERE removido AND falta AND NOT composicao AND NOT pedido_com_cesta),
   'total_rupturas',(SELECT count(*) FROM linhas WHERE removido AND falta AND NOT composicao AND NOT pedido_com_cesta),
   'valor_total',(SELECT sum(valor_original) FROM linhas WHERE removido AND falta AND NOT composicao AND NOT pedido_com_cesta),
   'sem_valor',(SELECT count(*) FROM linhas WHERE removido AND falta AND NOT composicao AND NOT pedido_com_cesta AND valor_original IS NULL),
   'composicoes_excluidas',(SELECT count(*) FROM linhas WHERE removido AND composicao),
   'outros_cortes',(SELECT count(*) FROM linhas WHERE removido AND NOT falta AND NOT composicao AND NOT pedido_com_cesta),
   'cortes_inconsistentes',(SELECT count(*) FROM linhas WHERE cortado AND NOT removido AND NOT composicao AND NOT pedido_com_cesta),
   'cortes_composicao_nao_integrais',(SELECT count(*) FROM linhas WHERE cortado AND NOT removido AND composicao),
   'departamentos',(SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY rupturas DESC,departamento),'[]'::jsonb) FROM departamentos d))
 INTO resultado;
 RETURN resultado;
END $function$
$original$;
 IF md5(pg_get_functiondef('bigmais_exp.dashboard_rupturas_v2(date,date,text)'::regprocedure))<>'42a01e3a01879c3ccf0a174c0b8d260e' THEN RAISE EXCEPTION 'Reversão divergente'; END IF;
 DROP FUNCTION public.bigmais_exp_dashboard_rupturas_v3(date,date,text);
 DROP FUNCTION bigmais_exp.dashboard_rupturas_v3(date,date,text,boolean);
END $reverter$;
