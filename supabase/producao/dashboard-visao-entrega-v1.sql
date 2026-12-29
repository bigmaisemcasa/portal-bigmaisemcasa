-- Dashboard DEV: consulta agregada, sem gravação de pedidos.
-- A função interna exige sessão ativa, perfil e permissões existentes, além de escopo por loja.
CREATE OR REPLACE FUNCTION bigmais_exp.dashboard_visao_entrega_v1(p_inicio date,p_fim date,p_loja text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb; ini date; fim date; max_data date; min_data date; resultado jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso negado'; END IF;
  PERFORM bigmais_exp.cargo_exigir_sessao_v1();
  c:=public.bigmais_exp_contexto_acesso();
  IF NOT (coalesce(c->'acoes','[]'::jsonb) ? 'consultar_dashboard') THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Dashboard não autorizado';
  END IF;
  IF p_loja IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c->'lojas') l WHERE l->>'id'=p_loja) THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Loja não autorizada';
  END IF;
  SELECT min(p.data_prevista),max(p.data_prevista) INTO min_data,max_data
    FROM bigmais_exp.pedidos p WHERE p.arquivado_em IS NULL AND (p_loja IS NULL OR p.loja_id=p_loja) AND EXISTS(SELECT 1 FROM jsonb_array_elements(c->'lojas') l WHERE l->>'id'=p.loja_id);
  fim:=coalesce(p_fim,max_data,(now() AT TIME ZONE 'America/Sao_Paulo')::date);
  ini:=coalesce(p_inicio,date_trunc('month',fim)::date);
  IF ini>fim OR fim-ini>92 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Selecione até 93 dias'; END IF;
  WITH lojas AS MATERIALIZED (
    SELECT l->>'id' id,l->>'rotulo' rotulo FROM jsonb_array_elements(c->'lojas') l WHERE p_loja IS NULL OR l->>'id'=p_loja
  ), pedidos AS MATERIALIZED (
    SELECT p.*,l.rotulo FROM bigmais_exp.pedidos p JOIN lojas l ON l.id=p.loja_id
    WHERE p.arquivado_em IS NULL AND p.data_prevista BETWEEN ini AND fim AND p.modalidade IN ('ENTREGA','RETIRADA')
  ), validos AS MATERIALIZED (
    SELECT p.*,l.rotulo FROM bigmais_exp.pedidos p JOIN lojas l ON l.id=p.loja_id
    WHERE p.arquivado_em IS NULL AND p.status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND btrim(p.nota_fiscal) ~ '^[0-9]+$' AND btrim(p.nota_fiscal) !~ '^0+$' AND p.data_nota_fiscal IS NOT NULL
      AND p.data_prevista BETWEEN ini AND fim AND p.modalidade IN ('ENTREGA','RETIRADA')
  ), itens AS MATERIALIZED (
    SELECT i.*,v.data_pedido FROM bigmais_exp.pedidos_itens i JOIN validos v ON v.id=i.pedido_pk WHERE c->'acoes' ? 'consultar_dashboard_produtos'
  ), skus_composicao AS (
    SELECT DISTINCT p.sku FROM bigmais_exp.cestas_composicoes_v1 c
    JOIN bigmais_exp.produtos p ON p.id=c.produto_id
  ), composicoes_candidatas AS MATERIALIZED (
    -- Cesta removida integralmente; o pedido inteiro é isolado mesmo sem inclusões.
    SELECT i.id,i.pedido_pk,i.sku,i.descricao,i.qtd_original,i.valor_original,i.motivo_corte
    FROM itens i JOIN skus_composicao s ON s.sku=i.sku
    WHERE i.item_cortado AND NOT coalesce(i.item_incluido,false) AND i.qtd_original>0 AND i.qtd_origem=0
  ), pedidos_com_composicao AS (
    SELECT DISTINCT i.pedido_pk FROM itens i JOIN skus_composicao s ON s.sku=i.sku
  ), itens_classificados AS MATERIALIZED (
    SELECT i.*, c.id IS NOT NULL composicao_pendente,p.pedido_pk IS NOT NULL pedido_com_cesta,
      (p.pedido_pk IS NOT NULL AND coalesce(i.item_incluido,false)) inclusao_pendente
    FROM itens i LEFT JOIN composicoes_candidatas c ON c.id=i.id
    LEFT JOIN pedidos_com_composicao p ON p.pedido_pk=i.pedido_pk
  ), base AS (
    SELECT count(*) pedidos,count(*) FILTER(WHERE modalidade='ENTREGA') entregas,count(*) FILTER(WHERE modalidade='RETIRADA') retiradas,
      sum(valor_origem) valor_faturado,
      sum(desconto_promocao) desconto_promocao, count(desconto_promocao) cobertura_promocao, count(*) FILTER(WHERE desconto_promocao>0) pedidos_promocao,
      sum(desconto_cupom) desconto_cupom, count(desconto_cupom) cobertura_cupom, count(*) FILTER(WHERE desconto_cupom>0) pedidos_cupom,
      sum(desconto_total_produtos) desconto_produtos, count(desconto_total_produtos) cobertura_produtos, count(*) FILTER(WHERE desconto_total_produtos>0) pedidos_produtos,
      sum(desconto_frete) desconto_frete, count(desconto_frete) cobertura_frete, count(*) FILTER(WHERE desconto_frete>0) pedidos_frete,
      sum(cashback) desconto_cashback, count(cashback) cobertura_cashback, count(*) FILTER(WHERE cashback>0) pedidos_cashback,
      count(*) FILTER(WHERE valor_original IS NOT NULL AND valor_origem IS NOT NULL) comparaveis,
      sum(valor_original) FILTER(WHERE valor_original IS NOT NULL AND valor_origem IS NOT NULL) inicial,
      sum(valor_origem) FILTER(WHERE valor_original IS NOT NULL AND valor_origem IS NOT NULL) final,
      sum(taxa_origem) FILTER(WHERE modalidade='ENTREGA') taxa_entrega,sum(taxa_origem) FILTER(WHERE modalidade='RETIRADA') taxa_retirada,
      sum(valor_origem) FILTER(WHERE modalidade='ENTREGA') valor_entrega,sum(valor_origem) FILTER(WHERE modalidade='RETIRADA') valor_retirada,
      count(*) FILTER(WHERE data_pedido=data_prevista) mesmo_dia,count(*) FILTER(WHERE data_prevista IS NOT NULL) com_previsao,
      count(*) FILTER(WHERE nullif(btrim(nota_fiscal),'') IS NOT NULL AND data_nota_fiscal IS NOT NULL) com_nf,
      count(*) FILTER(WHERE valor_origem IS NULL) sem_final,count(*) FILTER(WHERE taxa_origem IS NULL) sem_taxa
    FROM validos
  ), itens_base AS (
    SELECT count(*) FILTER(WHERE NOT coalesce(item_incluido,false)) linhas_originais,count(*) FILTER(WHERE qtd_origem>0 AND NOT coalesce(item_cortado,false)) linhas_atendidas,
      count(*) FILTER(WHERE qtd_origem>0 AND NOT coalesce(item_cortado,false) AND valor_origem IS NULL) linhas_atendidas_sem_valor,
      count(*) FILTER(WHERE (coalesce(item_cortado,false) OR qtd_origem<=0 OR qtd_origem IS NULL) AND coalesce(valor_origem,0)<>0) linhas_inativas_com_valor,
      count(*) FILTER(WHERE item_incluido AND (coalesce(item_cortado,false) OR qtd_origem<=0 OR qtd_origem IS NULL)) inclusoes_nao_atendidas,
      count(*) FILTER(WHERE item_incluido AND NOT inclusao_pendente AND qtd_origem>0 AND NOT coalesce(item_cortado,false)) incluidos,count(*) FILTER(WHERE item_cortado AND NOT composicao_pendente AND NOT pedido_com_cesta) cortados,
      count(*) FILTER(WHERE item_cortado AND NOT composicao_pendente AND NOT pedido_com_cesta AND lower(btrim(motivo_corte)) IN ('nao encontrado','não encontrado')) rupturas,
      sum(valor_origem) FILTER(WHERE item_incluido AND NOT inclusao_pendente AND qtd_origem>0 AND NOT coalesce(item_cortado,false)) valor_incluido,sum(valor_original) FILTER(WHERE item_cortado AND NOT composicao_pendente AND NOT pedido_com_cesta) valor_cortado,
      sum(valor_origem-valor_original) FILTER(WHERE upper(btrim(unidade)) IN ('KG','PESO') AND NOT pedido_com_cesta AND NOT coalesce(item_cortado,false) AND NOT coalesce(item_incluido,false)) variacao_kg,
      sum(qtd_origem) FILTER(WHERE upper(btrim(unidade)) IN ('UN','UNIDADE')) un,
      sum(qtd_origem) FILTER(WHERE upper(btrim(unidade)) IN ('KG','PESO')) kg
      ,count(*) FILTER(WHERE item_cortado) cortes_origem
      ,count(*) FILTER(WHERE item_cortado AND pedido_com_cesta) cortes_pedidos_com_cesta
      ,count(*) FILTER(WHERE item_cortado AND pedido_com_cesta AND NOT composicao_pendente) outros_cortes_pedidos_com_cesta
      ,count(DISTINCT pedido_pk) FILTER(WHERE pedido_com_cesta) pedidos_com_cesta
      ,count(*) FILTER(WHERE item_incluido) inclusoes_origem
      ,count(*) FILTER(WHERE NOT pedido_com_cesta AND item_cortado AND qtd_origem=0 AND qtd_original>0 AND NOT coalesce(item_incluido,false) AND lower(btrim(motivo_corte)) IN ('nao encontrado','não encontrado')) rupturas_integrais
      ,count(DISTINCT pedido_pk) FILTER(WHERE NOT pedido_com_cesta AND item_cortado AND qtd_origem=0 AND qtd_original>0 AND NOT coalesce(item_incluido,false) AND lower(btrim(motivo_corte)) IN ('nao encontrado','não encontrado')) pedidos_afetados_ruptura
      ,count(*) FILTER(WHERE NOT pedido_com_cesta AND NOT coalesce(item_incluido,false) AND qtd_original>0) linhas_solicitadas_sem_cesta
      ,sum(valor_original) FILTER(WHERE NOT pedido_com_cesta AND item_cortado AND qtd_origem=0 AND qtd_original>0 AND NOT coalesce(item_incluido,false) AND lower(btrim(motivo_corte)) IN ('nao encontrado','não encontrado')) valor_rupturas_integrais
      ,count(*) FILTER(WHERE NOT pedido_com_cesta AND item_cortado AND qtd_origem=0 AND qtd_original>0 AND NOT coalesce(item_incluido,false) AND lower(btrim(motivo_corte)) IN ('nao encontrado','não encontrado') AND valor_original IS NULL) rupturas_sem_valor
      ,coalesce(sum(CASE WHEN NOT coalesce(item_cortado,false) AND qtd_origem>0 AND (upper(btrim(unidade)) IN ('KG','PESO') OR (upper(btrim(unidade)) IN ('UN','UNIDADE') AND qtd_origem=trunc(qtd_origem))) THEN qtd_origem ELSE 0 END),0) volumes_faturados
      ,count(*) FILTER(WHERE NOT coalesce(item_cortado,false) AND (qtd_origem IS NULL OR qtd_origem<0 OR (qtd_origem>0 AND (upper(btrim(unidade)) IS NULL OR upper(btrim(unidade)) NOT IN ('UN','UNIDADE','KG','PESO') OR (upper(btrim(unidade)) IN ('UN','UNIDADE') AND qtd_origem<>trunc(qtd_origem)))))) linhas_volume_indefinido
      ,(SELECT count(*) FROM validos v WHERE NOT EXISTS(SELECT 1 FROM itens i WHERE i.pedido_pk=v.id)) pedidos_sem_itens
      ,count(*) FILTER(WHERE composicao_pendente) composicoes_pendentes
      ,count(*) FILTER(WHERE composicao_pendente AND lower(btrim(motivo_corte)) IN ('nao encontrado','não encontrado')) rupturas_composicao_pendentes
      ,sum(valor_original) FILTER(WHERE composicao_pendente) valor_composicoes_pendentes
      ,count(*) FILTER(WHERE inclusao_pendente AND qtd_origem>0 AND NOT coalesce(item_cortado,false)) inclusoes_pendentes
      ,sum(valor_origem) FILTER(WHERE inclusao_pendente AND qtd_origem>0 AND NOT coalesce(item_cortado,false)) valor_inclusoes_pendentes
    FROM itens_classificados
  )
  SELECT jsonb_build_object(
    'base_data','data_prevista','inicio',ini,'fim',fim,'base_inicio',min_data,'base_fim',max_data,
    'ultima_importacao',(SELECT max(v.atualizado_em) FROM bigmais_exp.pedidos v JOIN lojas l ON l.id=v.loja_id),
    'operacional',(SELECT jsonb_build_object('recebidos',count(*),'cancelados',count(*) FILTER(WHERE status_origem='CANCELADO'),'sem_criterio_fiscal',count(*) FILTER(WHERE status_origem IS DISTINCT FROM 'CANCELADO' AND NOT coalesce(status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND btrim(nota_fiscal) ~ '^[0-9]+$' AND btrim(nota_fiscal) !~ '^0+$' AND data_nota_fiscal IS NOT NULL,false))) FROM pedidos),
    'ultima_importacao_confirmada',(SELECT max(i.concluido_em) FROM bigmais_exp.pedidos p JOIN lojas l ON l.id=p.loja_id JOIN bigmais_exp.importacoes_pedidos i ON i.id=p.ultima_importacao_id WHERE i.status='CONCLUIDA'),
    'a_faturar',(SELECT jsonb_build_object('pedidos',count(*) FILTER(WHERE status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') AND NOT coalesce(status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND btrim(nota_fiscal) ~ '^[0-9]+$' AND btrim(nota_fiscal) !~ '^0+$' AND data_nota_fiscal IS NOT NULL,false)),'valor',sum(valor_origem) FILTER(WHERE status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') AND NOT coalesce(status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND btrim(nota_fiscal) ~ '^[0-9]+$' AND btrim(nota_fiscal) !~ '^0+$' AND data_nota_fiscal IS NOT NULL,false)),'sem_valor',count(*) FILTER(WHERE status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') AND NOT coalesce(status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND btrim(nota_fiscal) ~ '^[0-9]+$' AND btrim(nota_fiscal) !~ '^0+$' AND data_nota_fiscal IS NOT NULL,false) AND valor_origem IS NULL)) FROM pedidos),
    'resumo',(SELECT to_jsonb(b) FROM base b),
    'itens',CASE WHEN c->'acoes' ? 'consultar_dashboard_produtos' THEN (SELECT to_jsonb(i) FROM itens_base i) END,
    'status',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.quantidade DESC) FROM (SELECT coalesce(status_origem,'NÃO INFORMADO') nome,count(*) quantidade FROM pedidos GROUP BY 1) s),'[]'::jsonb),
    'diario',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.data) FROM (SELECT data_prevista data,count(*) pedidos,sum(valor_origem) valor,count(*) FILTER(WHERE valor_origem IS NULL) pendentes FROM validos GROUP BY 1) s),'[]'::jsonb)
  ) INTO resultado;
  IF NOT (c->'acoes' ? 'consultar_dashboard_produtos') THEN resultado:=resultado-'itens'; END IF;
  RETURN resultado;
END;
$$;
REVOKE ALL ON FUNCTION bigmais_exp.dashboard_visao_entrega_v1(date,date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION bigmais_exp.dashboard_visao_entrega_v1(date,date,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.bigmais_exp_dashboard_visao_entrega_v1(p_inicio date DEFAULT NULL,p_fim date DEFAULT NULL,p_loja text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT bigmais_exp.dashboard_visao_entrega_v1(p_inicio,p_fim,p_loja);
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_dashboard_visao_entrega_v1(date,date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_dashboard_visao_entrega_v1(date,date,text) TO authenticated;
