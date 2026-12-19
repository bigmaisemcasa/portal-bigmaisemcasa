-- Executar com v4 disponivel (ou na MESMA transacao de sua criacao).
-- Usa sessoes reais so na memoria da query; nao imprime identificadores nem itens.
DO $verifica_admin$
DECLARE
  adm uuid; sess uuid; delegado uuid; delegado_sess uuid;
  antigo jsonb; novo jsonb; amanha jsonb;
  campo text;
BEGIN
  SELECT a.auth_id,s.id INTO adm,sess FROM bigmais_exp.acessos_auth_exp a
  JOIN auth.sessions s ON s.user_id=a.auth_id
  WHERE a.ativo AND a.tipo_acesso='admin' AND a.perfil='admin'
    AND 'gerenciar_usuarios'=ANY(a.acoes)
    AND (s.not_after IS NULL OR s.not_after>now())
  ORDER BY s.created_at DESC LIMIT 1;
  IF adm IS NULL THEN RAISE EXCEPTION 'Sem sessao Admin para testar'; END IF;
  antigo:=public.bigmais_exp_producao_departamentos_v1(adm,sess,'listar','{}'::jsonb);
  novo:=public.bigmais_exp_producao_admin_operacional_v4(adm,sess,'hoje');
  amanha:=public.bigmais_exp_producao_admin_operacional_v4(adm,sess,'amanha');
  FOR campo IN SELECT unnest(ARRAY['modo','homologacao','revisao','status_elegiveis','colaboradores','habilitacoes','designacoes']) LOOP
    IF antigo->campo IS DISTINCT FROM novo->campo OR antigo->campo IS DISTINCT FROM amanha->campo
    THEN RAISE EXCEPTION 'Campo de gestao divergente: %',campo; END IF;
  END LOOP;
  IF NOT (antigo ? 'diagnostico' AND novo ? 'diagnostico' AND amanha ? 'diagnostico')
    OR jsonb_typeof(novo->'diagnostico')<>'object'
    OR jsonb_typeof(amanha->'diagnostico')<>'object'
  THEN RAISE EXCEPTION 'Diagnostico administrativo ausente'; END IF;
  IF jsonb_array_length(novo->'itens')>jsonb_array_length(antigo->'itens')
    OR jsonb_array_length(amanha->'itens')>jsonb_array_length(antigo->'itens')
  THEN RAISE EXCEPTION 'Novo conjunto maior que a v1'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(novo->'itens') n
    WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(antigo->'itens') v WHERE n=v)
  ) OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(amanha->'itens') n
    WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(antigo->'itens') v WHERE n=v)
  ) THEN RAISE EXCEPTION 'Novo conjunto nao corresponde a v1'; END IF;
  IF has_function_privilege('anon','public.bigmais_exp_producao_admin_operacional_v4(uuid,uuid,text)','EXECUTE')
    OR has_function_privilege('authenticated','public.bigmais_exp_producao_admin_operacional_v4(uuid,uuid,text)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.bigmais_exp_producao_admin_operacional_v4(uuid,uuid,text)','EXECUTE')
  THEN RAISE EXCEPTION 'Grants incorretos'; END IF;
  BEGIN
    PERFORM public.bigmais_exp_producao_admin_operacional_v4(adm,sess,'ontem');
    RAISE EXCEPTION 'Aceitou data nao operacional';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN
    PERFORM public.bigmais_exp_producao_admin_operacional_v4(adm,gen_random_uuid(),'hoje');
    RAISE EXCEPTION 'Aceitou sessao invalida';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  SELECT a.auth_id,s.id INTO delegado,delegado_sess
  FROM bigmais_exp.acessos_auth_exp a JOIN auth.sessions s ON s.user_id=a.auth_id
  WHERE a.ativo AND a.tipo_acesso='operacional' AND a.perfil='atendimento'
    AND (s.not_after IS NULL OR s.not_after>now())
  ORDER BY s.created_at DESC LIMIT 1;
  IF delegado IS NOT NULL THEN
    BEGIN
      PERFORM public.bigmais_exp_producao_admin_operacional_v4(delegado,delegado_sess,'hoje');
      RAISE EXCEPTION 'Perfil operacional recebeu acesso administrativo';
    EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  END IF;
  RAISE NOTICE 'Admin: v1 % itens, v4 hoje % itens, amanha % itens; designacoes % e habilitacoes % preservadas',
    jsonb_array_length(antigo->'itens'),jsonb_array_length(novo->'itens'),
    jsonb_array_length(amanha->'itens'),jsonb_array_length(novo->'designacoes'),
    jsonb_array_length(novo->'habilitacoes');
END $verifica_admin$;
