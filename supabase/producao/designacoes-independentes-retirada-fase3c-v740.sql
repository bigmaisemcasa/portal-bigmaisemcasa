-- Fase 3C: única exceção de composição efetiva: retirada explícita de pedido cancelado.
-- Não altera a cópia original ou as baixas. Não conectar aos RPCs antigos isoladamente.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE bigmais_exp.producao_designacao_pedidos_retirados_v740 (
 designacao_id bigint NOT NULL REFERENCES bigmais_exp.producao_designacoes(id) ON DELETE RESTRICT,
 pedido_pk bigint NOT NULL,
 pedido_id text NOT NULL,
 loja_id text NOT NULL,
 retirado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 retirado_por uuid NOT NULL,
 motivo text NOT NULL CHECK (length(btrim(motivo)) BETWEEN 1 AND 300),
 PRIMARY KEY(designacao_id,pedido_pk)
);
ALTER TABLE bigmais_exp.producao_designacao_pedidos_retirados_v740 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bigmais_exp.producao_designacao_pedidos_retirados_v740 FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER producao_proteger_pedido_retirado_v740 BEFORE UPDATE OR DELETE
 ON bigmais_exp.producao_designacao_pedidos_retirados_v740 FOR EACH ROW
 EXECUTE FUNCTION bigmais_exp.producao_proteger_snapshot_v1();

-- Operação privada: autorização de cancelamento existente, escopo da loja do envio,
-- conferência explícita da execução física e sincronização. Nunca executada pela importação.
CREATE FUNCTION bigmais_exp.producao_retirar_pedido_cancelado_v740(
 p_ator uuid,p_sessao uuid,p_designacao bigint,p_pedido bigint,p_motivo text,p_confirmado boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE a bigmais_exp.acessos_auth_exp%ROWTYPE; d bigmais_exp.producao_designacoes%ROWTYPE;
 s bigmais_exp.producao_designacao_snapshot_v1%ROWTYPE; n int; feitas int; r timestamptz;
BEGIN
 IF p_confirmado IS DISTINCT FROM true OR p_motivo IS NULL OR length(btrim(p_motivo)) NOT BETWEEN 1 AND 300 THEN
  RAISE EXCEPTION 'Confirme a conferência física e a sincronização e informe a justificativa';
 END IF;
 a:=bigmais_exp.producao_autorizar_escrita_v2(p_ator,p_sessao,'cancelar');
 IF a.auth_id IS DISTINCT FROM p_ator OR p_ator IS NULL OR NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação não autorizada';END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT * INTO d FROM bigmais_exp.producao_designacoes WHERE id=p_designacao FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível'; END IF;
 PERFORM bigmais_exp.producao_exigir_lojas_v2(a,ARRAY[d.loja_id]);
 SELECT * INTO s FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=p_designacao AND pedido_pk=p_pedido ORDER BY item_id LIMIT 1;
 IF NOT FOUND OR s.loja_id IS DISTINCT FROM d.loja_id THEN RAISE EXCEPTION 'Pedido não pertence à designação enviada'; END IF;
 SELECT retirado_em INTO r FROM bigmais_exp.producao_designacao_pedidos_retirados_v740 WHERE designacao_id=p_designacao AND pedido_pk=p_pedido;
 IF FOUND THEN RETURN jsonb_build_object('modo','PEDIDO_RETIRADO','designacao_id',p_designacao::text,'pedido_id',s.pedido_id,'retirado_em',r,'reenvio',true); END IF;
 IF d.situacao<>'RASCUNHO' OR d.finalizado_em IS NOT NULL THEN RAISE EXCEPTION 'Designação encerrada';END IF;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=p_designacao AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 ss WHERE ss.designacao_id=di.designacao_id AND ss.item_id=di.item_id)) THEN RAISE EXCEPTION 'Designação legada ou incompleta';END IF;
 -- Trava a identidade comercial correspondente; status de outro pedido ou loja não autoriza retirada.
 PERFORM 1 FROM bigmais_exp.pedidos p WHERE p.id=p_pedido AND p.pedido_id=s.pedido_id AND p.loja_id=s.loja_id AND p.status_origem='CANCELADO' AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Somente pedido comprovadamente cancelado pode ser retirado';END IF;
 -- Não interromper trabalho físico iniciado sem baixa, nem descartar registros offline.
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 ss JOIN bigmais_exp.producao_designacao_itens di USING(designacao_id,item_id) WHERE ss.designacao_id=p_designacao AND ss.pedido_pk=p_pedido AND di.ativo AND di.concluido_em IS NULL AND (di.iniciado_em IS NOT NULL OR di.quantidade_separada IS NOT NULL)) THEN RAISE EXCEPTION 'Concilie os itens iniciados antes da retirada';END IF;
 IF d.canal_inicio='COLETOR' OR (d.canal_inicio IS NULL AND d.iniciado_coletor_em IS NOT NULL) THEN
  IF EXISTS(SELECT 1 FROM (SELECT DISTINCT ON (m.equipamento) m.pendentes FROM bigmais_exp.producao_coletores_monitor_v1 m JOIN auth.sessions se ON se.id=m.sessao_id WHERE se.user_id=d.separador_auth_id ORDER BY m.equipamento,m.ultima_comunicacao DESC NULLS FIRST) q WHERE q.pendentes IS DISTINCT FROM 0) THEN RAISE EXCEPTION 'Concilie a sincronização do coletor antes da retirada';END IF;
 END IF;
 SELECT count(*),count(*) FILTER(WHERE di.concluido_em IS NOT NULL) INTO n,feitas
 FROM bigmais_exp.producao_designacao_snapshot_v1 ss JOIN bigmais_exp.producao_designacao_itens di USING(designacao_id,item_id)
 WHERE ss.designacao_id=p_designacao AND ss.pedido_pk=p_pedido;
 INSERT INTO bigmais_exp.producao_designacao_pedidos_retirados_v740(designacao_id,pedido_pk,pedido_id,loja_id,retirado_por,motivo)
 VALUES(p_designacao,p_pedido,s.pedido_id,s.loja_id,p_ator,btrim(p_motivo)) RETURNING retirado_em INTO r;
 RETURN jsonb_build_object('modo','PEDIDO_RETIRADO','designacao_id',p_designacao::text,'pedido_id',s.pedido_id,'retirado_em',r,'itens',n,'baixas_preservadas',feitas,'reenvio',false);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_retirar_pedido_cancelado_v740(uuid,uuid,bigint,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;

-- Projeção operacional separada: não modificar estado original/baixado nem autorização.
-- O futuro listar, baixar, resolver e finalizar devem consultar a mesma marca de retirada.
CREATE FUNCTION bigmais_exp.producao_pedido_retirado_v740(p_designacao bigint,p_item bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 SELECT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s JOIN bigmais_exp.producao_designacao_pedidos_retirados_v740 r USING(designacao_id,pedido_pk)
 WHERE s.designacao_id=p_designacao AND s.item_id=p_item)
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_pedido_retirado_v740(bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION bigmais_exp.producao_acougue_estado_efetivo_v740(p_designacao bigint,p_item bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 SELECT j.estado || jsonb_build_object('pedido_retirado',r.retirado,
 'situacao_separacao',CASE WHEN r.retirado AND j.estado->>'concluido_em' IS NULL THEN 'CANCELADA' ELSE j.estado->>'situacao_separacao' END,
 'aguardando_cliente',CASE WHEN r.retirado THEN false ELSE (j.estado->>'aguardando_cliente')::boolean END)
 FROM (SELECT bigmais_exp.producao_acougue_estado_v740(p_designacao,p_item) estado) j
 CROSS JOIN LATERAL (SELECT bigmais_exp.producao_pedido_retirado_v740(p_designacao,p_item) retirado) r
 WHERE j.estado IS NOT NULL
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_acougue_estado_efetivo_v740(bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
