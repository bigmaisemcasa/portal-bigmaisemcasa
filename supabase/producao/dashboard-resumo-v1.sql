-- Dashboard DEV: consulta agregada, sem gravação de pedidos.
-- A função interna exige sessão ativa, perfil e permissões existentes, além de escopo por loja.
CREATE OR REPLACE FUNCTION bigmais_exp.dashboard_resumo_v1(p_inicio date,p_fim date,p_loja text)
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
  SELECT min(p.data_pedido),max(greatest(p.data_pedido,p.data_nota_fiscal)) INTO min_data,max_data
    FROM bigmais_exp.pedidos p WHERE p.arquivado_em IS NULL AND (p_loja IS NULL OR p.loja_id=p_loja) AND EXISTS(SELECT 1 FROM jsonb_array_elements(c->'lojas') l WHERE l->>'id'=p.loja_id);
  fim:=coalesce(p_fim,max_data,(now() AT TIME ZONE 'America/Sao_Paulo')::date);
  ini:=coalesce(p_inicio,date_trunc('month',fim)::date);
  IF ini>fim OR fim-ini>92 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Selecione até 93 dias'; END IF;
  WITH lojas AS MATERIALIZED (
    SELECT l->>'id' id,l->>'rotulo' rotulo FROM jsonb_array_elements(c->'lojas') l WHERE p_loja IS NULL OR l->>'id'=p_loja
  ), pedidos AS MATERIALIZED (
    SELECT p.*,l.rotulo FROM bigmais_exp.pedidos p JOIN lojas l ON l.id=p.loja_id
    WHERE p.arquivado_em IS NULL AND p.data_pedido BETWEEN ini AND fim
  ), validos AS MATERIALIZED (
    SELECT p.*,l.rotulo FROM bigmais_exp.pedidos p JOIN lojas l ON l.id=p.loja_id
    WHERE p.arquivado_em IS NULL AND p.status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND btrim(p.nota_fiscal) ~ '^[0-9]+$' AND btrim(p.nota_fiscal) !~ '^0+$' AND p.data_nota_fiscal IS NOT NULL
      AND p.data_nota_fiscal BETWEEN ini AND fim
  ), itens AS MATERIALIZED (
    SELECT i.*,v.data_pedido FROM bigmais_exp.pedidos_itens i JOIN validos v ON v.id=i.pedido_pk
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
  ), tot_itens AS (
    SELECT pedido_pk,count(*) n,count(*) FILTER(WHERE valor_origem IS NULL) faltam,
      count(*) FILTER(WHERE (coalesce(item_cortado,false) OR qtd_origem<=0 OR qtd_origem IS NULL) AND coalesce(valor_origem,0)<>0) inativos_valor,
      sum(valor_origem) total FROM itens GROUP BY 1
  ), conc AS MATERIALIZED (
    SELECT v.id,v.pedido_id,v.rotulo,v.valor_origem informado,
      CASE WHEN t.n>0 AND t.faltam=0 AND t.inativos_valor=0 THEN t.total+v.taxa_origem-v.desconto_total_produtos-v.cashback END calculado
    FROM validos v LEFT JOIN tot_itens t ON t.pedido_pk=v.id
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
      ,count(*) FILTER(WHERE composicao_pendente) composicoes_pendentes
      ,count(*) FILTER(WHERE composicao_pendente AND lower(btrim(motivo_corte)) IN ('nao encontrado','não encontrado')) rupturas_composicao_pendentes
      ,sum(valor_original) FILTER(WHERE composicao_pendente) valor_composicoes_pendentes
      ,count(*) FILTER(WHERE inclusao_pendente AND qtd_origem>0 AND NOT coalesce(item_cortado,false)) inclusoes_pendentes
      ,sum(valor_origem) FILTER(WHERE inclusao_pendente AND qtd_origem>0 AND NOT coalesce(item_cortado,false)) valor_inclusoes_pendentes
    FROM itens_classificados
  ), prod AS (
    SELECT sku,max(descricao) descricao,CASE upper(btrim(unidade)) WHEN 'UNIDADE' THEN 'UN' WHEN 'PESO' THEN 'KG' ELSE coalesce(nullif(upper(btrim(unidade)),''),'NÃO INFORMADA') END unidade,
      coalesce(sum(qtd_origem) FILTER(WHERE qtd_origem>0 AND NOT coalesce(item_cortado,false)),0) quantidade,sum(valor_origem) FILTER(WHERE qtd_origem>0 AND NOT coalesce(item_cortado,false)) valor,
      count(*) FILTER(WHERE item_cortado AND NOT composicao_pendente AND NOT pedido_com_cesta) cortes,sum(qtd_original) FILTER(WHERE item_cortado AND NOT composicao_pendente AND NOT pedido_com_cesta) qtd_cortada,sum(valor_original) FILTER(WHERE item_cortado AND NOT composicao_pendente AND NOT pedido_com_cesta) valor_cortado,
      count(*) FILTER(WHERE item_incluido AND NOT inclusao_pendente AND qtd_origem>0 AND NOT coalesce(item_cortado,false)) inclusoes,sum(qtd_origem) FILTER(WHERE item_incluido AND NOT inclusao_pendente AND qtd_origem>0 AND NOT coalesce(item_cortado,false)) qtd_incluida,sum(valor_origem) FILTER(WHERE item_incluido AND NOT inclusao_pendente AND qtd_origem>0 AND NOT coalesce(item_cortado,false)) valor_incluido,
      sum(qtd_original) FILTER(WHERE upper(btrim(unidade)) IN ('KG','PESO') AND NOT pedido_com_cesta AND NOT coalesce(item_cortado,false) AND NOT coalesce(item_incluido,false) AND qtd_original IS NOT NULL AND qtd_origem IS NOT NULL) peso_inicial,
      sum(qtd_origem) FILTER(WHERE upper(btrim(unidade)) IN ('KG','PESO') AND NOT pedido_com_cesta AND NOT coalesce(item_cortado,false) AND NOT coalesce(item_incluido,false) AND qtd_original IS NOT NULL AND qtd_origem IS NOT NULL) peso_final,
      sum(valor_original) FILTER(WHERE upper(btrim(unidade)) IN ('KG','PESO') AND NOT pedido_com_cesta AND NOT coalesce(item_cortado,false) AND NOT coalesce(item_incluido,false) AND valor_original IS NOT NULL AND valor_origem IS NOT NULL) peso_valor_inicial,
      sum(valor_origem) FILTER(WHERE upper(btrim(unidade)) IN ('KG','PESO') AND NOT pedido_com_cesta AND NOT coalesce(item_cortado,false) AND NOT coalesce(item_incluido,false) AND valor_original IS NOT NULL AND valor_origem IS NOT NULL) peso_valor_final,
      sum(qtd_origem-qtd_original) FILTER(WHERE upper(btrim(unidade)) IN ('KG','PESO') AND NOT pedido_com_cesta AND NOT coalesce(item_cortado,false) AND NOT coalesce(item_incluido,false)) variacao_qtd,
      sum(valor_origem-valor_original) FILTER(WHERE upper(btrim(unidade)) IN ('KG','PESO') AND NOT pedido_com_cesta AND NOT coalesce(item_cortado,false) AND NOT coalesce(item_incluido,false)) variacao_valor,
      count(*) FILTER(WHERE item_cortado AND NOT composicao_pendente AND NOT pedido_com_cesta AND lower(btrim(motivo_corte)) IN ('nao encontrado','não encontrado')) rupturas
    FROM itens_classificados GROUP BY sku,3
  ), cli AS (
    SELECT v.id,v.valor_origem, nullif(upper(btrim(c.dados->>'bairro')),'') bairro,
      CASE WHEN c.dados->>'cpf' ~ '^[0-9]{11}$' THEN c.dados->>'cpf' END cpf,
      nullif(btrim(c.dados->>'nome'),'') nome,nullif(upper(btrim(d.forma_pagamento)),'') forma_pagamento,nullif(upper(btrim(d.status_pagamento)),'') status_pagamento
    FROM validos v LEFT JOIN bigmais_exp.pedidos_clientes_posvenda_v1 c ON c.pedido_pk=v.id
    LEFT JOIN bigmais_exp.pedidos_detalhes d ON d.pedido_pk=v.id
  ), agenda AS (
    SELECT l.rotulo loja,p.data_prevista data,count(*) previstos,count(*) FILTER(WHERE p.status_origem='ENTREGUE') concluidos
    FROM bigmais_exp.pedidos p JOIN lojas l ON l.id=p.loja_id WHERE p.arquivado_em IS NULL AND p.modalidade='ENTREGA' AND p.status_origem<>'CANCELADO' AND p.data_prevista BETWEEN ini AND fim GROUP BY 1,2
  ), lanc AS (
    SELECT l.rotulo loja,e.data,sum(e.quantidade) lancados FROM bigmais_exp.lancamentos_entregas e JOIN lojas l ON l.rotulo=e.loja
    WHERE e.data BETWEEN ini AND fim AND upper(btrim(e.funcao))='MOTORISTA' GROUP BY 1,2
  ), turnos AS (
    SELECT rotulo loja,modalidade,
      coalesce(nullif(btrim(regexp_replace(turno,'^[0-9]+[[:space:]]*-[[:space:]]*LOJA[[:space:]]+[0-9]+[[:space:]]*-[[:space:]]*(ENTREGA|RETIRADA)[[:space:]]*-[[:space:]]*','','i')),''),'NÃO INFORMADO') turno,
      count(*) pedidos,sum(valor_origem) valor,count(*) FILTER(WHERE valor_origem IS NULL) sem_valor
    FROM validos WHERE c->'acoes' ? 'consultar_dashboard_entregas' GROUP BY 1,2,3
  ), turnos_previstos AS (
    SELECT l.rotulo loja,p.modalidade,
      coalesce(nullif(btrim(regexp_replace(p.turno,'^[0-9]+[[:space:]]*-[[:space:]]*LOJA[[:space:]]+[0-9]+[[:space:]]*-[[:space:]]*(ENTREGA|RETIRADA)[[:space:]]*-[[:space:]]*','','i')),''),'NÃO INFORMADO') turno,
      count(*) pedidos,sum(p.valor_origem) valor,count(*) FILTER(WHERE p.valor_origem IS NULL) sem_valor,
      count(*) FILTER(WHERE p.status_origem='ENTREGUE') concluidos,
      count(*) FILTER(WHERE coalesce(p.status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND btrim(p.nota_fiscal) ~ '^[0-9]+$' AND btrim(p.nota_fiscal) !~ '^0+$' AND p.data_nota_fiscal IS NOT NULL,false)) faturados,
      count(*) FILTER(WHERE NOT coalesce(p.status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND btrim(p.nota_fiscal) ~ '^[0-9]+$' AND btrim(p.nota_fiscal) !~ '^0+$' AND p.data_nota_fiscal IS NOT NULL,false)) a_faturar,
      sum(p.valor_origem) FILTER(WHERE coalesce(p.status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND btrim(p.nota_fiscal) ~ '^[0-9]+$' AND btrim(p.nota_fiscal) !~ '^0+$' AND p.data_nota_fiscal IS NOT NULL,false)) valor_faturado
    FROM bigmais_exp.pedidos p JOIN lojas l ON l.id=p.loja_id
    WHERE c->'acoes' ? 'consultar_dashboard_entregas' AND p.arquivado_em IS NULL AND p.data_prevista BETWEEN ini AND fim
      AND p.modalidade IN ('ENTREGA','RETIRADA')
      AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE')
    GROUP BY 1,2,3
  ), sep_ped AS MATERIALIZED (
    SELECT v.id,v.rotulo loja,v.data_nota_fiscal,v.valor_origem,
      CASE WHEN btrim(d.separadores) ~ '^[0-9]{1,20}[[:space:]]*-[[:space:]]*[^,;|/]+$'
        AND (SELECT count(*) FROM regexp_matches(d.separadores,'[0-9]+[[:space:]]*-','g'))=1
        THEN substring(btrim(d.separadores) from '^[0-9]{1,20}') END chapa,
      CASE WHEN nullif(btrim(d.separadores),'') IS NULL THEN 'NÃO INFORMADO'
        WHEN btrim(d.separadores) ~ '^[0-9]{1,20}[[:space:]]*-[[:space:]]*[^,;|/]+$'
        AND (SELECT count(*) FROM regexp_matches(d.separadores,'[0-9]+[[:space:]]*-','g'))=1
        THEN btrim(regexp_replace(btrim(d.separadores),'^[0-9]+[[:space:]]*-[[:space:]]*',''))
        ELSE 'MÚLTIPLOS OU A CONFERIR' END nome
    FROM validos v LEFT JOIN bigmais_exp.pedidos_detalhes d ON d.pedido_pk=v.id
    WHERE c->'acoes' ? 'consultar_dashboard_produtividade'
  ), sep_itens AS (
    SELECT i.pedido_pk,count(*) FILTER(WHERE i.qtd_origem>0 AND NOT coalesce(i.item_cortado,false)) linhas,
      sum(i.qtd_origem) FILTER(WHERE i.qtd_origem>0 AND NOT coalesce(i.item_cortado,false) AND upper(btrim(i.unidade)) IN ('UN','UNIDADE')) un,
      sum(i.qtd_origem) FILTER(WHERE i.qtd_origem>0 AND NOT coalesce(i.item_cortado,false) AND upper(btrim(i.unidade)) IN ('KG','PESO')) kg
    FROM itens i JOIN sep_ped p ON p.id=i.pedido_pk GROUP BY 1
  ), separadores AS (
    SELECT p.loja,p.chapa,max(p.nome) nome,count(*) pedidos,count(DISTINCT p.data_nota_fiscal) dias,
      sum(p.valor_origem) valor,count(*) FILTER(WHERE p.valor_origem IS NULL) sem_valor,
      sum(i.linhas) linhas,sum(i.un) un,sum(i.kg) kg
    FROM sep_ped p LEFT JOIN sep_itens i ON i.pedido_pk=p.id
    GROUP BY p.loja,p.chapa,CASE WHEN p.chapa IS NULL THEN p.nome END
  ), motoristas AS (
    SELECT l.rotulo loja,e.entregador_id,max(e.entregador_nome) nome,upper(btrim(e.funcao)) funcao,
      count(DISTINCT e.data) dias,count(*) registros,sum(e.quantidade) quantidade,
      CASE WHEN c->'acoes' ? 'consultar_entregas' THEN sum(e.valor_comissao) END comissao,
      CASE WHEN c->'acoes' ? 'consultar_entregas' THEN count(*) FILTER(WHERE e.valor_comissao IS NULL) END sem_comissao
    FROM bigmais_exp.lancamentos_entregas e JOIN lojas l ON l.rotulo=e.loja
    WHERE c->'acoes' ? 'consultar_dashboard_entregas' AND e.data BETWEEN ini AND fim
      AND upper(btrim(e.funcao)) IN ('MOTORISTA','AJUDANTE')
    GROUP BY 1,2,4
  ), entregas AS (
    SELECT coalesce(a.loja,e.loja) loja,coalesce(a.data,e.data) data,coalesce(a.previstos,0) previstos,coalesce(a.concluidos,0) concluidos,e.lancados lancados,e.lancados-coalesce(a.concluidos,0) diferenca
    FROM agenda a FULL JOIN lanc e USING(loja,data)
  ), sol_origem AS MATERIALIZED (
    SELECT s.*,l.id loja_id,
      count(*) OVER (PARTITION BY s.loja,s.tipo,s.protocolo) repeticoes,
      CASE WHEN btrim(s.json_completo->>'valorEstorno') ~ '^R\$[[:space:]]*([0-9]+|[0-9]{1,3}(\.[0-9]{3})+),[0-9]{2}$'
        THEN replace(replace(regexp_replace(s.json_completo->>'valorEstorno','[^0-9,.]','','g'),'.',''),',','.')::numeric END estorno_valor,
      CASE WHEN btrim(s.json_completo->>'valorDevolvido') ~ '^R\$[[:space:]]*([0-9]+|[0-9]{1,3}(\.[0-9]{3})+),[0-9]{2}$'
        THEN replace(replace(regexp_replace(s.json_completo->>'valorDevolvido','[^0-9,.]','','g'),'.',''),',','.')::numeric END devolvido_valor
    FROM bigmais_exp.solicitacoes s JOIN lojas l ON l.rotulo=s.loja
  ), sol_periodo AS MATERIALIZED (
    SELECT s.*,
      EXISTS(SELECT 1 FROM bigmais_exp.pedidos p WHERE p.loja_id=s.loja_id AND p.pedido_id=btrim(s.pedido)) pedido_localizado,
      EXISTS(SELECT 1 FROM sol_origem d WHERE d.loja=s.loja AND d.tipo='DEV' AND d.protocolo=s.protocolo_devolucao AND d.pedido=s.pedido AND d.repeticoes=1) dev_localizada
    FROM sol_origem s
    WHERE s.data_solicitacao ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}' AND (substr(s.data_solicitacao,7,4)||'-'||substr(s.data_solicitacao,4,2)||'-'||substr(s.data_solicitacao,1,2)) BETWEEN ini::text AND fim::text
  ), sol AS (
    SELECT tipo,status,count(*) quantidade,
      sum(estorno_valor) FILTER(WHERE tipo='EST' AND repeticoes=1 AND nullif(btrim(protocolo),'') IS NOT NULL AND json_completo->>'pedidoNaoPago' IS DISTINCT FROM 'true') valor_estorno,
      sum(devolvido_valor) FILTER(WHERE tipo='EST' AND repeticoes=1 AND nullif(btrim(protocolo),'') IS NOT NULL) valor_devolvido_registrado,
      count(*) FILTER(WHERE tipo='EST' AND (estorno_valor IS NULL OR repeticoes<>1 OR nullif(btrim(protocolo),'') IS NULL)) sem_valor,
      count(*) FILTER(WHERE tipo='EST' AND json_completo->>'pedidoNaoPago'='true') nao_pago,
      count(*) FILTER(WHERE pedido_localizado) pedidos_localizados,
      count(*) FILTER(WHERE tipo='EST' AND dev_localizada) dev_vinculadas
    FROM sol_periodo GROUP BY 1,2
  ), motivos AS (
    SELECT tipo,
      CASE WHEN lower(btrim(motivo)) IN ('produto avariado','produto vencido','produto errado / trocado','desistência do cliente','quis devolver','comprou errado','comprou produto errado','não gostou do produto','solicitado pelo cliente','produto não foi entregue','produto mandado errado','produto danificado no transporte','produto avariado no transporte','produto com qualidade comprometida','produto não enviado','item não foi entregue','cancelou compra') THEN lower(btrim(motivo))
      WHEN nullif(btrim(motivo),'') IS NULL THEN 'não informado' ELSE 'outros motivos' END motivo,
      count(*) quantidade FROM sol_periodo GROUP BY 1,2
  )
  SELECT jsonb_build_object(
    'inicio',ini,'fim',fim,'base_inicio',min_data,'base_fim',max_data,
    'ultima_importacao',(SELECT max(v.atualizado_em) FROM bigmais_exp.pedidos v JOIN lojas l ON l.id=v.loja_id),
    'operacional',(SELECT jsonb_build_object('recebidos',count(*),'cancelados',count(*) FILTER(WHERE status_origem='CANCELADO'),'sem_criterio_fiscal',count(*) FILTER(WHERE status_origem IS DISTINCT FROM 'CANCELADO' AND NOT coalesce(status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND btrim(nota_fiscal) ~ '^[0-9]+$' AND btrim(nota_fiscal) !~ '^0+$' AND data_nota_fiscal IS NOT NULL,false))) FROM pedidos),
    'resumo',(SELECT to_jsonb(b) FROM base b),'itens',(SELECT to_jsonb(i)||jsonb_build_object('valor_total_ranking_produtos',(SELECT sum(valor) FROM prod WHERE quantidade>0)) FROM itens_base i),
    'status',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.quantidade DESC) FROM (SELECT coalesce(status_origem,'NÃO INFORMADO') nome,count(*) quantidade FROM pedidos GROUP BY 1) s),'[]'::jsonb),
    'diario',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.data) FROM (SELECT data_nota_fiscal data,count(*) pedidos,sum(valor_origem) valor,count(*) FILTER(WHERE valor_origem IS NULL) pendentes FROM validos GROUP BY 1) s),'[]'::jsonb),
    'rotas',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.valor DESC NULLS LAST) FROM (SELECT coalesce(nullif(btrim(rota),''),'SEM ROTA') nome,count(*) pedidos,sum(valor_origem) valor FROM validos WHERE modalidade='ENTREGA' GROUP BY 1 ORDER BY sum(valor_origem) DESC NULLS LAST LIMIT 20) s),'[]'::jsonb),
    'bairros',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.valor DESC NULLS LAST) FROM (SELECT bairro nome,count(*) pedidos,sum(valor_origem) valor FROM cli WHERE bairro IS NOT NULL GROUP BY 1 ORDER BY sum(valor_origem) DESC NULLS LAST LIMIT 20) s),'[]'::jsonb),
    'clientes',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.valor DESC NULLS LAST) FROM (SELECT coalesce(max(nome),'Cliente identificado') nome,count(*) pedidos,sum(valor_origem) valor FROM cli WHERE cpf IS NOT NULL GROUP BY cpf ORDER BY sum(valor_origem) DESC NULLS LAST LIMIT 20) s),'[]'::jsonb),
    'cobertura',(SELECT jsonb_build_object('bairro',count(bairro),'cliente',count(cpf),'pagamento',count(forma_pagamento)) FROM cli),
    'pagamentos',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.quantidade DESC) FROM (SELECT coalesce(forma_pagamento,'NÃO INFORMADO') nome,count(*) quantidade,sum(valor_origem) valor FROM cli GROUP BY 1) s),'[]'::jsonb),
    'status_pagamento',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.quantidade DESC) FROM (SELECT coalesce(status_pagamento,'NÃO INFORMADO') nome,count(*) quantidade FROM cli GROUP BY 1) s),'[]'::jsonb),
    'vendidos',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.valor DESC NULLS LAST) FROM (SELECT * FROM prod WHERE quantidade>0 ORDER BY valor DESC NULLS LAST LIMIT 20) s),'[]'::jsonb),
    'composicoes_pendentes',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.valor_original DESC NULLS LAST,s.sku) FROM (
      SELECT sku,max(descricao) descricao,count(*) linhas,count(DISTINCT pedido_pk) pedidos,sum(qtd_original) quantidade,sum(valor_original) valor_original,
        count(*) FILTER(WHERE lower(btrim(motivo_corte)) IN ('nao encontrado','não encontrado')) rupturas_origem
      FROM composicoes_candidatas GROUP BY sku
    ) s),'[]'::jsonb),
    'equivalencias',jsonb_build_object('grupos','[]'::jsonb,'sem_mapeamento','[]'::jsonb),
    'cortes',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.valor_cortado DESC NULLS LAST) FROM (SELECT * FROM prod WHERE cortes>0 ORDER BY valor_cortado DESC NULLS LAST LIMIT 20) s),'[]'::jsonb),
    'inclusoes',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.valor_incluido DESC NULLS LAST) FROM (SELECT * FROM prod WHERE inclusoes>0 ORDER BY valor_incluido DESC NULLS LAST LIMIT 20) s),'[]'::jsonb),
    'peso',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY abs(s.variacao_valor) DESC NULLS LAST) FROM (SELECT * FROM prod WHERE variacao_valor<>0 ORDER BY abs(variacao_valor) DESC NULLS LAST LIMIT 20) s),'[]'::jsonb),
    'entregas',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.data,e.loja) FROM entregas e),'[]'::jsonb),
    'entregadores',coalesce((SELECT jsonb_agg(to_jsonb(m)-'entregador_id' ORDER BY m.funcao,m.quantidade DESC NULLS LAST,m.nome,m.loja) FROM motoristas m),'[]'::jsonb),
    'comissoes_autorizadas',c->'acoes' ? 'consultar_entregas',
    'turnos',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.loja,t.modalidade,t.turno) FROM turnos t),'[]'::jsonb),
    'turnos_previstos',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.loja,t.modalidade,t.turno) FROM turnos_previstos t),'[]'::jsonb),
    'separadores',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.pedidos DESC,t.loja,t.nome) FROM separadores t),'[]'::jsonb),
    'cobertura_entregas',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.loja) FROM (SELECT l.rotulo loja,max(e.data) ultima_data FROM lojas l LEFT JOIN bigmais_exp.lancamentos_entregas e ON l.rotulo=e.loja AND upper(btrim(e.funcao))='MOTORISTA' GROUP BY 1) x),'[]'::jsonb),
    'solicitacoes',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.tipo,s.status) FROM sol s),'[]'::jsonb),
    'posvenda',(SELECT jsonb_build_object(
      'devolucoes_concluidas',coalesce(sum(quantidade) FILTER(WHERE tipo='DEV' AND status='Concluída'),0),
      'trocas_concluidas',coalesce(sum(quantidade) FILTER(WHERE tipo='TRC' AND status='Concluída'),0),
      'estornos_concluidos',coalesce(sum(quantidade) FILTER(WHERE tipo='EST' AND status='Concluída'),0),
      'valor_estornos_concluidos',sum(valor_estorno) FILTER(WHERE tipo='EST' AND status='Concluída'),
      'valor_estornos_pendentes',sum(valor_estorno) FILTER(WHERE tipo='EST' AND status='Aguardando Financeiro'),
      'estornos_sem_valor',coalesce(sum(sem_valor) FILTER(WHERE tipo='EST' AND status='Concluída'),0),
      'estornos_pendentes_sem_valor',coalesce(sum(sem_valor) FILTER(WHERE tipo='EST' AND status='Aguardando Financeiro'),0),
      'estornos_vinculados',coalesce(sum(dev_vinculadas) FILTER(WHERE tipo='EST'),0)) FROM sol),
    'motivos_posvenda',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.quantidade DESC,m.tipo,m.motivo) FROM motivos m),'[]'::jsonb),
    'conciliacao',(SELECT jsonb_build_object('corretos',count(*) FILTER(WHERE informado=calculado),'divergentes',count(*) FILTER(WHERE informado<>calculado),'pendentes',count(*) FILTER(WHERE informado IS NULL OR calculado IS NULL)) FROM conc),
    'divergencias',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY abs(s.diferenca) DESC NULLS LAST) FROM (SELECT rotulo loja,pedido_id pedido,informado,calculado,informado-calculado diferenca FROM conc WHERE informado IS DISTINCT FROM calculado OR informado IS NULL ORDER BY abs(informado-calculado) DESC NULLS LAST LIMIT 100) s),'[]'::jsonb)
  ) INTO resultado;
  -- Dados de abas não autorizadas não são enviados ao cliente.
  IF NOT (c->'acoes' ? 'consultar_dashboard_comercial') THEN
    resultado:=resultado-ARRAY['bairros','clientes','cobertura','pagamentos','status_pagamento'];
  END IF;
  IF NOT (c->'acoes' ? 'consultar_dashboard_produtos') THEN
    resultado:=resultado-ARRAY['vendidos','cortes','inclusoes','peso'];
    IF c->'acoes' ? 'consultar_dashboard_composicoes' THEN
      resultado:=jsonb_set(resultado,'{itens}',jsonb_build_object('valor_composicoes_pendentes',resultado->'itens'->'valor_composicoes_pendentes'));
    ELSE resultado:=resultado-'itens'; END IF;
  END IF;
  IF NOT (c->'acoes' ? 'consultar_dashboard_composicoes') THEN
    resultado:=resultado-ARRAY['composicoes_pendentes','equivalencias'];
  END IF;
  IF NOT (c->'acoes' ? 'consultar_dashboard_entregas') THEN
    resultado:=resultado-ARRAY['rotas','entregas','cobertura_entregas','entregadores','turnos','turnos_previstos','comissoes_autorizadas'];
  END IF;
  IF NOT (c->'acoes' ? 'consultar_dashboard_conciliacao') THEN
    resultado:=resultado-ARRAY['solicitacoes','posvenda','motivos_posvenda','conciliacao','divergencias'];
  END IF;
  IF NOT (c->'acoes' ? 'consultar_dashboard_produtividade') THEN resultado:=resultado-'separadores'; END IF;
  RETURN resultado;
END;
$$;
REVOKE ALL ON FUNCTION bigmais_exp.dashboard_resumo_v1(date,date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION bigmais_exp.dashboard_resumo_v1(date,date,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.bigmais_exp_dashboard_resumo_v1(p_inicio date DEFAULT NULL,p_fim date DEFAULT NULL,p_loja text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT bigmais_exp.dashboard_resumo_v1(p_inicio,p_fim,p_loja);
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_dashboard_resumo_v1(date,date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_dashboard_resumo_v1(date,date,text) TO authenticated;
