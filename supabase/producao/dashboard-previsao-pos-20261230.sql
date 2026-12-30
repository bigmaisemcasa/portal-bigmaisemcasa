-- Previsão de abertura: pagamento confirmado ou POS a receber, com elegibilidade operacional.
-- Preserva fechamento, critério fiscal, permissões e escopo.
SET LOCAL lock_timeout = '3s';
DO $patch$
DECLARE
  assinatura constant text := 'bigmais_exp.dashboard_previsao_diaria_v1(date,text)';
  f text;
  novo_def text;
  antigo constant text := $old$AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE')$old$;
  novo constant text := $new$AND p.status_origem IN ('PAGAMENTO AUTORIZADO','AGUARDANDO LIBERACAO','EM SEPARACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE')
      AND (p.status_origem=ANY(bigmais_exp.producao_status_elegiveis_v1())
        OR p.status_origem IN ('EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE'))
      AND EXISTS (
        SELECT 1 FROM bigmais_exp.pedidos_detalhes d
        WHERE d.pedido_pk=p.id AND (d.status_pagamento='PAGO'
          OR (d.forma_pagamento='POS' AND d.status_pagamento='AGUARDANDO_PAGAMENTO'))
      )$new$;
  acl_antes aclitem[];
  dono_antes oid;
  config_antes text[];
BEGIN
  SELECT pg_get_functiondef(p.oid),p.proacl,p.proowner,p.proconfig INTO f,acl_antes,dono_antes,config_antes
  FROM pg_proc p WHERE p.oid=to_regprocedure(assinatura);
  IF f IS NULL OR md5(f)<>'a5fab011284477904988a6eedc750c55' OR length(f)-length(replace(f,antigo,''))<>length(antigo) THEN
    RAISE EXCEPTION 'Definição da previsão divergente';
  END IF;
  novo_def:=replace(f,antigo,novo);
  IF md5(novo_def)<>'94a112f78798067a73746cf121008d43' THEN RAISE EXCEPTION 'Definição candidata divergente'; END IF;
  EXECUTE novo_def;
  IF EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(assinatura)
    AND (p.proacl IS DISTINCT FROM acl_antes OR p.proowner IS DISTINCT FROM dono_antes
      OR p.proconfig IS DISTINCT FROM config_antes OR NOT p.prosecdef OR p.provolatile<>'s'))
    OR has_function_privilege('anon',assinatura,'EXECUTE')
  THEN RAISE EXCEPTION 'Contrato de segurança divergente'; END IF;
END $patch$;
