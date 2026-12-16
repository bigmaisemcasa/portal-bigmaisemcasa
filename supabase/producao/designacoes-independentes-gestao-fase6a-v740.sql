-- Fase 6A: cancelamento e retirada na gestão geral, sem alterar o envio selado.
-- CANDIDATA: não aplicar isoladamente em produção.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE FUNCTION bigmais_exp.producao_gestao_cancelar_v740(p_ator uuid,p_sessao uuid,p_dados jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE a bigmais_exp.acessos_auth_exp%ROWTYPE; d bigmais_exp.producao_designacoes%ROWTYPE;
 did bigint; operacao text; motivo text; instante timestamptz; concluidos boolean;
BEGIN
 IF jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR coalesce(p_dados->>'id','') !~ '^[1-9][0-9]{0,17}$'
  OR (p_dados-ARRAY['id','motivo','confirmacao','interrupcao','pedido_pk'])<>'{}' THEN RAISE EXCEPTION 'Designação inválida';END IF;
 a:=bigmais_exp.producao_autorizar_escrita_v2(p_ator,p_sessao,'cancelar');
 IF p_ator IS NULL OR a.auth_id IS DISTINCT FROM p_ator OR NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação não autorizada';END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 did:=(p_dados->>'id')::bigint;
 SELECT * INTO d FROM bigmais_exp.producao_designacoes WHERE id=did FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
 PERFORM bigmais_exp.producao_exigir_lojas_v2(a,ARRAY[d.loja_id]);
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=did)
  OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di LEFT JOIN bigmais_exp.producao_designacao_snapshot_v1 s USING(designacao_id,item_id) WHERE di.designacao_id=did AND (s.item_id IS NULL OR s.loja_id IS DISTINCT FROM d.loja_id))
 THEN RAISE EXCEPTION 'Designação legada ou incompleta';END IF;
 operacao:=p_dados->>'interrupcao';
 IF operacao='retirar_pedido' THEN
  IF coalesce(p_dados->>'pedido_pk','') !~ '^[1-9][0-9]{0,17}$' OR p_dados->'confirmacao' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Retirada inválida';END IF;
  -- Mantém o contrato do handler da gestão geral; identifica a retirada no retorno.
  RETURN bigmais_exp.producao_retirar_pedido_cancelado_v740(p_ator,p_sessao,did,(p_dados->>'pedido_pk')::bigint,p_dados->>'motivo',true)
   ||jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',did::text,'situacao','PEDIDO_RETIRADO');
 END IF;
 IF p_dados ? 'pedido_pk' THEN RAISE EXCEPTION 'Campos inesperados';END IF;
 -- Status comercial não autoriza encerramento excepcional de um envio selado.
 IF operacao='encerrar_fora_separacao' OR (operacao IS NULL AND p_dados ? 'motivo') THEN
  RAISE EXCEPTION 'Designação independente: utilize cancelamento explícito com conferência física';
 END IF;
 IF operacao IS NOT NULL AND (operacao NOT IN ('cancelar_aberta','encerrar_parcial','encerrar_retirados') OR p_dados->'confirmacao' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' OR length(btrim(p_dados->>'motivo')) NOT BETWEEN 1 AND 300) THEN RAISE EXCEPTION 'Confirme a sincronização, a conferência física e informe a justificativa';END IF;
 IF operacao IS NULL AND (p_dados-ARRAY['id'])<>'{}' THEN RAISE EXCEPTION 'Campos inesperados';END IF;
 IF d.situacao='CANCELADA' THEN RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',did::text,'situacao','CANCELADA');END IF;
 IF d.situacao<>'RASCUNHO' OR d.finalizado_em IS NOT NULL THEN RAISE EXCEPTION 'Designação já encerrada';END IF;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=did AND di.ativo AND di.concluido_em IS NULL AND (di.iniciado_em IS NOT NULL OR di.quantidade_separada IS NOT NULL)) THEN RAISE EXCEPTION 'Concilie os itens iniciados antes de interromper';END IF;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=did AND s.situacao='PENDENTE' AND NOT bigmais_exp.producao_pedido_retirado_v740(did,s.item_id)) THEN RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',did::text,'situacao','BLOQUEADA','motivo_bloqueio','SUGESTOES');END IF;
 IF d.canal_inicio='COLETOR' OR (d.canal_inicio IS NULL AND d.iniciado_coletor_em IS NOT NULL) THEN
  IF EXISTS(SELECT 1 FROM (SELECT DISTINCT ON (m.equipamento) m.pendentes FROM bigmais_exp.producao_coletores_monitor_v1 m JOIN auth.sessions se ON se.id=m.sessao_id WHERE se.user_id=d.separador_auth_id ORDER BY m.equipamento,m.ultima_comunicacao DESC NULLS FIRST) q WHERE q.pendentes IS DISTINCT FROM 0) THEN RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',did::text,'situacao','BLOQUEADA','motivo_bloqueio','SINCRONIZACAO');END IF;
 END IF;
 SELECT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=did AND di.concluido_em IS NOT NULL) INTO concluidos;
 IF operacao IS NULL AND (d.iniciado_coletor_em IS NOT NULL OR concluidos) THEN RAISE EXCEPTION 'Designação com execução iniciada: confirme o encerramento';END IF;
 IF operacao='cancelar_aberta' AND concluidos THEN RAISE EXCEPTION 'Existem registros concluídos; utilize o encerramento parcial';END IF;
 IF operacao='encerrar_parcial' AND NOT concluidos THEN RAISE EXCEPTION 'Nenhum item concluído; utilize o cancelamento';END IF;
 IF operacao='encerrar_retirados' AND EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=did AND NOT bigmais_exp.producao_pedido_retirado_v740(did,s.item_id)) THEN RAISE EXCEPTION 'Ainda existem pedidos não retirados';END IF;
 -- Complementos existentes podem ser cancelados apenas após futura homologação da liberação de saldo.
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=did AND di.complemento_de IS NOT NULL) THEN RAISE EXCEPTION 'Complemento exige revisão específica';END IF;
 instante:=clock_timestamp();motivo:=coalesce(nullif(btrim(p_dados->>'motivo'),''),'Cancelamento antes da execução');
 -- Preserva o registro concluído e marca pendentes como cancelados no histórico,
 -- sem depender dos dados atuais de pedidos nem editar baixas/sugestões.
 UPDATE bigmais_exp.producao_designacao_itens di SET registro_encerramento=
  (bigmais_exp.producao_acougue_estado_efetivo_v740(did,di.item_id)-ARRAY['alertas_origem','bloqueio_origem','sugestoes'])||
  jsonb_build_object('reconstituido',false,'capturado_em',instante,'finalizado_em',instante,
   'situacao_separacao',CASE WHEN di.concluido_em IS NULL THEN 'CANCELADA' WHEN di.quantidade_separada>=di.quantidade THEN 'SEPARADO' ELSE 'DIVERGENCIA' END,
   'motivo_encerramento_admin',motivo,'separador',s.origem->>'separador','separador_id',d.separador_auth_id::text,
   'status_origem',s.origem->>'status_origem_no_envio','historico_retiradas',di.historico_retiradas,'conciliacoes_fisicas',jsonb_array_length(di.historico_conciliacoes))
 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE di.designacao_id=did AND s.designacao_id=did AND s.item_id=di.item_id AND di.registro_encerramento IS NULL;
 -- O histórico já foi fixado; marcar o cabeçalho primeiro também suporta constraints imediatas.
 UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA',finalizado_em=instante,finalizado_por=p_ator,motivo_encerramento_admin=motivo WHERE id=did;
 UPDATE bigmais_exp.producao_designacao_itens di SET ativo=false WHERE di.designacao_id=did AND di.ativo AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.quantidade_separada IS NULL;
 RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',did::text,'situacao','CANCELADA');
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_gestao_cancelar_v740(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;

-- Despacho após a autorização existente, antes de consultar o pedido comercial.
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_producao_mutacao_v2(uuid,uuid,text,jsonb)'::regprocedure) INTO f;
 antigo:=$a$ IF p_operacao='designar' THEN$a$;
 novo:=$b$ IF p_operacao='cancelar' AND coalesce(p_dados->>'id','') ~ '^[1-9][0-9]{0,17}$' THEN
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=(p_dados->>'id')::bigint) THEN
   RETURN bigmais_exp.producao_gestao_cancelar_v740(p_auth_id,p_session_id,p_dados);
  END IF;
 END IF;
 IF p_operacao IN ('complementar','conferir_retirada') AND coalesce(p_dados->>'designacao_id','') ~ '^[1-9][0-9]{0,17}$' THEN
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=(p_dados->>'designacao_id')::bigint) THEN
   RAISE EXCEPTION 'Designação independente: esta revisão comercial não pode alterar o envio; utilize a gestão de cancelamento ou novo envio autorizado';
  END IF;
 END IF;
 IF p_operacao='designar' THEN$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato de mutação divergente';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;
