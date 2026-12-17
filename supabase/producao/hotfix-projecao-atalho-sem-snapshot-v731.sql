BEGIN;
SET LOCAL lock_timeout='3s';
CREATE OR REPLACE FUNCTION bigmais_exp.producao_projetar_envios_v731(p_resultado jsonb,p_esconder_cancelados boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO '' AS $$
DECLARE v_res jsonb;
BEGIN
 IF p_esconder_cancelados IS FALSE AND NOT EXISTS(
  SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 LIMIT 1
 ) THEN RETURN p_resultado;END IF;
WITH linhas AS (
 SELECT x.pos, x.j,
   s.item_id AS selado,s.origem AS copia,s.quantidade AS qtd,s.unidade AS un,
   di.iniciado_em,di.concluido_em,di.quantidade_separada,di.ativo,
   p.status_origem AS status_atual,d.situacao AS situacao_designacao
 FROM jsonb_array_elements(coalesce(p_resultado->'itens','[]'::jsonb))
  WITH ORDINALITY x(j,pos)
 LEFT JOIN bigmais_exp.producao_designacao_snapshot_v1 s
  ON s.designacao_id::text=x.j->>'designacao_id' AND s.item_id::text=x.j->>'item_id'
 LEFT JOIN bigmais_exp.producao_designacao_itens di
  ON di.designacao_id=s.designacao_id AND di.item_id=s.item_id
 LEFT JOIN bigmais_exp.producao_designacoes d ON d.id=s.designacao_id
 LEFT JOIN bigmais_exp.pedidos p ON p.id=s.pedido_pk
), efetivas AS (
 SELECT pos,
 CASE WHEN selado IS NULL THEN j ELSE
  j||jsonb_build_object(
   'pedido_id',copia->>'pedido_id',
   'sku',copia->>'sku','ean',copia->>'ean','descricao',copia->>'descricao',
   'observacao',copia->>'observacao','departamento',copia->>'departamento',
   'rota',copia->>'rota','modalidade',copia->>'modalidade',
   'turno',copia->>'turno','data_prevista',copia->>'data_prevista',
   'grupo_separacao',copia->'grupo_origem',
   'quantidade_designada',qtd,'unidade_designada',un,
   'qtd_origem',copia->'qtd_origem_no_envio',
   'item_cortado',copia->'item_cortado_no_envio',
   'item_incluido',copia->'item_incluido_no_envio',
   'status_origem',CASE WHEN status_atual='CANCELADO' THEN 'CANCELADO' ELSE copia->>'status_origem_no_envio' END,
   'situacao_separacao',CASE
    WHEN status_atual='CANCELADO' OR situacao_designacao='CANCELADA' OR ativo IS NOT TRUE THEN 'CANCELADA'
    WHEN concluido_em IS NOT NULL THEN CASE WHEN quantidade_separada>=qtd THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
    WHEN iniciado_em IS NOT NULL THEN 'EM_SEPARACAO' ELSE 'DESIGNADO' END,
   'snapshot_versao',1)
 END AS j
 FROM linhas WHERE NOT (p_esconder_cancelados AND
   (coalesce(status_atual,j->>'status_origem')='CANCELADO'
    OR coalesce(situacao_designacao='CANCELADA',false) OR ativo IS FALSE))
)
SELECT jsonb_set(p_resultado,'{itens}',coalesce(jsonb_agg(j ORDER BY pos),'[]'::jsonb)) INTO v_res
FROM efetivas;
 RETURN v_res;
END $$;
COMMIT;