-- 7.3.1: projeção do envio imutável sem reimportar catálogo ou refazer designações.
-- Evita 'REVISAR' só porque o CRM alterou o pedido após o envio.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE OR REPLACE FUNCTION bigmais_exp.producao_projetar_envios_v731(p_resultado jsonb,p_esconder_cancelados boolean)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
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
    OR situacao_designacao='CANCELADA' OR ativo IS FALSE))
)
SELECT jsonb_set(p_resultado,'{itens}',coalesce(jsonb_agg(j ORDER BY pos),'[]'::jsonb))
FROM efetivas;
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_projetar_envios_v731(jsonb,boolean)
 FROM PUBLIC,anon,authenticated,service_role;

-- Guardar no snapshot as informações comerciais que estavam fixadas na designação.
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('bigmais_exp.producao_capturar_snapshot_v1()'::regprocedure) INTO f;
 antigo:=$a$'item_ajustado_no_envio',to_jsonb(i)->'item_ajustado',$a$;
 novo:=$b$'item_ajustado_no_envio',to_jsonb(i)->'item_ajustado',
      'item_cortado_no_envio',i.item_cortado,'item_incluido_no_envio',i.item_incluido,$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN
  RAISE EXCEPTION 'Contrato de captura divergente';END IF;
 EXECUTE replace(f,antigo,novo);

 SELECT pg_get_functiondef('bigmais_exp.producao_itens_internos_v2(bigmais_exp.acessos_auth_exp)'::regprocedure) INTO f;
 antigo:=$a$ SELECT jsonb_build_object('itens',coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.loja_id,b.departamento,b.rota,b.pedido_id,b.sku),'[]')) FROM base b;$a$;
 novo:=$b$ SELECT bigmais_exp.producao_projetar_envios_v731(
 jsonb_build_object('itens',coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.loja_id,b.departamento,b.rota,b.pedido_id,b.sku),'[]'::jsonb)),false)
 FROM base b;$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN
  RAISE EXCEPTION 'Contrato de consulta geral divergente';END IF;
 EXECUTE replace(f,antigo,novo);

 SELECT pg_get_functiondef('public.bigmais_exp_producao_coletor_v1(uuid,uuid,text,jsonb)'::regprocedure) INTO f;
 antigo:=$a$ INTO v_result;
  RETURN v_result;
 ELSIF p_operacao='abrir' THEN$a$;
 novo:=$b$ INTO v_result;
  v_result:=bigmais_exp.producao_projetar_envios_v731(v_result,true);
  RETURN v_result;
 ELSIF p_operacao='abrir' THEN$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN
  RAISE EXCEPTION 'Contrato de listagem do coletor divergente';END IF;
 EXECUTE replace(f,antigo,novo);

 SELECT pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure) INTO f;
 antigo:=$a$CROSS JOIN LATERAL (SELECT CASE WHEN d.finalizado_em IS NOT NULL AND jsonb_typeof(di.registro_encerramento)='object' AND di.registro_encerramento->>'loja_id'=d.loja_id THEN di.registro_encerramento END j) snap$a$;
 novo:=$b$CROSS JOIN LATERAL (SELECT coalesce(
   (SELECT s.origem||jsonb_build_object('quantidade_designada',s.quantidade,
     'unidade_designada',s.unidade,'quantidade_separada',di.quantidade_separada,
     'concluido_em',di.concluido_em,'motivo_divergencia',di.motivo_divergencia)
    FROM bigmais_exp.producao_designacao_snapshot_v1 s
    WHERE s.designacao_id=d.id AND s.item_id=di.item_id),
   CASE WHEN d.finalizado_em IS NOT NULL AND jsonb_typeof(di.registro_encerramento)='object'
     AND di.registro_encerramento->>'loja_id'=d.loja_id THEN di.registro_encerramento END) j) snap$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN
  RAISE EXCEPTION 'Contrato de gestão do açougue divergente';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;