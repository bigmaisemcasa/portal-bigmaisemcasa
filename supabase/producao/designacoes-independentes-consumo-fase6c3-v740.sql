-- Fase 6C.3: consumo privado da reserva em novo envio, sem reescrever a origem.
-- CANDIDATA: somente primeiro complemento; não publicar isoladamente.
BEGIN;
SET LOCAL lock_timeout='3s';
ALTER TABLE bigmais_exp.producao_designacao_itens ADD COLUMN reserva_complemento_v740 uuid
 REFERENCES bigmais_exp.producao_reservas_complemento_v740(chave) ON DELETE RESTRICT;
ALTER TABLE bigmais_exp.producao_designacao_itens ADD CONSTRAINT producao_reserva_vinculo_v740
 CHECK(reserva_complemento_v740 IS NULL OR (complemento_de IS NOT NULL AND NOT origem_superada));
-- Substituir atomicamente a exclusividade por duas classes disjuntas.
-- Nenhuma exceção é concedida a linhas legadas ou não vinculadas à reserva.
CREATE UNIQUE INDEX producao_um_item_base_v740 ON bigmais_exp.producao_designacao_itens(item_id)
 WHERE ativo AND NOT origem_superada AND reserva_complemento_v740 IS NULL;
CREATE UNIQUE INDEX producao_um_item_complemento_v740 ON bigmais_exp.producao_designacao_itens(item_id)
 WHERE reserva_complemento_v740 IS NOT NULL;
CREATE UNIQUE INDEX producao_uma_reserva_consumida_v740 ON bigmais_exp.producao_designacao_itens(reserva_complemento_v740)
 WHERE reserva_complemento_v740 IS NOT NULL;
DROP INDEX bigmais_exp.producao_um_item_ativo_idx;

CREATE OR REPLACE FUNCTION bigmais_exp.producao_bloquear_envio_reservado_v740()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE r bigmais_exp.producao_reservas_complemento_v740%ROWTYPE;
 d bigmais_exp.producao_designacoes%ROWTYPE; o bigmais_exp.producao_designacoes%ROWTYPE; previa jsonb;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.reserva_complemento_v740 IS DISTINCT FROM OLD.reserva_complemento_v740 THEN RAISE EXCEPTION 'Vínculo de reserva imutável';END IF;
  RETURN NEW;
 END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 IF NEW.reserva_complemento_v740 IS NULL THEN
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes h JOIN bigmais_exp.producao_reservas_complemento_v740 z ON z.chave=h.chave_requisicao WHERE h.id=NEW.designacao_id) THEN RAISE EXCEPTION 'Envio de complemento exige vínculo de reserva';END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_reservas_complemento_v740 z WHERE z.item_id=NEW.item_id AND z.liberado_em IS NULL) THEN RAISE EXCEPTION 'Saldo reservado para complemento; não enviar novamente';END IF;
  -- Complementos antigos de envios selados não podem usar a exceção legada.
  IF NEW.complemento_de IS NOT NULL AND EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.designacao_id=NEW.complemento_de AND s.item_id=NEW.item_id) THEN RAISE EXCEPTION 'Complemento independente exige reserva válida';END IF;
  RETURN NEW;
 END IF;
 SELECT * INTO r FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=NEW.reserva_complemento_v740 FOR UPDATE;
 IF NOT FOUND OR r.liberado_em IS NOT NULL OR r.item_id IS DISTINCT FROM NEW.item_id OR r.designacao_origem IS DISTINCT FROM NEW.complemento_de
  OR r.quantidade IS DISTINCT FROM NEW.quantidade OR r.unidade IS DISTINCT FROM NEW.unidade OR r.quantidade_registrada IS DISTINCT FROM NEW.saldo_anterior
  OR r.quantidade_atual IS DISTINCT FROM NEW.alvo_origem OR NOT NEW.ativo OR NEW.origem_superada THEN RAISE EXCEPTION 'Complemento incompatível com a reserva';END IF;
 SELECT * INTO STRICT d FROM bigmais_exp.producao_designacoes WHERE id=NEW.designacao_id;
 SELECT * INTO STRICT o FROM bigmais_exp.producao_designacoes WHERE id=r.designacao_origem;
 IF d.chave_requisicao IS DISTINCT FROM r.chave OR d.criado_por IS DISTINCT FROM r.reservado_por OR d.loja_id IS DISTINCT FROM r.loja_id
  OR ROW(d.separador_auth_id,d.rota_retirada,d.departamento,d.modo_separacao) IS DISTINCT FROM ROW(o.separador_auth_id,o.rota_retirada,o.departamento,o.modo_separacao)
  OR d.situacao IS DISTINCT FROM 'RASCUNHO' OR d.finalizado_em IS NOT NULL OR d.iniciado_coletor_em IS NOT NULL
  OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens x WHERE x.designacao_id=d.id)
 THEN RAISE EXCEPTION 'Cabeçalho incompatível com a reserva';END IF;
 previa:=bigmais_exp.producao_previa_complemento_v740(r.designacao_origem,r.item_id);
 IF previa->>'disponivel' IS DISTINCT FROM 'true' OR previa->>'conferencia' IS DISTINCT FROM r.conferencia THEN RAISE EXCEPTION 'Saldo indisponível ou conferência desatualizada';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER producao_proteger_vinculo_reserva_v740 BEFORE UPDATE OF reserva_complemento_v740
 ON bigmais_exp.producao_designacao_itens FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_bloquear_envio_reservado_v740();

-- Uma reserva consumida permanece vinculada ao envio, inclusive depois de concluído.
-- Cancelamento/liberação de complementos e cadeias serão tratados em etapa posterior.
CREATE FUNCTION bigmais_exp.producao_impedir_liberacao_consumida_v740()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.reserva_complemento_v740=OLD.chave) THEN RAISE EXCEPTION 'Reserva consumida; preserve o vínculo com o complemento';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_impedir_liberacao_consumida_v740() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER producao_impedir_liberacao_consumida_v740 BEFORE UPDATE OF liberado_em ON bigmais_exp.producao_reservas_complemento_v740
 FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_impedir_liberacao_consumida_v740();

CREATE FUNCTION bigmais_exp.producao_consumir_reserva_v740(p_ator uuid,p_sessao uuid,p_chave uuid,p_confirmado boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE a bigmais_exp.acessos_auth_exp%ROWTYPE; r bigmais_exp.producao_reservas_complemento_v740%ROWTYPE;
 o bigmais_exp.producao_designacoes%ROWTYPE; did bigint; previa jsonb;
BEGIN
 IF p_ator IS NULL OR p_chave IS NULL OR p_confirmado IS DISTINCT FROM true THEN RAISE EXCEPTION 'Confirme o envio do complemento';END IF;
 a:=bigmais_exp.producao_autorizar_escrita_v2(p_ator,p_sessao,'complementar');
 IF a.auth_id IS DISTINCT FROM p_ator OR NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação não autorizada';END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT * INTO r FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=p_chave FOR UPDATE;
 IF NOT FOUND OR r.reservado_por IS DISTINCT FROM p_ator OR r.liberado_em IS NOT NULL THEN RAISE EXCEPTION 'Reserva indisponível';END IF;
 PERFORM bigmais_exp.producao_exigir_lojas_v2(a,ARRAY[r.loja_id]);
 SELECT designacao_id INTO did FROM bigmais_exp.producao_designacao_itens WHERE reserva_complemento_v740=r.chave;
 IF FOUND THEN RETURN jsonb_build_object('modo','COMPLEMENTO','homologacao',true,'id',did::text,'quantidade',r.quantidade,'reenvio',true);END IF;
 SELECT * INTO STRICT o FROM bigmais_exp.producao_designacoes WHERE id=r.designacao_origem FOR UPDATE;
 PERFORM 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=o.id AND item_id=r.item_id FOR UPDATE;
 PERFORM 1 FROM bigmais_exp.pedidos WHERE id=r.pedido_pk FOR SHARE;
 PERFORM 1 FROM bigmais_exp.pedidos_itens WHERE id=r.item_id FOR SHARE;
 previa:=bigmais_exp.producao_previa_complemento_v740(o.id,r.item_id);
 IF previa->>'disponivel' IS DISTINCT FROM 'true' OR previa->>'conferencia' IS DISTINCT FROM r.conferencia THEN RAISE EXCEPTION 'Saldo indisponível ou conferência desatualizada';END IF;
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 u JOIN bigmais_exp.lojas l ON l.id=r.loja_id
 WHERE u.auth_id=o.separador_auth_id AND u.ativo AND u.habilitado AND u.elegivel
 AND bigmais_exp.loja_no_escopo_exp(u.perfil,u.loja_id,u.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)) THEN RAISE EXCEPTION 'Separador indisponível';END IF;
 INSERT INTO bigmais_exp.producao_designacoes(chave_requisicao,separador_auth_id,criado_por,loja_id,rota_retirada,departamento,modo_separacao)
 VALUES(r.chave,o.separador_auth_id,p_ator,o.loja_id,o.rota_retirada,o.departamento,o.modo_separacao) RETURNING id INTO did;
 INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem,complemento_de,saldo_anterior,alvo_origem,reserva_complemento_v740)
 SELECT did,i.id,r.quantidade,r.unidade,md5((to_jsonb(i)-'atualizado_em')::text),o.id,r.quantidade_registrada,r.quantidade_atual,r.chave FROM bigmais_exp.pedidos_itens i WHERE i.id=r.item_id;
 RETURN jsonb_build_object('modo','COMPLEMENTO','homologacao',true,'id',did::text,'quantidade',r.quantidade,'reenvio',false);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_consumir_reserva_v740(uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;

-- As consultas comerciais continuam com uma linha corrente para este item.
-- A gestão e a fila independente reconstituem os DOIS envios pelo snapshot.
DO $patch$
DECLARE sig text; f text; antigo text; novo text;
BEGIN
 antigo:='LEFT JOIN bigmais_exp.producao_designacao_itens di ON di.item_id=i.id AND di.ativo LEFT JOIN bigmais_exp.producao_designacoes d';
 novo:='LEFT JOIN bigmais_exp.producao_designacao_itens di ON di.item_id=i.id AND di.ativo AND (di.reserva_complemento_v740 IS NOT NULL OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens c WHERE c.item_id=di.item_id AND c.ativo AND c.reserva_complemento_v740 IS NOT NULL)) LEFT JOIN bigmais_exp.producao_designacoes d';
 FOREACH sig IN ARRAY ARRAY['bigmais_exp.producao_itens_internos_v2(bigmais_exp.acessos_auth_exp)','public.bigmais_exp_producao_coletor_v1(uuid,uuid,text,jsonb)','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','public.bigmais_exp_producao_departamentos_v1(uuid,uuid,text,jsonb)'] LOOP
  SELECT pg_get_functiondef(sig::regprocedure) INTO f;
  IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato de consulta divergente: %',sig;END IF;
  EXECUTE replace(f,antigo,novo);
 END LOOP;
END $patch$;
COMMIT;
