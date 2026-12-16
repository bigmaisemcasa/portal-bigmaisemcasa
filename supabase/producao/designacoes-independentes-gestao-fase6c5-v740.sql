-- Fase 6C.5: interface administrativa, prévia autorizada e criação atômica.
-- Apenas candidata 7.4.0. Depende das fases 1–6C.4; não aplicar isoladamente.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION bigmais_exp.producao_gestao_complemento_v740(
 p_ator uuid,p_sessao uuid,p_operacao text,p_dados jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE a bigmais_exp.acessos_auth_exp%ROWTYPE;
 s bigmais_exp.producao_designacao_snapshot_v1%ROWTYPE;
 r jsonb; reservada jsonb; criada jsonb;
 did bigint; item bigint; chave uuid;
BEGIN
 IF p_dados IS NULL OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object'
  OR p_operacao NOT IN ('previa_complemento_v740','criar_complemento_v740','conferir_complemento_v740')
 THEN RAISE EXCEPTION 'Operação inválida';END IF;
 a:=bigmais_exp.producao_autorizar_escrita_v2(p_ator,p_sessao,'complementar');
 IF p_ator IS NULL OR a.auth_id IS DISTINCT FROM p_ator OR NOT bigmais_exp.producao_piloto_real_ativo()
 THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação não autorizada';END IF;
 IF p_operacao IN ('previa_complemento_v740','criar_complemento_v740') THEN
  IF (p_dados-ARRAY['designacao_id','item_id','conferencia','chave','confirmacao'])<>'{}'::jsonb
    OR coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}$'
    OR coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$'
  THEN RAISE EXCEPTION 'Item ou designação inválido';END IF;
  did:=(p_dados->>'designacao_id')::bigint; item:=(p_dados->>'item_id')::bigint;
  SELECT * INTO s FROM bigmais_exp.producao_designacao_snapshot_v1
   WHERE designacao_id=did AND item_id=item;
  IF NOT FOUND THEN RAISE EXCEPTION 'Envio independente indisponível';END IF;
  PERFORM bigmais_exp.producao_exigir_lojas_v2(a,ARRAY[s.loja_id]);
  IF p_operacao='previa_complemento_v740' THEN
   IF p_dados ?| ARRAY['conferencia','chave','confirmacao'] THEN RAISE EXCEPTION 'Campos inesperados';END IF;
   RETURN bigmais_exp.producao_previa_complemento_v740(did,item)||jsonb_build_object('homologacao',true);
  END IF;
  IF coalesce(p_dados->>'conferencia','') !~ '^[a-f0-9]{32}$'
   OR coalesce(p_dados->>'chave','') !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'
   OR p_dados->'confirmacao' IS DISTINCT FROM 'true'::jsonb
  THEN RAISE EXCEPTION 'Confirmação física ou chave inválida';END IF;
  chave:=(p_dados->>'chave')::uuid;
  -- Única transação PostgreSQL: uma falha no consumo desfaz também a reserva.
  -- A trava de produção é compartilhada com ambas as rotinas privadas.
  PERFORM pg_advisory_xact_lock(6192026,2);
  reservada:=bigmais_exp.producao_reservar_complemento_v740(
   p_ator,p_sessao,did,item,p_dados->>'conferencia',chave,true);
  criada:=bigmais_exp.producao_consumir_reserva_v740(p_ator,p_sessao,chave,true);
  RETURN criada||jsonb_build_object('homologacao',true,'modo','COMPLEMENTO',
   'reserva',chave::text,'reserva_situacao',reservada->>'situacao');
 END IF;
 IF (p_dados-ARRAY['chave','motivo','confirmacao'])<>'{}'::jsonb
  OR coalesce(p_dados->>'chave','') !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'
  OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string'
  OR length(btrim(p_dados->>'motivo')) NOT BETWEEN 1 AND 300
  OR p_dados->'confirmacao' IS DISTINCT FROM 'true'::jsonb
 THEN RAISE EXCEPTION 'Conferência inválida';END IF;
 chave:=(p_dados->>'chave')::uuid;
 r:=bigmais_exp.producao_conferir_complemento_encerrado_v740(
   p_ator,p_sessao,chave,p_dados->>'motivo',true);
 RETURN r||jsonb_build_object('homologacao',true,'modo','CONFERENCIA_COMPLEMENTO');
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_gestao_complemento_v740(uuid,uuid,text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_producao_mutacao_v2(uuid,uuid,text,jsonb)'::regprocedure) INTO f;
 -- O RPC legado autoriza pelo nome da operação antes de entrar no despacho.
 -- Encaminhar estas três operações para a mesma permissão já existente: complementar.
 antigo:=$a$v_acesso:=bigmais_exp.producao_autorizar_escrita_v2(p_auth_id,p_session_id,p_operacao);$a$;
 novo:=$b$v_acesso:=bigmais_exp.producao_autorizar_escrita_v2(p_auth_id,p_session_id,
  CASE WHEN p_operacao IN ('previa_complemento_v740','criar_complemento_v740','conferir_complemento_v740') THEN 'complementar' ELSE p_operacao END);$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1
 THEN RAISE EXCEPTION 'Contrato de autorização divergente';END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$ IF p_operacao='designar' THEN$a$;
 novo:=$b$ IF p_operacao IN ('previa_complemento_v740','criar_complemento_v740','conferir_complemento_v740') THEN
  RETURN bigmais_exp.producao_gestao_complemento_v740(p_auth_id,p_session_id,p_operacao,p_dados);
 END IF;
 IF p_operacao='designar' THEN$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1
 THEN RAISE EXCEPTION 'Contrato do RPC de mutação divergente';END IF;
 EXECUTE replace(f,antigo,novo);
 -- Expor somente o vínculo da reserva na projeção administrativa, nunca na consulta comercial.
 SELECT pg_get_functiondef('bigmais_exp.producao_gestao_envios_v740(text[],jsonb)'::regprocedure) INTO f;
 antigo:=$a$'origem_superada',di.origem_superada,'complemento_de'$a$;
 novo:=$b$'origem_superada',di.origem_superada,
   'reserva_complemento_v740',di.reserva_complemento_v740::text,'complemento_de'$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1
 THEN RAISE EXCEPTION 'Contrato da projeção divergente';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;
