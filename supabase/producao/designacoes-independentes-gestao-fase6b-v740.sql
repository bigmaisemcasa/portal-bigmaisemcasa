-- Fase 6B: projeção da gestão de designações a partir dos envios selados.
-- CANDIDATA; autorização e escopo já verificados no RPC de consulta.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE FUNCTION bigmais_exp.producao_gestao_envios_v740(p_lojas text[],p_resultado jsonb)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 WITH cabecalhos AS (
 SELECT d.id,jsonb_build_object('id',d.id::text,'loja_id',d.loja_id,
  'canal_inicio',d.canal_inicio,'departamento',d.departamento,'rota',d.rota_retirada,
  'modo_separacao',d.modo_separacao,'separador',min(s.origem->>'separador'),'situacao',d.situacao,
  'criado_em',d.criado_em,'motivo_encerramento_admin',d.motivo_encerramento_admin,'finalizado_em',d.finalizado_em,
  'separador_id',d.separador_auth_id::text,'loja_nome','Loja '||min(s.origem->>'loja'),
  'previsoes',jsonb_agg(DISTINCT s.origem->>'data_prevista'),'pedidos_total',count(DISTINCT s.pedido_pk),
  'itens',count(*),'retiradas',count(*) FILTER(WHERE bigmais_exp.producao_pedido_retirado_v740(d.id,s.item_id)),
  'snapshot_versao',1) linha
 FROM bigmais_exp.producao_designacoes d JOIN bigmais_exp.producao_designacao_snapshot_v1 s ON s.designacao_id=d.id
 WHERE d.loja_id=ANY(p_lojas) AND s.loja_id=d.loja_id
 AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di LEFT JOIN bigmais_exp.producao_designacao_snapshot_v1 ss USING(designacao_id,item_id)
  WHERE di.designacao_id=d.id AND (ss.item_id IS NULL OR ss.loja_id IS DISTINCT FROM d.loja_id))
 GROUP BY d.id
 ), itens AS (
 SELECT (j.estado-ARRAY['sugestoes','aguardando_cliente','bloqueio_origem'])||
 jsonb_build_object('loja','Loja '||(s.origem->>'loja'),'pedido_pk',s.pedido_pk::text,
  'modo_separacao',s.origem->>'modo_separacao','separador',s.origem->>'separador','separador_id',d.separador_auth_id::text,
  'status_origem',s.origem->>'status_origem_no_envio','unidade',s.unidade,
  'qtd_original',(s.origem->>'qtd_original_no_envio')::numeric,'item_cortado',false,
  'item_incluido',false,'item_ajustado',coalesce((s.origem->>'item_ajustado_no_envio')::boolean,false),
  'origem_superada',di.origem_superada,'complemento_de',di.complemento_de::text,'saldo_anterior',di.saldo_anterior,'alvo_origem',di.alvo_origem,
  'saldo_separado_acumulado',coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0),
  'retirado_acumulado',di.retirado_acumulado,'sugestao_sku',di.sugestao_sku,'sugestao_ean',di.sugestao_ean,'sugestao_descricao',di.sugestao_descricao,
  'concluido_pelo_separador',di.concluido_por=d.separador_auth_id,'registro_encerramento',di.registro_encerramento,
  'situacao_separacao',CASE WHEN d.situacao='CANCELADA' AND di.concluido_em IS NOT NULL THEN CASE WHEN di.quantidade_separada>=di.quantidade THEN 'SEPARADO' ELSE 'DIVERGENCIA' END ELSE j.estado->>'situacao_separacao' END,
  'pedido_cancelado',EXISTS(SELECT 1 FROM bigmais_exp.pedidos p WHERE p.id=s.pedido_pk AND p.loja_id=s.loja_id AND p.pedido_id=s.pedido_id AND p.status_origem='CANCELADO' AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL)
 ) linha
 FROM cabecalhos c JOIN bigmais_exp.producao_designacoes d ON d.id=c.id
 JOIN bigmais_exp.producao_designacao_snapshot_v1 s ON s.designacao_id=d.id
 JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=s.designacao_id AND di.item_id=s.item_id
 CROSS JOIN LATERAL (SELECT bigmais_exp.producao_acougue_estado_efetivo_v740(d.id,s.item_id) estado) j
 -- Mesma janela original de três dias; envios abertos nunca são omitidos por data.
 WHERE (s.origem->>'data_prevista')::date BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date-1 AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1
 OR (d.situacao='RASCUNHO' AND d.finalizado_em IS NULL)
 ), combinados AS (
 SELECT x linha FROM jsonb_array_elements(p_resultado->'itens') x
 WHERE NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id::text=x->>'designacao_id')
 UNION ALL SELECT linha FROM itens
 ), titulos AS (
 SELECT x linha FROM jsonb_array_elements(p_resultado->'designacoes') x
 WHERE NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id::text=x->>'id')
 UNION ALL SELECT linha FROM cabecalhos
 )
 SELECT p_resultado||jsonb_build_object('itens',(SELECT coalesce(jsonb_agg(linha ORDER BY linha->>'loja_id',linha->>'departamento',linha->>'rota',linha->>'pedido_id',linha->>'sku'),'[]') FROM combinados),
 'designacoes',(SELECT coalesce(jsonb_agg(linha ORDER BY (linha->>'id')::bigint DESC),'[]') FROM titulos));
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_gestao_envios_v740(text[],jsonb) FROM PUBLIC,anon,authenticated,service_role;
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)'::regprocedure) INTO f;
 antigo:=$a$ RETURN v_result;
END$a$;
 novo:=$b$ IF p_area='designacoes' THEN v_result:=bigmais_exp.producao_gestao_envios_v740(v_lojas,v_result);END IF;
 RETURN v_result;
END$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato da consulta divergente';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;

-- Administrador principal usa a consulta v1 integral. Somente a aba de
-- designações solicita a projeção; os demais painéis continuam comerciais.
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_producao_departamentos_v1(uuid,uuid,text,jsonb)'::regprocedure) INTO f;
 antigo:=$a$IF p_dados<>'{}'::jsonb THEN RAISE EXCEPTION 'Campos inesperados';END IF;$a$;
 novo:=$b$IF p_dados NOT IN ('{}'::jsonb,'{"gestao_independente":true}'::jsonb) THEN RAISE EXCEPTION 'Campos inesperados';END IF;$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato de consulta administrativa divergente';END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$  RETURN v_result;
 ELSIF p_operacao='designar' THEN$a$;
 novo:=$b$  IF p_dados='{"gestao_independente":true}'::jsonb THEN
   v_result:=bigmais_exp.producao_gestao_envios_v740(
    ARRAY(SELECT l.id FROM bigmais_exp.lojas l JOIN bigmais_exp.acessos_auth_exp a ON a.auth_id=p_auth_id AND a.ativo
      WHERE bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)),
    v_result);
  END IF;
  RETURN v_result;
 ELSIF p_operacao='designar' THEN$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Retorno administrativo divergente';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;
