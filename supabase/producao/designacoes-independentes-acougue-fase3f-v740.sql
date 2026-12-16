-- Fase 3F: integração controlada com o RPC existente do açougue.
-- CANDIDATA APENAS: não publicar até adaptar coletor, gestão, importação e histórico.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION bigmais_exp.producao_acougue_tipo_envio_v740(p_designacao bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 SELECT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=p_designacao)
 AND NOT EXISTS(
 SELECT 1 FROM bigmais_exp.producao_designacao_itens di LEFT JOIN bigmais_exp.producao_designacao_snapshot_v1 s USING(designacao_id,item_id)
 JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id
 WHERE di.designacao_id=p_designacao AND (s.item_id IS NULL OR s.loja_id IS DISTINCT FROM d.loja_id OR NOT coalesce(
 translate(upper(s.origem->>'departamento'),'Ç','C')='ACOUGUE' OR
 (translate(upper(s.origem->>'departamento'),'Í','I')='PERECIVEIS' AND translate(upper(btrim(s.origem->'grupo_origem'->>'nome')),'ÍÃ','IA')='PERECIVEIS DE BALCAO'),false)))
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_acougue_tipo_envio_v740(bigint) FROM PUBLIC,anon,authenticated,service_role;

-- Contexto recebido exclusivamente do RPC existente, depois da autorização de consulta.
CREATE FUNCTION bigmais_exp.producao_acougue_gestao_envios_v740(p_lojas jsonb,p_dados jsonb)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 SELECT coalesce(jsonb_agg(j.estado||jsonb_build_object(
  'separador',s.origem->>'separador','pedido_pk',s.pedido_pk::text,
  'pedido_cancelado',EXISTS(SELECT 1 FROM bigmais_exp.pedidos p WHERE p.id=s.pedido_pk AND p.loja_id=s.loja_id AND p.pedido_id=s.pedido_id AND p.status_origem='CANCELADO' AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL),
  'sugestoes',coalesce((SELECT jsonb_agg(to_jsonb(a)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY a.id) FROM bigmais_exp.producao_acougue_sugestoes a WHERE a.designacao_id=s.designacao_id AND a.item_id=s.item_id),'[]'::jsonb)
 ) ORDER BY s.pedido_id,s.origem->>'descricao',s.item_id),'[]'::jsonb)
 FROM bigmais_exp.producao_designacao_snapshot_v1 s
 JOIN bigmais_exp.producao_designacoes d ON d.id=s.designacao_id
 CROSS JOIN LATERAL (SELECT bigmais_exp.producao_acougue_estado_efetivo_v740(d.id,s.item_id) estado) j
 WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(p_lojas) x WHERE x->>'id'=d.loja_id)
 AND bigmais_exp.producao_acougue_tipo_envio_v740(d.id)
 AND (d.canal_inicio='ACOUGUE' OR (d.canal_inicio IS NULL AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND d.situacao='RASCUNHO'))
 AND (CASE WHEN p_dados ? 'data' THEN (s.origem->>'data_prevista')::date=(p_dados->>'data')::date
 ELSE (coalesce(p_dados->>'pedido','')='' AND (d.finalizado_em IS NULL OR d.finalizado_em >= date_trunc('day',now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo') OR s.pedido_id=p_dados->>'pedido') END)
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_acougue_gestao_envios_v740(jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure) INTO f;
 -- Mantém o contrato de retorno e a autorização anterior. Só substitui as linhas com cópia de envio.
 antigo:=$a$  RETURN jsonb_build_object('modo','GESTAO_ACOUGUE','homologacao',true,'itens',r,'data_relatorio',p_dados->>'data','pode_enviar',ctx->>'administrador'='true' OR (ctx->'acoes') ?& ARRAY['consultar_separacao_producao','consultar_designacoes_producao','gerenciar_designacoes_producao']);$a$;
 novo:=$b$  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO r FROM jsonb_array_elements(r) x WHERE NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=(x->>'designacao_id')::bigint);
  r:=r||bigmais_exp.producao_acougue_gestao_envios_v740(ctx->'lojas',p_dados);
  RETURN jsonb_build_object('modo','GESTAO_ACOUGUE','homologacao',true,'itens',r,'data_relatorio',p_dados->>'data','pode_enviar',ctx->>'administrador'='true' OR (ctx->'acoes') ?& ARRAY['consultar_separacao_producao','consultar_designacoes_producao','gerenciar_designacoes_producao']);$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato de gestão divergente';END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$  RETURN jsonb_set(r,'{itens}',produtos);$a$;
 novo:=$b$  -- Nenhuma linha independente deve receber estado comercial legado.
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO produtos FROM jsonb_array_elements(produtos) x WHERE NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=(x->>'designacao_id')::bigint);
  IF p_canal='ACOUGUE' THEN
   item:=bigmais_exp.producao_acougue_operar_v740(p_auth_id,p_session_id,'listar','{}'::jsonb);
   IF jsonb_typeof(item->'itens') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Lista independente inválida';END IF;
   produtos:=produtos||(item->'itens');
  END IF;
  RETURN jsonb_set(r,'{itens}',produtos);$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato de listagem divergente';END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$ IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
 IF gestor THEN
  a:=bigmais_exp.producao_autorizar_escrita_v2(p_auth_id,p_session_id,'designar');$a$;
 novo:=$b$ IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=did) THEN
  -- Nunca cair em mutação antiga para um envio selado. Coletor será integrado na fase seguinte.
  IF p_canal='COLETOR' THEN RAISE EXCEPTION 'Execução independente do coletor ainda não habilitada';END IF;
  IF NOT bigmais_exp.producao_acougue_tipo_envio_v740(did) THEN RAISE EXCEPTION 'Designação não elegível ao açougue';END IF;
  IF p_canal='ACOUGUE' AND p_operacao IN ('abrir','resolver','finalizar') THEN
   RETURN bigmais_exp.producao_acougue_operar_v740(p_auth_id,p_session_id,p_operacao,p_dados);
  ELSIF p_canal='ACOUGUE' AND p_operacao IN ('baixar','buscar') OR gestor AND p_operacao IN ('buscar','enviar','decidir_sugestao') THEN
   RETURN bigmais_exp.producao_acougue_sugestoes_operar_v740(p_auth_id,p_session_id,p_operacao,p_dados,p_canal);
  ELSIF gestor AND p_operacao='retirar_pedido' THEN
   IF (p_dados-ARRAY['designacao_id','pedido_pk','motivo','confirmacao'])<>'{}' OR coalesce(p_dados->>'pedido_pk','') !~ '^[1-9][0-9]{0,17}$' OR p_dados->'confirmacao' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Retirada inválida';END IF;
   RETURN bigmais_exp.producao_retirar_pedido_cancelado_v740(p_auth_id,p_session_id,did,(p_dados->>'pedido_pk')::bigint,p_dados->>'motivo',true)||jsonb_build_object('homologacao',true);
  END IF;
  RAISE EXCEPTION 'Operação independente não autorizada';
 END IF;
 IF gestor THEN
  a:=bigmais_exp.producao_autorizar_escrita_v2(p_auth_id,p_session_id,'designar');$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Ponto de despacho divergente';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;

-- Proteção adicional de criação: só linhas incluídas no pedido podem representar
-- a alternativa autorizada. Correspondências ambíguas ou divergentes exigem conferência;
-- nunca alterar uma designação já existente para resolver duplicidade.
CREATE FUNCTION bigmais_exp.producao_bloquear_alternativa_duplicada_v740()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
 IF EXISTS(
  SELECT 1 FROM bigmais_exp.pedidos_itens sub
  JOIN bigmais_exp.pedidos p ON p.id=sub.pedido_pk
  JOIN bigmais_exp.producao_designacao_snapshot_v1 s ON s.pedido_pk=p.id AND s.pedido_id=p.pedido_id AND s.loja_id=p.loja_id
  JOIN bigmais_exp.producao_acougue_sugestoes a ON a.designacao_id=s.designacao_id AND a.item_id=s.item_id AND a.sku=sub.sku
  JOIN bigmais_exp.producao_designacoes d ON d.id=s.designacao_id AND d.situacao<>'CANCELADA'
  JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=s.designacao_id AND di.item_id=s.item_id AND di.ativo
  WHERE sub.id=NEW.item_id AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0
   AND a.decisao_cliente='APROVADA' AND a.quantidade_autorizada>0 AND a.situacao IN ('PENDENTE','PREPARADO')
   AND NOT bigmais_exp.producao_pedido_retirado_v740(s.designacao_id,s.item_id)
 ) THEN RAISE EXCEPTION 'Produto incluído corresponde a alternativa autorizada; confira a designação original antes de enviar novamente';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_bloquear_alternativa_duplicada_v740() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER producao_bloquear_alternativa_duplicada_v740 BEFORE INSERT ON bigmais_exp.producao_designacao_itens
 FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_bloquear_alternativa_duplicada_v740();
COMMIT;
