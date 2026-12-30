-- Altera somente o CTE de seleção; conserva assinatura, proprietário, ACL,
-- SECURITY DEFINER, search_path, timeout, autorização e projeção.
-- A migração é atômica: qualquer divergência de contrato aborta as duas alterações.
SET LOCAL lock_timeout = '3s';
DO $otimizar$
DECLARE
  f record;
  caso record;
  amostras jsonb;
  anterior jsonb;
  posterior jsonb;
  original text;
  novo text;
  antigo text;
  alias_historico text;
  total integer;
  hash_atual text;
  acl_antes aclitem[];
  config_antes text[];
  prefiltro constant text := $novo$WITH ids_relevantes AS MATERIALIZED (
   SELECT i.id
   FROM bigmais_exp.pedidos p
   JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id
   WHERE p.arquivo_id IS NULL
     AND p.data_prevista = ((now() AT TIME ZONE 'America/Sao_Paulo')::date
                            + CASE WHEN p_periodo='amanha' THEN 1 ELSE 0 END)
   UNION
   SELECT di.item_id
   FROM bigmais_exp.producao_designacao_itens di
   JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id
   JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id
   JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
   WHERE di.ativo AND d.finalizado_em IS NULL
     AND d.situacao IS DISTINCT FROM 'CANCELADA'
     AND p.arquivo_id IS NULL
  ), itens_relevantes AS MATERIALIZED (
   SELECT i.* FROM ids_relevantes ids
   JOIN bigmais_exp.pedidos_itens i ON i.id=ids.id
  ), base AS ($novo$;
BEGIN
  FOR f IN SELECT * FROM (VALUES
    ('public.bigmais_exp_producao_consulta_operacional_v3(uuid,uuid,text,text)', 'be2f8c403c3ea9d2dd5b5b25f37c7576', 'antiga', false),
    ('public.bigmais_exp_producao_admin_operacional_v4(uuid,uuid,text)', 'c63c7264cd59ffa37b4df9e66e78aa7a', 'hist', true)
  ) v(assinatura,hash_esperado,alias_historico,admin)
  LOOP
    SELECT pg_get_functiondef(p.oid), p.proacl, p.proconfig
      INTO original, acl_antes, config_antes
    FROM pg_proc p WHERE p.oid=to_regprocedure(f.assinatura);
    IF original IS NULL OR md5(original)<>f.hash_esperado THEN
      RAISE EXCEPTION 'Definição divergente: %', f.assinatura;
    END IF;
    alias_historico := f.alias_historico;
    antigo := replace($antigo$WITH itens_relevantes AS MATERIALIZED (
   SELECT i.* FROM bigmais_exp.pedidos_itens i
   JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
   WHERE p.arquivo_id IS NULL
   AND (
     p.data_prevista = ((now() AT TIME ZONE 'America/Sao_Paulo')::date
                          + CASE WHEN p_periodo='amanha' THEN 1 ELSE 0 END)
     OR EXISTS(
       SELECT 1 FROM bigmais_exp.producao_designacao_itens dx
       JOIN bigmais_exp.producao_designacoes ALIAS_HIST ON ALIAS_HIST.id=dx.designacao_id
       WHERE dx.item_id=i.id AND dx.ativo
         AND ALIAS_HIST.finalizado_em IS NULL
         AND ALIAS_HIST.situacao IS DISTINCT FROM 'CANCELADA'
     )
   )
  ), base AS ($antigo$, 'ALIAS_HIST', alias_historico);
    IF (length(original)-length(replace(original,antigo,'')))<>length(antigo) THEN
      RAISE EXCEPTION 'Âncora SQL não é única: %',f.assinatura;
    END IF;
    novo := replace(original,antigo,prefiltro);
    amostras := '[]'::jsonb;
    total := 0;
    -- Uma sessão vigente por combinação de perfil/escopo/ações, sem retornar identidades.
    FOR caso IN
      WITH sessoes AS (
        SELECT DISTINCT ON (a.perfil,a.tipo_acesso,a.loja_id,a.lojas_adicionais,a.acoes)
          a.auth_id,s.id sessao,a.perfil,a.tipo_acesso,a.acoes
        FROM bigmais_exp.acessos_auth_exp a JOIN auth.sessions s ON s.user_id=a.auth_id
        WHERE a.ativo AND (s.not_after IS NULL OR s.not_after>now())
          AND ((f.admin AND a.perfil='admin' AND a.tipo_acesso='admin' AND 'gerenciar_usuarios'=ANY(a.acoes))
            OR (NOT f.admin AND a.tipo_acesso='operacional' AND a.perfil IN ('atendimento','financeiro')
               AND NOT ('gerenciar_usuarios'=ANY(a.acoes))
               AND ('consultar_separacao_producao'=ANY(a.acoes) OR 'emitir_mapas_producao'=ANY(a.acoes))))
        ORDER BY a.perfil,a.tipo_acesso,a.loja_id,a.lojas_adicionais,a.acoes,s.created_at DESC
        LIMIT 6
      )
      SELECT s.auth_id,s.sessao,area,periodo FROM sessoes s
      CROSS JOIN unnest(ARRAY['hoje','amanha']) periodo
      CROSS JOIN unnest(CASE WHEN f.admin THEN ARRAY['admin'] ELSE ARRAY['departamentos','mapas'] END) area
      WHERE f.admin OR (area='departamentos' AND 'consultar_separacao_producao'=ANY(s.acoes))
        OR (area='mapas' AND 'emitir_mapas_producao'=ANY(s.acoes))
    LOOP
      IF f.admin THEN
        anterior := public.bigmais_exp_producao_admin_operacional_v4(caso.auth_id,caso.sessao,caso.periodo);
      ELSE
        anterior := public.bigmais_exp_producao_consulta_operacional_v3(caso.auth_id,caso.sessao,caso.area,caso.periodo);
      END IF;
      amostras := amostras || jsonb_build_array(jsonb_build_object(
        'auth',caso.auth_id,'sessao',caso.sessao,'area',caso.area,'periodo',caso.periodo,'resposta',anterior));
      total := total+1;
    END LOOP;
    IF total<2 THEN RAISE EXCEPTION 'Sem amostras autorizadas suficientes: %',f.assinatura; END IF;
    EXECUTE novo;
    FOR caso IN SELECT value AS v FROM jsonb_array_elements(amostras)
    LOOP
      anterior := caso.v->'resposta';
      IF f.admin THEN
        posterior := public.bigmais_exp_producao_admin_operacional_v4((caso.v->>'auth')::uuid,(caso.v->>'sessao')::uuid,caso.v->>'periodo');
      ELSE
        posterior := public.bigmais_exp_producao_consulta_operacional_v3((caso.v->>'auth')::uuid,(caso.v->>'sessao')::uuid,caso.v->>'area',caso.v->>'periodo');
      END IF;
      -- Comparação estrita, inclusive ordem dos arrays, metadados e diagnósticos.
      IF anterior IS DISTINCT FROM posterior THEN
        RAISE EXCEPTION 'Resposta JSON divergente: % / % / %',f.assinatura,caso.v->>'area',caso.v->>'periodo';
      END IF;
    END LOOP;
    IF EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(f.assinatura)
      AND (p.proacl IS DISTINCT FROM acl_antes OR p.proconfig IS DISTINCT FROM config_antes OR NOT p.prosecdef))
      OR has_function_privilege('anon',f.assinatura,'EXECUTE')
      OR has_function_privilege('authenticated',f.assinatura,'EXECUTE')
      OR NOT has_function_privilege('service_role',f.assinatura,'EXECUTE')
    THEN RAISE EXCEPTION 'Permissões/configuração divergentes: %',f.assinatura; END IF;
    RAISE NOTICE 'Contrato validado: %, % respostas idênticas',f.assinatura,total;
  END LOOP;
END $otimizar$;
