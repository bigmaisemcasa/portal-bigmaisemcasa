\set ON_ERROR_STOP on
-- Fase 6C.5: executar depois da fixture 6C.4 no mesmo banco descartável.
\ir ../../supabase/producao/designacoes-independentes-gestao-fase6c5-v740.sql
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';
 sess uuid:='00000000-0000-4000-8000-000000000002';
 chave uuid:='00000000-0000-4000-8000-000000000205';
 raiz bigint; atual bigint; conf text; r jsonb; n int;
BEGIN
 SELECT designacao_origem,conferencia INTO STRICT raiz,conf
 FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=chave;
 SELECT designacao_id INTO STRICT atual FROM bigmais_exp.producao_designacao_itens WHERE reserva_complemento_v740=chave;
 -- Um reenvio da mesma chave nunca cria outra designação, mesmo depois de baixa parcial.
 SELECT count(*) INTO n FROM bigmais_exp.producao_designacoes;
 r:=public.bigmais_exp_producao_mutacao_v2(uid,sess,'criar_complemento_v740',
  jsonb_build_object('designacao_id',raiz::text,'item_id','140','conferencia',conf,'chave',chave,'confirmacao',true));
 IF r->>'modo' IS DISTINCT FROM 'COMPLEMENTO' OR r->>'id' IS DISTINCT FROM atual::text
  OR r->>'reenvio' IS DISTINCT FROM 'true'
  OR n IS DISTINCT FROM (SELECT count(*) FROM bigmais_exp.producao_designacoes)
 THEN RAISE EXCEPTION 'Reenvio da 6C.5 duplicou ou alterou designação: %',r;END IF;
 r:=public.bigmais_exp_producao_mutacao_v2(uid,sess,'previa_complemento_v740',
  jsonb_build_object('designacao_id',raiz::text,'item_id','140'));
 IF r->>'modo' IS DISTINCT FROM 'PREVIA_COMPLEMENTO' OR r->>'disponivel' IS DISTINCT FROM 'false'
 THEN RAISE EXCEPTION 'Complemento parcial liberado pela prévia: %',r;END IF;
 BEGIN
  PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'conferir_complemento_v740',
   jsonb_build_object('chave',chave,'motivo','Teste parcial','confirmacao',true));
  RAISE EXCEPTION 'Complemento parcial conferido indevidamente';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Reserva consumida exige encerramento físico%' THEN RAISE;END IF;END;
 BEGIN
  PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'criar_complemento_v740',
   jsonb_build_object('designacao_id',raiz::text,'item_id','140','conferencia',conf,'chave',
   '00000000-0000-4000-8000-000000000222','confirmacao',false));
  RAISE EXCEPTION 'Confirmação falsa aceita';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Confirmação física%' THEN RAISE;END IF;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_complemento_v740(uuid,uuid,text,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'Função administrativa privada exposta';END IF;
 IF (SELECT count(*) FROM bigmais_exp.producao_designacao_itens WHERE item_id=140 AND reserva_complemento_v740 IS NOT NULL)<>4
 THEN RAISE EXCEPTION 'Histórico de complementos alterado';END IF;
 RAISE NOTICE 'OK: RPC administrativo, reenvio idempotente, prévia bloqueada, baixa parcial e confirmação';
END $$;
