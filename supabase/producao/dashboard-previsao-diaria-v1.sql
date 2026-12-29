-- DEV: previsão de atendimento, separada do faturamento por data da NF.
CREATE OR REPLACE FUNCTION bigmais_exp.dashboard_previsao_diaria_v1(p_data date,p_loja text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE ctx jsonb; resultado jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso negado'; END IF;
  PERFORM bigmais_exp.cargo_exigir_sessao_v1();
  ctx:=public.bigmais_exp_contexto_acesso();
  IF NOT (coalesce(ctx->'acoes','[]'::jsonb) ? 'consultar_dashboard') THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Dashboard não autorizado';
  END IF;
  IF p_data IS NULL OR NOT isfinite(p_data) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Data inválida'; END IF;
  IF p_loja IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'lojas') l WHERE l->>'id'=p_loja) THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Loja não autorizada';
  END IF;
  WITH pedidos AS MATERIALIZED (
    SELECT p.id,p.modalidade,p.valor_origem,
      coalesce(p.status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA')
        AND btrim(p.nota_fiscal) ~ '^[0-9]+$' AND btrim(p.nota_fiscal) !~ '^0+$' AND p.data_nota_fiscal IS NOT NULL,false) faturado
    FROM bigmais_exp.pedidos p
    WHERE p.arquivado_em IS NULL AND p.data_prevista=p_data
      AND p.modalidade IN ('ENTREGA','RETIRADA')
      AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE')
      AND (p_loja IS NULL OR p.loja_id=p_loja)
      AND EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'lojas') l WHERE l->>'id'=p.loja_id)
  ), itens AS (
    SELECT i.pedido_pk,i.qtd_origem,upper(btrim(i.unidade)) unidade,
      NOT coalesce(i.item_cortado,false) ativo
    FROM bigmais_exp.pedidos_itens i JOIN pedidos p ON p.id=i.pedido_pk
  ), carga AS (
    SELECT count(*) FILTER(WHERE ativo AND qtd_origem>0) itens,
      coalesce(sum(CASE
        WHEN ativo AND qtd_origem>0 AND unidade IN ('UN','UNIDADE') AND qtd_origem=trunc(qtd_origem) THEN qtd_origem
        WHEN ativo AND qtd_origem>0 AND unidade IN ('KG','PESO') THEN qtd_origem
        ELSE 0 END),0) volumes,
      count(*) FILTER(WHERE ativo AND qtd_origem>0 AND unidade IN ('KG','PESO')) linhas_peso,
      count(*) FILTER(WHERE ativo AND (qtd_origem IS NULL OR qtd_origem<0 OR
        (qtd_origem>0 AND (unidade IS NULL OR unidade NOT IN ('UN','UNIDADE','KG','PESO') OR
          (unidade IN ('UN','UNIDADE') AND qtd_origem<>trunc(qtd_origem)))))) linhas_indefinidas,
      (SELECT count(*) FROM pedidos p WHERE NOT EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens i WHERE i.pedido_pk=p.id)) pedidos_sem_itens
    FROM itens
  )
  SELECT jsonb_build_object('data',p_data,'ultima_importacao_confirmada',(SELECT max(i.concluido_em) FROM bigmais_exp.pedidos p JOIN bigmais_exp.importacoes_pedidos i ON i.id=p.ultima_importacao_id WHERE i.status='CONCLUIDA' AND (p_loja IS NULL OR p.loja_id=p_loja) AND EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'lojas') l WHERE l->>'id'=p.loja_id)),'resumo',jsonb_build_object(
    'pedidos',count(*),'entregas',count(*) FILTER(WHERE modalidade='ENTREGA'),
    'retiradas',count(*) FILTER(WHERE modalidade='RETIRADA'),
    'valor_previsto',sum(valor_origem),'sem_valor',count(*) FILTER(WHERE valor_origem IS NULL),
    'faturados',count(*) FILTER(WHERE faturado),'a_faturar',count(*) FILTER(WHERE NOT faturado)
  ) || (SELECT to_jsonb(c) FROM carga c)) INTO resultado FROM pedidos;
  RETURN resultado;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.dashboard_previsao_diaria_v1(date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION bigmais_exp.dashboard_previsao_diaria_v1(date,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.bigmais_exp_dashboard_previsao_diaria_v1(p_data date,p_loja text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT bigmais_exp.dashboard_previsao_diaria_v1(p_data,p_loja);
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_dashboard_previsao_diaria_v1(date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_dashboard_previsao_diaria_v1(date,text) TO authenticated;
