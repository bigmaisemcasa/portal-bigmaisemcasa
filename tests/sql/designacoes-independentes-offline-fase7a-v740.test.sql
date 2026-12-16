\set ON_ERROR_STOP on
-- Fase 7A: mesmo banco descartável das fixtures anteriores; não alterar ambientes reais.
\ir ../../supabase/producao/designacoes-independentes-offline-fase7a-v740.sql
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';
 sess uuid:='00000000-0000-4000-8000-000000000002';
 k uuid:='00000000-0000-4000-8000-000000000205';
 did bigint; antigo bigint; conf text; r jsonb; n bigint;
BEGIN
 SELECT designacao_origem,conferencia INTO STRICT did,conf FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=k;
 SELECT designacao_id INTO STRICT antigo FROM bigmais_exp.producao_designacao_itens WHERE reserva_complemento_v740=k;
 SELECT count(*) INTO n FROM bigmais_exp.producao_designacoes;
 UPDATE bigmais_exp.producao_coletores_monitor_v1 SET pendentes=2 WHERE sessao_id=sess;
 IF NOT bigmais_exp.producao_coletor_tem_pendencias_v740(uid) THEN RAISE EXCEPTION 'Fila offline conhecida não foi detectada';END IF;
 r:=public.bigmais_exp_producao_mutacao_v2(uid,sess,'criar_complemento_v740',
  jsonb_build_object('designacao_id',did::text,'item_id','140','conferencia',conf,'chave',k,'confirmacao',true));
 IF r->>'id' IS DISTINCT FROM antigo::text OR r->>'reenvio' IS DISTINCT FROM 'true' OR
    (SELECT count(*) FROM bigmais_exp.producao_designacoes) IS DISTINCT FROM n
 THEN RAISE EXCEPTION 'Reenvio idempotente bloqueado ou duplicado com fila offline';END IF;
 BEGIN
  PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'criar_complemento_v740',
   jsonb_build_object('designacao_id',did::text,'item_id','140','conferencia',conf,
    'chave','00000000-0000-4000-8000-000000000333','confirmacao',true));
  RAISE EXCEPTION 'Criação nova liberada com fila offline';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE 'Concilie as separações offline%' THEN RAISE;END IF;
 END;
 UPDATE bigmais_exp.producao_coletores_monitor_v1 SET pendentes=0 WHERE sessao_id=sess;
 IF bigmais_exp.producao_coletor_tem_pendencias_v740(uid) THEN RAISE EXCEPTION 'Fila zerada permaneceu bloqueada';END IF;
 IF has_function_privilege('anon','bigmais_exp.producao_coletor_tem_pendencias_v740(uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Função privada exposta a anon';END IF;
 RAISE NOTICE 'OK: pendências, zero, reenvio e prevenção de novo complemento';
END $$;
