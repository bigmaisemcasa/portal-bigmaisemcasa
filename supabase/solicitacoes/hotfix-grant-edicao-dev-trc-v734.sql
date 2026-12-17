-- Hotfix 17/12/2026: restabelece a permissão de EXECUTE de uma RPC usada pelo editor DEV/TRC.
-- A função pública bigmais_exp_editar_solicitacao_dev813 (SECURITY INVOKER)
-- delega gravações à bigmais_exp_editar_dev_trc (SECURITY DEFINER).
-- Sem EXECUTE para authenticated, a chamada falha com SQLSTATE 42501,
-- mesmo que a conta tenha a ação editar_dev_trc para sua loja.
--
-- Não ampliar a anon/PUBLIC, nem retirar as verificações internas da função
-- (auth.uid(), acesso/loja, status em andamento, revisão, estorno, validações).
REVOKE EXECUTE ON FUNCTION public.bigmais_exp_editar_dev_trc(text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_editar_dev_trc(text,text,jsonb) TO authenticated;

-- Conferência: authenticated=true; anon=false; PUBLIC=false; outras RPCs inalteradas.
SELECT has_function_privilege('authenticated',
         'public.bigmais_exp_editar_dev_trc(text,text,jsonb)', 'EXECUTE') AS autenticados_podem_chamar,
       has_function_privilege('anon',
         'public.bigmais_exp_editar_dev_trc(text,text,jsonb)', 'EXECUTE') AS anon_pode_chamar;
