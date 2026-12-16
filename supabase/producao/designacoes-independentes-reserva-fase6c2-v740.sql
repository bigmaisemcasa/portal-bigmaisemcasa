-- Fase 6C.2: reserva exclusiva e auditada de saldo. CANDIDATA.
-- Ainda não cria designações; manter os índices de exclusividade anteriores.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE TABLE bigmais_exp.producao_reservas_complemento_v740 (
 chave uuid PRIMARY KEY,
 designacao_origem bigint NOT NULL,
 item_id bigint NOT NULL,
 loja_id text NOT NULL,
 pedido_pk bigint NOT NULL,
 conferencia text NOT NULL CHECK(conferencia ~ '^[a-f0-9]{32}$'),
 quantidade numeric NOT NULL CHECK(quantidade>0),
 quantidade_atual numeric NOT NULL CHECK(quantidade_atual>0),
 quantidade_registrada numeric NOT NULL CHECK(quantidade_registrada>=0),
 unidade text NOT NULL CHECK(unidade IN ('KG','UN')),
 reservado_por uuid NOT NULL,
 reservado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 liberado_por uuid,
 liberado_em timestamptz,
 motivo_liberacao text,
 FOREIGN KEY(designacao_origem,item_id) REFERENCES bigmais_exp.producao_designacao_snapshot_v1(designacao_id,item_id) ON DELETE RESTRICT,
 CHECK(quantidade=quantidade_atual-quantidade_registrada),
 CHECK(unidade<>'UN' OR (quantidade=trunc(quantidade) AND quantidade_atual=trunc(quantidade_atual) AND quantidade_registrada=trunc(quantidade_registrada))),
 CHECK((liberado_em IS NULL AND liberado_por IS NULL AND motivo_liberacao IS NULL) OR
       (liberado_em IS NOT NULL AND liberado_por IS NOT NULL AND motivo_liberacao IS NOT NULL AND length(btrim(motivo_liberacao)) BETWEEN 1 AND 300))
);
CREATE UNIQUE INDEX producao_reserva_complemento_ativa_v740 ON bigmais_exp.producao_reservas_complemento_v740(item_id) WHERE liberado_em IS NULL;
ALTER TABLE bigmais_exp.producao_reservas_complemento_v740 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bigmais_exp.producao_reservas_complemento_v740 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION bigmais_exp.producao_proteger_reserva_v740()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Preserve o histórico da reserva';END IF;
 IF OLD.liberado_em IS NOT NULL OR NEW.liberado_em IS NULL OR
  (to_jsonb(NEW)-ARRAY['liberado_em','liberado_por','motivo_liberacao']) IS DISTINCT FROM
  (to_jsonb(OLD)-ARRAY['liberado_em','liberado_por','motivo_liberacao'])
 THEN RAISE EXCEPTION 'Reserva imutável; somente liberação auditada permitida';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_proteger_reserva_v740() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER producao_proteger_reserva_v740 BEFORE UPDATE OR DELETE ON bigmais_exp.producao_reservas_complemento_v740
 FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_proteger_reserva_v740();

CREATE FUNCTION bigmais_exp.producao_reservar_complemento_v740(
 p_ator uuid,p_sessao uuid,p_designacao bigint,p_item bigint,p_conferencia text,p_chave uuid,p_confirmado boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE a bigmais_exp.acessos_auth_exp%ROWTYPE;
 s bigmais_exp.producao_designacao_snapshot_v1%ROWTYPE;
 r bigmais_exp.producao_reservas_complemento_v740%ROWTYPE; previa jsonb;
BEGIN
 IF p_ator IS NULL OR p_chave IS NULL OR p_confirmado IS DISTINCT FROM true OR coalesce(p_conferencia,'') !~ '^[a-f0-9]{32}$' THEN RAISE EXCEPTION 'Confirme a conferência física e o saldo';END IF;
 a:=bigmais_exp.producao_autorizar_escrita_v2(p_ator,p_sessao,'complementar');
 IF a.auth_id IS DISTINCT FROM p_ator OR NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação não autorizada';END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT * INTO s FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=p_designacao AND item_id=p_item;
 IF NOT FOUND THEN RAISE EXCEPTION 'Envio independente indisponível';END IF;
 PERFORM bigmais_exp.producao_exigir_lojas_v2(a,ARRAY[s.loja_id]);
 SELECT * INTO r FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=p_chave FOR UPDATE;
 IF FOUND THEN
  IF r.reservado_por IS DISTINCT FROM p_ator OR r.designacao_origem IS DISTINCT FROM p_designacao OR r.item_id IS DISTINCT FROM p_item OR r.conferencia IS DISTINCT FROM p_conferencia THEN RAISE EXCEPTION 'Chave de reserva em conflito';END IF;
  RETURN jsonb_build_object('modo','RESERVA_COMPLEMENTO','chave',r.chave,'quantidade',r.quantidade,'unidade',r.unidade,'situacao',CASE WHEN r.liberado_em IS NULL THEN 'RESERVADA' ELSE 'LIBERADA' END,'reenvio',true,'cria_designacao',false);
 END IF;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_reservas_complemento_v740 z WHERE z.item_id=p_item AND z.liberado_em IS NULL) THEN RAISE EXCEPTION 'Saldo já reservado';END IF;
 -- Mesma ordem de trava que os fluxos de escrita; revalidar dentro da transação.
 PERFORM 1 FROM bigmais_exp.producao_designacoes WHERE id=p_designacao FOR UPDATE;
 PERFORM 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=p_designacao AND item_id=p_item FOR UPDATE;
 PERFORM 1 FROM bigmais_exp.pedidos WHERE id=s.pedido_pk FOR SHARE;
 PERFORM 1 FROM bigmais_exp.pedidos_itens WHERE id=p_item FOR SHARE;
 previa:=bigmais_exp.producao_previa_complemento_v740(p_designacao,p_item);
 IF previa->>'disponivel' IS DISTINCT FROM 'true' OR previa->>'conferencia' IS DISTINCT FROM p_conferencia THEN RAISE EXCEPTION 'Saldo indisponível ou conferência desatualizada';END IF;
 INSERT INTO bigmais_exp.producao_reservas_complemento_v740(chave,designacao_origem,item_id,loja_id,pedido_pk,conferencia,quantidade,quantidade_atual,quantidade_registrada,unidade,reservado_por)
 VALUES(p_chave,p_designacao,p_item,s.loja_id,s.pedido_pk,p_conferencia,(previa->>'quantidade_complementar')::numeric,(previa->>'quantidade_atual')::numeric,(previa->>'quantidade_registrada')::numeric,s.unidade,p_ator)
 RETURNING * INTO r;
 RETURN jsonb_build_object('modo','RESERVA_COMPLEMENTO','chave',r.chave,'quantidade',r.quantidade,'unidade',r.unidade,'situacao','RESERVADA','reenvio',false,'cria_designacao',false);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_reservar_complemento_v740(uuid,uuid,bigint,bigint,text,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION bigmais_exp.producao_liberar_reserva_complemento_v740(p_ator uuid,p_sessao uuid,p_chave uuid,p_motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE a bigmais_exp.acessos_auth_exp%ROWTYPE; r bigmais_exp.producao_reservas_complemento_v740%ROWTYPE;
BEGIN
 IF p_ator IS NULL OR p_chave IS NULL OR p_motivo IS NULL OR length(btrim(p_motivo)) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Informe a justificativa da liberação';END IF;
 a:=bigmais_exp.producao_autorizar_escrita_v2(p_ator,p_sessao,'complementar');
 IF a.auth_id IS DISTINCT FROM p_ator OR NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação não autorizada';END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT * INTO r FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=p_chave FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reserva indisponível';END IF;
 PERFORM bigmais_exp.producao_exigir_lojas_v2(a,ARRAY[r.loja_id]);
 IF r.liberado_em IS NOT NULL THEN RETURN jsonb_build_object('modo','RESERVA_COMPLEMENTO','chave',r.chave,'situacao','LIBERADA','reenvio',true);END IF;
 UPDATE bigmais_exp.producao_reservas_complemento_v740 SET liberado_em=clock_timestamp(),liberado_por=p_ator,motivo_liberacao=btrim(p_motivo) WHERE chave=p_chave;
 RETURN jsonb_build_object('modo','RESERVA_COMPLEMENTO','chave',r.chave,'situacao','LIBERADA','reenvio',false);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_liberar_reserva_complemento_v740(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;

-- Defesa adicional em todos os caminhos de inserção, inclusive antigos.
-- A fase futura de consumo deverá permitir apenas o complemento autorizado pela reserva.
CREATE FUNCTION bigmais_exp.producao_bloquear_envio_reservado_v740()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(6192026,2);
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_reservas_complemento_v740 r WHERE r.item_id=NEW.item_id AND r.liberado_em IS NULL) THEN RAISE EXCEPTION 'Saldo reservado para complemento; não enviar novamente';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_bloquear_envio_reservado_v740() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER producao_bloquear_envio_reservado_v740 BEFORE INSERT ON bigmais_exp.producao_designacao_itens
 FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_bloquear_envio_reservado_v740();
COMMIT;
