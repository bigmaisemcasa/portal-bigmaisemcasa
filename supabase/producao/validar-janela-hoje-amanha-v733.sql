-- Teste transacional de leitura, para executar DEPOIS do patch e ANTES do ROLLBACK.
-- Utiliza um administrador já autenticado sem criar/alterar pedidos ou designações.
-- Não usar isoladamente se a migração proposta ainda não foi aplicada à transação.
DO $verifica$
DECLARE resultado jsonb; gerenciada jsonb; delegada jsonb;
        acesso bigmais_exp.acessos_auth_exp%ROWTYPE;
        sid uuid; v_ids integer; v_fora integer; v_designados integer;
BEGIN
 SELECT a.* INTO acesso FROM bigmais_exp.acessos_auth_exp a
 WHERE a.perfil='admin' AND a.ativo AND 'gerenciar_usuarios'=ANY(a.acoes) LIMIT 1;
 IF acesso.auth_id IS NULL THEN RAISE EXCEPTION 'Sem perfil administrador de teste'; END IF;

 SELECT bigmais_exp.producao_itens_internos_v2(acesso) INTO resultado;
 v_ids:=jsonb_array_length(resultado->'itens');
 SELECT count(*) INTO v_fora FROM jsonb_array_elements(resultado->'itens') j
 WHERE j->>'designacao_id' IS NULL
 AND j->>'data_prevista' NOT IN (
    (now() AT TIME ZONE 'America/Sao_Paulo')::date::text,
    ((now() AT TIME ZONE 'America/Sao_Paulo')::date+1)::text);
 IF v_fora<>0 OR v_ids=0 THEN
   RAISE EXCEPTION 'Consulta interna falhou: itens=%, fora_sem_designacao=%',v_ids,v_fora;
 END IF;
 SELECT count(*) INTO v_designados FROM jsonb_array_elements(resultado->'itens') j
 WHERE j->>'designacao_id' IS NOT NULL
 AND j->>'data_prevista' NOT IN (
    (now() AT TIME ZONE 'America/Sao_Paulo')::date::text,
    ((now() AT TIME ZONE 'America/Sao_Paulo')::date+1)::text);

 SELECT s.id INTO sid FROM auth.sessions s WHERE s.user_id=acesso.auth_id
 AND (s.not_after IS NULL OR s.not_after>now()) ORDER BY s.created_at DESC LIMIT 1;
 IF sid IS NULL THEN RAISE EXCEPTION 'Sem sessão administrativa válida para teste';END IF;

 SELECT public.bigmais_exp_producao_consulta_v2(acesso.auth_id,sid,'departamentos') INTO delegada;
 SELECT public.bigmais_exp_producao_departamentos_v1(acesso.auth_id,sid,'listar','{}'::jsonb) INTO gerenciada;
 IF delegada->>'modo'<>'DEPARTAMENTOS' OR gerenciada->>'modo'<>'DEPARTAMENTOS' THEN
   RAISE EXCEPTION 'Resposta de consulta inválida';
 END IF;
 SELECT count(*) INTO v_fora FROM jsonb_array_elements(gerenciada->'itens') j
 WHERE j->>'designacao_id' IS NULL
 AND j->>'data_prevista' NOT IN (
    (now() AT TIME ZONE 'America/Sao_Paulo')::date::text,
    ((now() AT TIME ZONE 'America/Sao_Paulo')::date+1)::text);
 IF v_fora<>0 THEN RAISE EXCEPTION 'Consulta administrativa incluiu % itens antigos não designados',v_fora;END IF;
 SELECT count(*) INTO v_fora FROM jsonb_array_elements(delegada->'itens') j
 WHERE j->>'designacao_id' IS NULL
 AND j->>'data_prevista' NOT IN (
    (now() AT TIME ZONE 'America/Sao_Paulo')::date::text,
    ((now() AT TIME ZONE 'America/Sao_Paulo')::date+1)::text);
 IF v_fora<>0 THEN RAISE EXCEPTION 'Consulta por área incluiu % itens antigos não designados',v_fora;END IF;
 IF jsonb_array_length(gerenciada->'designacoes')<1 THEN
   RAISE EXCEPTION 'Histórico das designações não disponível';
 END IF;
 RAISE NOTICE 'Validação passou: internos=%, designados_fora_da_janela=%, por_area=%, administrativos=%, designacoes_historicas=%',
   v_ids,v_designados,jsonb_array_length(delegada->'itens'),jsonb_array_length(gerenciada->'itens'),jsonb_array_length(gerenciada->'designacoes');
END $verifica$;
