\set ON_ERROR_STOP on
-- Fase 6C.2: após 6C.1. Exclusivamente PostgreSQL descartável.
\ir ../../supabase/producao/designacoes-independentes-reserva-fase6c2-v740.sql
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002';
 k1 uuid:='00000000-0000-4000-8000-000000000201'; k2 uuid:='00000000-0000-4000-8000-000000000202';
 did bigint; tentativa bigint; r jsonb; conf text; conf2 text; antes jsonb; orig jsonb; n int; reserva jsonb;
BEGIN
 SELECT designacao_id INTO STRICT did FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE item_id=140;
 SELECT to_jsonb(s) INTO orig FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did AND item_id=140;
 SELECT to_jsonb(di) INTO antes FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id=did AND item_id=140;
 SELECT count(*) INTO n FROM bigmais_exp.producao_designacoes;
 r:=bigmais_exp.producao_previa_complemento_v740(did,140);conf:=r->>'conferencia';
 IF conf IS NULL THEN RAISE EXCEPTION 'Fixture sem saldo: %',r;END IF;
 BEGIN
  PERFORM bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,conf,k1,false);
  RAISE EXCEPTION 'Reserva sem confirmação aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Confirme a conferência%' THEN RAISE;END IF;END;
 BEGIN
  PERFORM bigmais_exp.producao_reservar_complemento_v740(uid,'00000000-0000-4000-8000-000000000099',did,140,conf,k1,true);
  RAISE EXCEPTION 'Sessão inválida reservou saldo';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=6 WHERE id=140;
 BEGIN
  PERFORM bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,conf,k1,true);
  RAISE EXCEPTION 'Conferência antiga reservou saldo';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Saldo indisponível ou conferência desatualizada%' THEN RAISE;END IF;END;
 conf:=bigmais_exp.producao_previa_complemento_v740(did,140)->>'conferencia';
 r:=bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,conf,k1,true);
 IF r->>'situacao' IS DISTINCT FROM 'RESERVADA' OR (r->>'quantidade')::numeric IS DISTINCT FROM 4 OR r->>'cria_designacao' IS DISTINCT FROM 'false' OR r->>'reenvio' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Reserva incorreta: %',r;END IF;
 SELECT to_jsonb(z) INTO reserva FROM bigmais_exp.producao_reservas_complemento_v740 z WHERE chave=k1;
 r:=bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,conf,k1,true);
 IF r->>'reenvio' IS DISTINCT FROM 'true' OR reserva IS DISTINCT FROM (SELECT to_jsonb(z) FROM bigmais_exp.producao_reservas_complemento_v740 z WHERE chave=k1) THEN RAISE EXCEPTION 'Reenvio modificou reserva';END IF;
 BEGIN
  PERFORM bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,repeat('a',32),k1,true);
  RAISE EXCEPTION 'Chave reutilizada para outra conferência';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Chave de reserva em conflito%' THEN RAISE;END IF;END;
 BEGIN
  PERFORM bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,conf,k2,true);
  RAISE EXCEPTION 'Segunda reserva aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Saldo já reservado%' THEN RAISE;END IF;END;
 -- Defesa no banco mesmo se um caminho de gravação omitir a checagem de reserva.
 BEGIN
  INSERT INTO bigmais_exp.producao_reservas_complemento_v740(chave,designacao_origem,item_id,loja_id,pedido_pk,conferencia,quantidade,quantidade_atual,quantidade_registrada,unidade,reservado_por)
   SELECT k2,designacao_origem,item_id,loja_id,pedido_pk,conferencia,quantidade,quantidade_atual,quantidade_registrada,unidade,reservado_por
   FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=k1;
  RAISE EXCEPTION 'Unicidade não protegida';
 EXCEPTION WHEN unique_violation THEN NULL;END;
 BEGIN
  INSERT INTO bigmais_exp.producao_designacoes(loja_id,separador_auth_id,rota_retirada,departamento) VALUES('9',uid,'ROTA 13','MERCEARIA') RETURNING id INTO tentativa;
  INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem) VALUES(tentativa,140,4,'UN','rev');
  RAISE EXCEPTION 'Outro envio de saldo reservado aceito';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Saldo reservado para complemento%' THEN RAISE;END IF;END;
 BEGIN
  UPDATE bigmais_exp.producao_reservas_complemento_v740 SET quantidade=3,quantidade_atual=5 WHERE chave=k1;
  RAISE EXCEPTION 'Reserva editável';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Reserva imutável%' THEN RAISE;END IF;END;
 BEGIN
  DELETE FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=k1;
  RAISE EXCEPTION 'Reserva apagável';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Preserve o histórico%' THEN RAISE;END IF;END;
 -- Alteração comercial não amplia a reserva existente e não libera a exclusividade.
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=7 WHERE id=140;
 conf2:=bigmais_exp.producao_previa_complemento_v740(did,140)->>'conferencia';
 IF conf2 IS NULL OR conf2=conf OR reserva IS DISTINCT FROM (SELECT to_jsonb(z) FROM bigmais_exp.producao_reservas_complemento_v740 z WHERE chave=k1) THEN RAISE EXCEPTION 'Importação alterou reserva';END IF;
 BEGIN
  PERFORM bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,conf2,k2,true);
  RAISE EXCEPTION 'Atualização comercial permitiu reserva duplicada';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Saldo já reservado%' THEN RAISE;END IF;END;
 BEGIN
  PERFORM bigmais_exp.producao_liberar_reserva_complemento_v740(uid,sess,k1,'');
  RAISE EXCEPTION 'Liberação sem motivo';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Informe a justificativa%' THEN RAISE;END IF;END;
 r:=bigmais_exp.producao_liberar_reserva_complemento_v740(uid,sess,k1,'Reavaliar saldo');
 IF r->>'situacao' IS DISTINCT FROM 'LIBERADA' OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=k1 AND liberado_por=uid AND liberado_em IS NOT NULL AND motivo_liberacao='Reavaliar saldo') THEN RAISE EXCEPTION 'Liberação não auditada';END IF;
 r:=bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,conf,k1,true);
 IF r->>'situacao' IS DISTINCT FROM 'LIBERADA' OR r->>'reenvio' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Reenvio reativou reserva';END IF;
 r:=bigmais_exp.producao_reservar_complemento_v740(uid,sess,did,140,conf2,k2,true);
 IF (r->>'quantidade')::numeric IS DISTINCT FROM 5 OR (SELECT count(*) FROM bigmais_exp.producao_reservas_complemento_v740 WHERE item_id=140 AND liberado_em IS NULL)<>1 THEN RAISE EXCEPTION 'Nova reserva após liberação incorreta';END IF;
 BEGIN
  UPDATE bigmais_exp.producao_reservas_complemento_v740 SET liberado_em=NULL,liberado_por=NULL,motivo_liberacao=NULL WHERE chave=k1;
  RAISE EXCEPTION 'Reserva liberada reativada';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Reserva imutável%' THEN RAISE;END IF;END;
 IF orig IS DISTINCT FROM (SELECT to_jsonb(s) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did AND item_id=140)
  OR antes IS DISTINCT FROM (SELECT to_jsonb(di) FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id=did AND item_id=140)
  OR n<>(SELECT count(*) FROM bigmais_exp.producao_designacoes) THEN RAISE EXCEPTION 'Reserva modificou a designação anterior ou criou envio';END IF;
 IF has_table_privilege('authenticated','bigmais_exp.producao_reservas_complemento_v740','INSERT') OR has_function_privilege('anon','bigmais_exp.producao_reservar_complemento_v740(uuid,uuid,bigint,bigint,text,uuid,boolean)','EXECUTE') OR has_function_privilege('service_role','bigmais_exp.producao_liberar_reserva_complemento_v740(uuid,uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'Reserva privada exposta';END IF;
 RAISE NOTICE 'OK: reserva exclusiva, reenvio, liberação, alterações comerciais, imutabilidade e ACL';
END $$;
