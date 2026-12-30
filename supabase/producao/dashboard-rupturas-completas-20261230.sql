-- Mantém a API v2 compatível com abas antigas. Uma única implementação compartilhada.
SET LOCAL lock_timeout = '3s';
DO $patch$
DECLARE
  assinatura constant text := 'bigmais_exp.dashboard_rupturas_v2(date,date,text)';
  f text;
  novo text;
  acl_antes aclitem[];
  dono_antes oid;
  config_antes text[];
  filtro constant text := 'jsonb_agg(to_jsonb(r) ORDER BY posicao) FILTER(WHERE posicao<=10) itens';
BEGIN
  SELECT pg_get_functiondef(p.oid),p.proacl,p.proowner,p.proconfig
    INTO f,acl_antes,dono_antes,config_antes
  FROM pg_proc p WHERE p.oid=to_regprocedure(assinatura);
  IF f IS NULL OR md5(f)<>'42a01e3a01879c3ccf0a174c0b8d260e' OR
    length(f)-length(replace(f,filtro,''))<>length(filtro) OR
    to_regprocedure('bigmais_exp.dashboard_rupturas_v3(date,date,text,boolean)') IS NOT NULL OR
    to_regprocedure('public.bigmais_exp_dashboard_rupturas_v3(date,date,text)') IS NOT NULL
  THEN RAISE EXCEPTION 'Definição do relatório divergente'; END IF;
  novo:=replace(f,'bigmais_exp.dashboard_rupturas_v2(p_inicio date, p_fim date, p_loja text)',
    'bigmais_exp.dashboard_rupturas_v3(p_inicio date, p_fim date, p_loja text, p_completo boolean)');
  novo:=replace(novo,filtro,'jsonb_agg(to_jsonb(r) ORDER BY posicao) FILTER(WHERE p_completo OR posicao<=10) itens');
  IF novo=f OR position('p_completo boolean' in novo)=0 THEN RAISE EXCEPTION 'Assinatura divergente'; END IF;
  EXECUTE novo;
  REVOKE ALL ON FUNCTION bigmais_exp.dashboard_rupturas_v3(date,date,text,boolean) FROM PUBLIC,anon,authenticated;
  GRANT EXECUTE ON FUNCTION bigmais_exp.dashboard_rupturas_v3(date,date,text,boolean) TO authenticated;
  EXECUTE $v2$CREATE OR REPLACE FUNCTION bigmais_exp.dashboard_rupturas_v2(p_inicio date,p_fim date,p_loja text)
    RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $body$
    BEGIN
      RETURN bigmais_exp.dashboard_rupturas_v3(p_inicio,p_fim,p_loja,false);
    END $body$$v2$;
  IF EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(assinatura)
    AND (p.proacl IS DISTINCT FROM acl_antes OR p.proowner IS DISTINCT FROM dono_antes
      OR p.proconfig IS DISTINCT FROM config_antes OR NOT p.prosecdef OR p.provolatile<>'s'))
  THEN RAISE EXCEPTION 'Contrato v2 alterado'; END IF;
END $patch$;
CREATE FUNCTION public.bigmais_exp_dashboard_rupturas_v3(p_inicio date,p_fim date,p_loja text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT bigmais_exp.dashboard_rupturas_v3(p_inicio,p_fim,p_loja,true);
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_dashboard_rupturas_v3(date,date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_dashboard_rupturas_v3(date,date,text) TO authenticated;
DO $seguranca$
BEGIN
 IF has_function_privilege('anon','public.bigmais_exp_dashboard_rupturas_v3(date,date,text)','EXECUTE')
 OR has_function_privilege('anon','bigmais_exp.dashboard_rupturas_v3(date,date,text,boolean)','EXECUTE')
 THEN RAISE EXCEPTION 'Permissão anônima indevida'; END IF;
END $seguranca$;
