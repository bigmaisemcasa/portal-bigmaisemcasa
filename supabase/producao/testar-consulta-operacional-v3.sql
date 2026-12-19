-- Validação agregada, somente leitura, para a v3 já instalada ou dentro da transação de homologação.
-- O teste utiliza sessões já existentes e não imprime usuário, senha, token, identificadores ou pedidos.
DO $teste_sombra$
DECLARE
  a_auth uuid; a_session uuid; d_auth uuid; d_session uuid;
  v2 jsonb; v3 jsonb; mapa jsonb; d2 jsonb; d3 jsonb;
  antes int; depois int; incorretos int;
BEGIN
  SELECT a.auth_id,s.id INTO a_auth,a_session
  FROM bigmais_exp.acessos_auth_exp a JOIN auth.sessions s ON s.user_id=a.auth_id
  WHERE a.ativo AND a.perfil='admin' AND a.tipo_acesso='admin'
    AND 'gerenciar_usuarios'=ANY(a.acoes)
    AND (s.not_after IS NULL OR s.not_after>now())
  ORDER BY s.created_at DESC LIMIT 1;
  IF a_auth IS NULL THEN RAISE EXCEPTION 'Sem sessão Admin de teste; a homologação não pode prosseguir'; END IF;

  v2:=public.bigmais_exp_producao_consulta_v2(a_auth,a_session,'departamentos');
  v3:=public.bigmais_exp_producao_consulta_operacional_v3(a_auth,a_session,'departamentos','hoje');
  mapa:=public.bigmais_exp_producao_consulta_operacional_v3(a_auth,a_session,'mapas','amanha');
  IF v3->>'modo'<>'DEPARTAMENTOS' OR mapa->>'area'<>'mapas'
    OR v2->>'revisao' IS DISTINCT FROM v3->>'revisao'
  THEN RAISE EXCEPTION 'Contrato da nova consulta divergente'; END IF;

  antes:=jsonb_array_length(v2->'itens'); depois:=jsonb_array_length(v3->'itens');
  IF depois>antes THEN RAISE EXCEPTION 'v3 aumentou o volume: % para %',antes,depois; END IF;
  SELECT count(*) INTO incorretos
  FROM jsonb_array_elements(v3->'itens') j
  LEFT JOIN bigmais_exp.producao_designacoes d ON d.id=NULLIF(j->>'designacao_id','')::bigint
  WHERE j->>'data_prevista' <> (now() AT TIME ZONE 'America/Sao_Paulo')::date::text
  AND (j->>'designacao_id' IS NULL OR d.finalizado_em IS NOT NULL
    OR d.situacao='CANCELADA' OR d.id IS NULL);
  IF incorretos<>0 THEN RAISE EXCEPTION 'Itens antigos indevidos: %',incorretos; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v3->'itens') n
    WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v2->'itens') l WHERE n->>'item_id'=l->>'item_id'))
  THEN RAISE EXCEPTION 'v3 retornou item fora do conjunto legado'; END IF;

  SELECT a.auth_id,s.id INTO d_auth,d_session
  FROM bigmais_exp.acessos_auth_exp a JOIN auth.sessions s ON s.user_id=a.auth_id
  WHERE a.ativo AND a.tipo_acesso='operacional' AND a.perfil='atendimento'
    AND 'consultar_separacao_producao'=ANY(a.acoes)
    AND (s.not_after IS NULL OR s.not_after>now())
  ORDER BY s.created_at DESC LIMIT 1;
  IF d_auth IS NULL THEN RAISE EXCEPTION 'Sem sessão delegada de teste'; END IF;
  d2:=public.bigmais_exp_producao_consulta_v2(d_auth,d_session,'departamentos');
  d3:=public.bigmais_exp_producao_consulta_operacional_v3(d_auth,d_session,'departamentos','hoje');
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(d3->'itens') n
      WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(d2->'itens') v
          WHERE n->>'item_id'=v->>'item_id' AND n->>'loja_id'=v->>'loja_id'))
  THEN RAISE EXCEPTION 'Consulta delegada ultrapassou limite por loja'; END IF;
  IF has_function_privilege('anon','public.bigmais_exp_producao_consulta_operacional_v3(uuid,uuid,text,text)','EXECUTE')
     OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_operacional_v3(uuid,uuid,text,text)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.bigmais_exp_producao_consulta_operacional_v3(uuid,uuid,text,text)','EXECUTE')
  THEN RAISE EXCEPTION 'Permissões inseguras'; END IF;
  BEGIN
    PERFORM public.bigmais_exp_producao_consulta_operacional_v3(a_auth,a_session,'designacoes','hoje');
    RAISE EXCEPTION 'Histórico indevidamente admitido';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.bigmais_exp_producao_consulta_operacional_v3(a_auth,a_session,'departamentos','ontem');
    RAISE EXCEPTION 'Ontem indevidamente admitido';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  RAISE NOTICE 'Somente contagens: versão atual=% itens; v3 Hoje=% itens; mapa Amanhã=% itens; delegada=%',
    antes,depois,jsonb_array_length(mapa->'itens'),jsonb_array_length(d3->'itens');
END $teste_sombra$;
