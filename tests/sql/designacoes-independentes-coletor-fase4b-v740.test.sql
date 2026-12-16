\set ON_ERROR_STOP on
-- Após 4A, somente fixture PostgreSQL descartável.
ALTER TABLE bigmais_exp.producao_designacao_itens ADD COLUMN historico_correcoes jsonb NOT NULL DEFAULT '[]';
\ir ../../supabase/producao/designacoes-independentes-coletor-fase4b-v740.sql
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id)
 VALUES(17,'9','1017',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 03','EM SEPARACAO',1),
 (18,'9','1018',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',1),
 (19,'9','1019',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 09','EM SEPARACAO',1);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade,observacao)
 VALUES(90,17,'90','0000000000090','Original UN','MERCEARIA',3,'UN','Original'),
 (91,17,'91','0000000000091','Original KG','PERECIVEIS',1,'KG','Original peso'),
 (92,18,'92','0000000000092','Pedido a retirar','MERCEARIA',1,'UN',NULL),
 (93,19,'93','0000000000093','Outro pedido','ACOUGUE',1,'KG',NULL);
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002';
 did bigint; outro bigint; dados jsonb; r jsonb; j jsonb; copia jsonb; fim timestamptz; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[90,91,92]::bigint[],'00000000-0000-4000-8000-000000000090');did:=(r->>'id')::bigint;
 r:=bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 09','ACOUGUE',ARRAY[93]::bigint[],'00000000-0000-4000-8000-000000000093');outro:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO copia FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 -- Reimportação antes da abertura: alteração de identidade comercial, rota, status, quantidade.
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',status_origem='ENTREGUE',data_prevista=data_prevista+1 WHERE id=17;
 UPDATE bigmais_exp.pedidos_itens SET sku='999',ean='999',descricao='Alterado',qtd_origem=0,item_cortado=true WHERE id=90;
 r:=public.bigmais_exp_acougue_v1(uid,sess,'listar','{}','COLETOR');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='90';
 IF r->>'modo' IS DISTINCT FROM 'DEPARTAMENTOS' OR r->>'homologacao' IS DISTINCT FROM 'true' OR j->>'sku' IS DISTINCT FROM '90' OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR j->>'descricao' IS DISTINCT FROM 'Original UN' THEN RAISE EXCEPTION 'Listagem do coletor incorreta: %',j;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>3 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'='34' AND x->>'descricao'='LEGADO') THEN RAISE EXCEPTION 'Mistura ou duplicação da fila';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'='35') THEN RAISE EXCEPTION 'Legado do açougue apareceu no coletor';END IF;
 dados:=jsonb_build_object('designacao_id',did::text);
 BEGIN
  PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',dados||jsonb_build_object('item_id','90','quantidade','3','motivo','','sugestao',''),'COLETOR');
  RAISE EXCEPTION 'Baixa sem abertura aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Abra uma designação vigente%' THEN RAISE;END IF;END;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',dados,'COLETOR');
 IF (SELECT canal_inicio FROM bigmais_exp.producao_designacoes WHERE id=did) IS DISTINCT FROM 'COLETOR' THEN RAISE EXCEPTION 'Canal não assumido';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',outro::text),'ACOUGUE');
 BEGIN
  PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',outro::text),'COLETOR');
  RAISE EXCEPTION 'Coletor assumiu canal açougue';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 dados:=dados||jsonb_build_object('item_id','90');
 r:=public.bigmais_exp_acougue_v1(uid,sess,'sugerir',dados||jsonb_build_object('codigo','39487'),'COLETOR');
 IF r->>'modo' IS DISTINCT FROM 'SUGESTAO' OR r->'produto'->>'sku' IS DISTINCT FROM '39487' THEN RAISE EXCEPTION 'Catálogo não preservado';END IF;
 BEGIN
  PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',dados||jsonb_build_object('quantidade','4','motivo','','sugestao',''),'COLETOR');
  RAISE EXCEPTION 'UN superior aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Confira a quantidade%' THEN RAISE;END IF;END;
 -- Simula baixa local registrada antes da reimportação e enviada quando volta a conexão.
 r:=public.bigmais_exp_acougue_v1(uid,sess,'baixar',dados||jsonb_build_object('quantidade','2','motivo','Parcial','sugestao','39487'),'COLETOR');
 IF r->>'modo' IS DISTINCT FROM 'EXECUCAO' OR r->>'item_id' IS DISTINCT FROM '90' THEN RAISE EXCEPTION 'Baixa offline rejeitada';END IF;
 SELECT to_jsonb(di) INTO antes FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id=did AND item_id=90;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',dados||jsonb_build_object('quantidade','2','motivo','Parcial','sugestao','39487'),'COLETOR');
 IF antes IS DISTINCT FROM (SELECT to_jsonb(di) FROM bigmais_exp.producao_designacao_itens di WHERE designacao_id=did AND item_id=90) THEN RAISE EXCEPTION 'Reenvio modificou baixa';END IF;
 BEGIN
  PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',dados||jsonb_build_object('quantidade','3','motivo','','sugestao',''),'COLETOR');
  RAISE EXCEPTION 'Baixa diferente sobrescreveu registro';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Inicie o item ou confira%' THEN RAISE;END IF;END;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'corrigir',dados||jsonb_build_object('quantidade','3','motivo','','sugestao','','revisao','0'),'COLETOR');
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=did AND item_id=90 AND quantidade_separada=3 AND revisao_execucao=1 AND jsonb_array_length(historico_correcoes)=1) THEN RAISE EXCEPTION 'Correção sem auditoria';END IF;
 BEGIN
  PERFORM public.bigmais_exp_acougue_v1(uid,sess,'corrigir',dados||jsonb_build_object('quantidade','1','motivo','Outra','sugestao','','revisao','0'),'COLETOR');
  RAISE EXCEPTION 'Revisão antiga aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Registro atualizado%' THEN RAISE;END IF;END;
 -- Peso superior e decimais seguem as regras já existentes.
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','91','quantidade','1.125','motivo','','sugestao',''),'COLETOR');
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=18;
 -- A fixture da fase 3C deixou uma pendência de sincronização conhecida.
 BEGIN
  PERFORM bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,sess,did,18,'Cancelamento confirmado',true);
  RAISE EXCEPTION 'Retirada com registros offline pendentes aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Concilie a sincronização%' THEN RAISE;END IF;END;
 UPDATE bigmais_exp.producao_coletores_monitor_v1 SET pendentes=0,ultima_comunicacao=now() WHERE sessao_id=sess;
 PERFORM bigmais_exp.producao_retirar_pedido_cancelado_v740(uid,sess,did,18,'Cancelamento confirmado',true);
 BEGIN
  PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','92','quantidade','1','motivo','','sugestao',''),'COLETOR');
  RAISE EXCEPTION 'Pedido retirado aceitou baixa';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Item indisponível ou pedido retirado%' THEN RAISE;END IF;END;
 r:=public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');fim:=(r->>'finalizado_em')::timestamptz;
 IF fim IS NULL THEN RAISE EXCEPTION 'Finalização não confirmada';END IF;
 r:=public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 IF (r->>'finalizado_em')::timestamptz IS DISTINCT FROM fim THEN RAISE EXCEPTION 'Reenvio alterou encerramento';END IF;
 SELECT registro_encerramento INTO j FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=did AND item_id=90;
 IF j->>'descricao' IS DISTINCT FROM 'Original UN' OR j->>'sku' IS DISTINCT FROM '90' OR j->>'situacao_separacao' IS DISTINCT FROM 'SEPARADO' OR (j->>'quantidade_separada')::numeric IS DISTINCT FROM 3 THEN RAISE EXCEPTION 'Histórico não preservado';END IF;
 SELECT registro_encerramento INTO j FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=did AND item_id=92;
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada ausente no histórico';END IF;
 IF copia IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Snapshot alterado';END IF;
 IF has_function_privilege('anon','bigmais_exp.producao_coletor_operar_v740(uuid,uuid,text,jsonb)','EXECUTE') OR has_function_privilege('authenticated','bigmais_exp.producao_coletor_operar_v740(uuid,uuid,text,jsonb)','EXECUTE') OR has_function_privilege('service_role','bigmais_exp.producao_coletor_operar_v740(uuid,uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Rotina privada exposta';END IF;
 RAISE NOTICE 'OK: RPC do coletor, fluxo legado, canal, baixa, correção, revisão, retirada, encerramento e histórico';
END $$;
