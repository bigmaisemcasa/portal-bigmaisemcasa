-- DEV: consulta por pedido sob demanda; não confirma nem grava atribuições.
CREATE OR REPLACE FUNCTION bigmais_exp.dashboard_composicoes_v1(p_inicio date,p_fim date,p_loja text,p_pedido text,p_offset integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE ctx jsonb; resultado jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso negado'; END IF;
  PERFORM bigmais_exp.cargo_exigir_sessao_v1();
  ctx:=public.bigmais_exp_contexto_acesso();
  IF NOT (coalesce(ctx->'acoes','[]'::jsonb) ?& ARRAY['consultar_dashboard','consultar_dashboard_composicoes']) THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Dashboard não autorizado';
  END IF;
  IF p_loja IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'lojas') l WHERE l->>'id'=p_loja) THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Loja não autorizada';
  END IF;
  IF p_inicio IS NULL OR p_fim IS NULL OR p_inicio>p_fim OR p_fim-p_inicio>92 OR p_offset IS NULL OR p_offset<0 OR p_offset>100000 OR (p_pedido IS NOT NULL AND (p_loja IS NULL OR length(p_pedido) NOT BETWEEN 1 AND 80)) THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Filtros inválidos';
  END IF;
  WITH lojas AS MATERIALIZED (
    SELECT l->>'id' id,l->>'rotulo' rotulo FROM jsonb_array_elements(ctx->'lojas') l WHERE p_loja IS NULL OR l->>'id'=p_loja
  ), skus AS MATERIALIZED (
    SELECT DISTINCT p.sku FROM bigmais_exp.produtos p JOIN bigmais_exp.cestas_composicoes_v1 c ON c.produto_id=p.id
  ), pedidos AS MATERIALIZED (
    SELECT p.id,p.loja_id,p.pedido_id,p.data_nota_fiscal,p.valor_origem valor_pedido,l.rotulo FROM bigmais_exp.pedidos p JOIN lojas l ON l.id=p.loja_id
    WHERE p.arquivado_em IS NULL AND p.status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA')
      AND btrim(p.nota_fiscal) ~ '^[0-9]+$' AND btrim(p.nota_fiscal) !~ '^0+$'
      AND p.data_nota_fiscal BETWEEN p_inicio AND p_fim AND (p_pedido IS NULL OR p.pedido_id=p_pedido)
      AND EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens i JOIN skus s ON s.sku=i.sku WHERE i.pedido_pk=p.id)
  ), itens AS MATERIALIZED (
    SELECT i.id,i.pedido_pk,i.sku,i.descricao,i.unidade,i.qtd_original,i.qtd_origem,i.valor_original,i.valor_origem,
      coalesce(i.item_incluido,false) incluido,coalesce(i.item_cortado,false) cortado,
      s.sku IS NOT NULL composto,
      (s.sku IS NOT NULL AND coalesce(i.item_cortado,false) AND NOT coalesce(i.item_incluido,false) AND i.qtd_original>0 AND i.qtd_origem=0) removido_comp,
      (s.sku IS NULL AND coalesce(i.item_incluido,false) AND NOT coalesce(i.item_cortado,false) AND i.qtd_origem>0) candidato
    FROM bigmais_exp.pedidos_itens i JOIN pedidos p ON p.id=i.pedido_pk LEFT JOIN skus s ON s.sku=i.sku
  ), por_pedido AS MATERIALIZED (
    SELECT p.id,p.loja_id,p.rotulo loja,p.pedido_id pedido,p.data_nota_fiscal data,
      count(*) FILTER(WHERE composto) linhas_comp,
      count(DISTINCT sku) FILTER(WHERE composto) modelos_no_pedido,
      min(sku) FILTER(WHERE composto) modelo_unico,
      count(*) FILTER(WHERE NOT composto AND NOT incluido) outros_produtos,
      count(*) FILTER(WHERE removido_comp) linhas_removidas,
      coalesce(sum(qtd_original) FILTER(WHERE removido_comp),0) unidades_removidas,
      CASE WHEN count(*) FILTER(WHERE removido_comp AND valor_original IS NULL)=0 THEN coalesce(sum(valor_original) FILTER(WHERE removido_comp),0) END valor_removido,
      p.valor_pedido,
      count(*) FILTER(WHERE composto AND NOT cortado AND qtd_origem>0) linhas_comp_faturadas,
      CASE WHEN count(*) FILTER(WHERE composto AND NOT cortado AND qtd_origem>0 AND valor_origem IS NULL)=0 THEN coalesce(sum(valor_origem) FILTER(WHERE composto AND NOT cortado AND qtd_origem>0),0) END valor_comp_faturado,
      count(*) FILTER(WHERE candidato) linhas_adicionadas,
      CASE WHEN count(*) FILTER(WHERE candidato AND valor_origem IS NULL)=0 THEN coalesce(sum(valor_origem) FILTER(WHERE candidato),0) END valor_adicionado
    FROM pedidos p JOIN itens i ON i.pedido_pk=p.id GROUP BY p.id,p.loja_id,p.rotulo,p.pedido_id,p.data_nota_fiscal,p.valor_pedido
  ), classificados AS MATERIALIZED (
    SELECT x.*,
      CASE WHEN linhas_removidas=0 THEN 'SEM_REMOCAO_INTEGRAL'
        WHEN linhas_adicionadas=0 THEN 'SEM_INCLUSOES'
        WHEN valor_removido IS NULL OR valor_adicionado IS NULL THEN 'VALORES_INCOMPLETOS'
        WHEN linhas_removidas>1 THEN 'MULTIPLAS_COMPOSICOES'
        WHEN valor_removido=valor_adicionado THEN 'VALORES_COMPATIVEIS'
        ELSE 'DIFERENCA_DE_VALOR' END situacao,
      CASE WHEN linhas_removidas>0 AND linhas_adicionadas>0 THEN valor_adicionado-valor_removido END diferenca_indicativa
    FROM por_pedido x
  ), modelos_financeiros AS (
    SELECT modelo_unico sku,count(*) pedidos_modelo_unico,count(*) FILTER(WHERE valor_pedido IS NULL) sem_valor,
      sum(valor_pedido) valor_pedidos_modelo_unico FROM classificados WHERE modelos_no_pedido=1 GROUP BY 1
  ), modelos AS (
    SELECT sku,max(descricao) descricao,count(DISTINCT pedido_pk) pedidos,
      sum(qtd_original) FILTER(WHERE NOT incluido) unidades_originais,
      coalesce(sum(qtd_origem) FILTER(WHERE NOT cortado AND qtd_origem>0),0) unidades_faturadas,
      coalesce(sum(qtd_original) FILTER(WHERE removido_comp),0) unidades_removidas,
      CASE WHEN count(*) FILTER(WHERE NOT incluido AND valor_original IS NULL)=0 THEN sum(valor_original) FILTER(WHERE NOT incluido) END valor_original,
      CASE WHEN count(*) FILTER(WHERE NOT cortado AND qtd_origem>0 AND valor_origem IS NULL)=0 THEN coalesce(sum(valor_origem) FILTER(WHERE NOT cortado AND qtd_origem>0),0) END valor_faturado_sku
    FROM itens WHERE composto GROUP BY sku
  )
  SELECT jsonb_build_object(
    'total',(SELECT count(*) FROM classificados),
    'resumo',(SELECT jsonb_build_object('valor_comp_faturado',CASE WHEN count(*) FILTER(WHERE valor_comp_faturado IS NULL)=0 THEN sum(valor_comp_faturado) END,'valor_inclusoes_candidatas',CASE WHEN count(*) FILTER(WHERE linhas_removidas>0 AND valor_adicionado IS NULL)=0 THEN sum(valor_adicionado) FILTER(WHERE linhas_removidas>0) END,'valor_total_pedidos',sum(valor_pedido),'pedidos_varios_modelos',count(*) FILTER(WHERE modelos_no_pedido>1),'valor_pedidos_varios_modelos',sum(valor_pedido) FILTER(WHERE modelos_no_pedido>1),'varios_modelos_sem_valor',count(*) FILTER(WHERE modelos_no_pedido>1 AND valor_pedido IS NULL),'pedidos_sem_valor',count(*) FILTER(WHERE valor_pedido IS NULL),'pedidos',count(*),'com_remocao',count(*) FILTER(WHERE linhas_removidas>0),'com_indicio',count(*) FILTER(WHERE linhas_removidas>0 AND linhas_adicionadas>0),'sem_inclusoes',count(*) FILTER(WHERE linhas_removidas>0 AND linhas_adicionadas=0),'unidades_removidas',coalesce(sum(unidades_removidas),0),'valor_removido',CASE WHEN count(*) FILTER(WHERE valor_removido IS NULL)=0 THEN sum(valor_removido) END) FROM classificados),
    'modelos',coalesce((SELECT jsonb_agg(to_jsonb(m)||jsonb_build_object('pedidos_modelo_unico',coalesce(f.pedidos_modelo_unico,0),'valor_pedidos_modelo_unico',CASE WHEN f.pedidos_modelo_unico IS NULL THEN 0 ELSE f.valor_pedidos_modelo_unico END,'pedidos_sem_valor',coalesce(f.sem_valor,0)) ORDER BY m.sku) FROM modelos m LEFT JOIN modelos_financeiros f ON f.sku=m.sku),'[]'::jsonb),
    'pedidos',coalesce((SELECT jsonb_agg(to_jsonb(x)-'id' ORDER BY (x.linhas_removidas>0) DESC,x.data DESC,x.loja_id,x.pedido) FROM (SELECT * FROM classificados ORDER BY (linhas_removidas>0) DESC,data DESC,loja_id,pedido LIMIT 10 OFFSET p_offset) x),'[]'::jsonb),
    'itens',CASE WHEN p_pedido IS NOT NULL THEN coalesce((SELECT jsonb_agg(to_jsonb(i)-'pedido_pk'-'id' ORDER BY i.composto DESC,i.candidato DESC,i.cortado DESC,i.id) FROM itens i),'[]'::jsonb) ELSE '[]'::jsonb END,
    'referencias',CASE WHEN p_pedido IS NOT NULL THEN coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.sku,x.ordem) FROM (
      SELECT DISTINCT p.sku,c.versao,ci.ordem,ci.descricao_generica,ci.quantidade,ci.peso_individual_kg
      FROM itens i JOIN bigmais_exp.produtos p ON p.sku=i.sku JOIN bigmais_exp.cestas_composicoes_v1 c ON c.produto_id=p.id JOIN bigmais_exp.cestas_composicao_itens_v1 ci ON ci.cesta_id=c.id
      WHERE i.composto
    ) x),'[]'::jsonb) ELSE '[]'::jsonb END
  ) INTO resultado;
  RETURN resultado;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.dashboard_composicoes_v1(date,date,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION bigmais_exp.dashboard_composicoes_v1(date,date,text,text,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.bigmais_exp_dashboard_composicoes_v1(p_inicio date,p_fim date,p_loja text DEFAULT NULL,p_pedido text DEFAULT NULL,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT bigmais_exp.dashboard_composicoes_v1(p_inicio,p_fim,p_loja,p_pedido,p_offset);
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_dashboard_composicoes_v1(date,date,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_dashboard_composicoes_v1(date,date,text,text,integer) TO authenticated;
