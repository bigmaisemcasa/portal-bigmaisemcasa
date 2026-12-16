-- Fase 3A: núcleo privado de instruções e conferência comercial para o tablet.
-- CANDIDATA: não altera RPCs existentes, nem habilita execução em produção.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE FUNCTION bigmais_exp.producao_acougue_instrucao_v740(p_designacao bigint,p_item bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 SELECT jsonb_build_object(
  'designacao_id',s.designacao_id::text,'item_id',s.item_id::text,'loja_id',s.loja_id,
  'pedido_id',s.pedido_id,'loja',s.origem->>'loja','data_prevista',s.origem->>'data_prevista',
  'rota',s.origem->>'rota','modalidade',s.origem->>'modalidade','turno',s.origem->>'turno',
  'sku',s.origem->>'sku','ean',s.origem->>'ean','descricao',s.origem->>'descricao',
  'departamento',s.origem->>'departamento','observacao',s.origem->>'observacao',
  'grupo_separacao',s.origem->'grupo_origem','quantidade_designada',s.quantidade,
  'unidade_designada',s.unidade,'qtd_origem',(s.origem->>'qtd_origem_no_envio')::numeric,
  'preco_venda',(s.origem->>'preco_venda_no_envio')::numeric,
  'designacao_enviada_em',s.origem->>'enviado_em',
  'snapshot_versao',s.versao,'snapshot_capturado_em',s.capturado_em,
  'alertas_origem',to_jsonb(array_remove(ARRAY[
   CASE WHEN p.id IS NULL OR p.arquivo_id IS NOT NULL OR p.arquivado_em IS NOT NULL THEN 'PEDIDO_INDISPONIVEL' END,
   CASE WHEN p.loja_id IS DISTINCT FROM s.loja_id OR p.pedido_id IS DISTINCT FROM s.pedido_id THEN 'IDENTIDADE_PEDIDO' END,
   CASE WHEN p.status_origem='CANCELADO' THEN 'PEDIDO_CANCELADO' END,
   CASE WHEN p.status_origem IS NULL OR p.status_origem NOT IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE','CANCELADO') THEN 'STATUS_DESCONHECIDO' END,
   CASE WHEN i.id IS NULL OR i.pedido_pk IS DISTINCT FROM s.pedido_pk OR i.sku IS DISTINCT FROM s.origem->>'sku' OR i.unidade IS DISTINCT FROM s.unidade THEN 'IDENTIDADE_PRODUTO' END,
   CASE WHEN i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 'PRODUTO_CORTADO' END,
   CASE WHEN i.qtd_origem IS DISTINCT FROM (s.origem->>'qtd_origem_no_envio')::numeric THEN 'QUANTIDADE_ALTERADA' END,
   CASE WHEN (CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END) IS DISTINCT FROM s.origem->>'rota' OR p.modalidade IS DISTINCT FROM s.origem->>'modalidade' THEN 'ROTA_ALTERADA' END,
   CASE WHEN p.data_prevista::text IS DISTINCT FROM s.origem->>'data_prevista' THEN 'PREVISAO_ALTERADA' END,
   CASE WHEN i.observacao IS DISTINCT FROM s.origem->>'observacao' THEN 'OBSERVACAO_ALTERADA' END,
   CASE WHEN i.departamento IS DISTINCT FROM s.origem->>'departamento' THEN 'DEPARTAMENTO_ALTERADO' END
  ]::text[],NULL)),
  -- O bloqueio de segurança é explícito, separado dos avisos comerciais.
  'bloqueio_origem',CASE
   WHEN p.id IS NULL OR p.arquivo_id IS NOT NULL OR p.arquivado_em IS NOT NULL OR p.loja_id IS DISTINCT FROM s.loja_id OR p.pedido_id IS DISTINCT FROM s.pedido_id THEN 'PEDIDO_INDISPONIVEL'
   WHEN p.status_origem='CANCELADO' THEN 'PEDIDO_CANCELADO'
   WHEN p.status_origem IS NULL OR p.status_origem NOT IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') THEN 'STATUS_DESCONHECIDO'
   WHEN i.id IS NULL OR i.pedido_pk IS DISTINCT FROM s.pedido_pk OR i.sku IS DISTINCT FROM s.origem->>'sku' OR i.unidade IS DISTINCT FROM s.unidade THEN 'IDENTIDADE_PRODUTO'
   ELSE NULL END
 )
 FROM bigmais_exp.producao_designacao_snapshot_v1 s
 LEFT JOIN bigmais_exp.pedidos p ON p.id=s.pedido_pk
 LEFT JOIN bigmais_exp.pedidos_itens i ON i.id=s.item_id
 WHERE s.designacao_id=p_designacao AND s.item_id=p_item;
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_acougue_instrucao_v740(bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;

-- Núcleo de leitura por item: não expõe endpoint e não altera a fila 7.3.0.
-- Chamador futuro deve validar sessão, loja, canal, separador e grupo ANTES de usar.
CREATE FUNCTION bigmais_exp.producao_acougue_estado_v740(p_designacao bigint,p_item bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 SELECT j.instrucao || jsonb_build_object(
  'canal_inicio',d.canal_inicio,'iniciado_coletor_em',d.iniciado_coletor_em,
  'finalizado_em',d.finalizado_em,'iniciado_em',di.iniciado_em,'concluido_em',di.concluido_em,
  'quantidade_separada',di.quantidade_separada,'motivo_divergencia',di.motivo_divergencia,
  'revisao_execucao',di.revisao_execucao,
  'situacao_separacao',CASE
   WHEN d.situacao='CANCELADA' THEN 'CANCELADA'
   WHEN NOT di.ativo OR di.origem_superada THEN 'NAO_ELEGIVEL'
   WHEN di.concluido_em IS NOT NULL THEN CASE WHEN di.quantidade_separada>=di.quantidade THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
   WHEN d.finalizado_em IS NOT NULL THEN 'NAO_ELEGIVEL'
   WHEN j.instrucao->>'bloqueio_origem' IS NOT NULL THEN 'REVISAR'
   WHEN di.iniciado_em IS NOT NULL THEN 'EM_SEPARACAO'
   ELSE 'DESIGNADO' END,
  'aguardando_cliente',EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes a WHERE a.designacao_id=di.designacao_id AND a.item_id=di.item_id AND a.situacao='PENDENTE' AND (a.decisao_cliente='AGUARDANDO' OR (a.decisao_cliente='APROVADA' AND a.quantidade_autorizada IS NULL))),
  'sugestoes',coalesce((SELECT jsonb_agg(to_jsonb(a)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY a.id) FROM bigmais_exp.producao_acougue_sugestoes a WHERE a.designacao_id=di.designacao_id AND a.item_id=di.item_id AND a.decisao_cliente='APROVADA' AND a.quantidade_autorizada IS NOT NULL),'[]'::jsonb)
 )
 FROM bigmais_exp.producao_designacao_itens di
 JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id
 CROSS JOIN LATERAL (SELECT bigmais_exp.producao_acougue_instrucao_v740(di.designacao_id,di.item_id) instrucao) j
 WHERE di.designacao_id=p_designacao AND di.item_id=p_item AND j.instrucao IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_acougue_estado_v740(bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
