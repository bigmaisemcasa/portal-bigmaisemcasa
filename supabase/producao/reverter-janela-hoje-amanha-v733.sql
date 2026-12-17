-- Plano de reversão v7.3.3: apenas a janela de leitura, sem tocar dados.
-- Usar somente se a implantação da proposta tiver sido confirmada e exigir retorno.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
DO $reverter$
DECLARE fn text; f text; antiga text; nova text; n int;
BEGIN
 FOR fn IN SELECT x FROM (VALUES
  ('public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)'),
  ('public.bigmais_exp_producao_departamentos_v1(uuid,uuid,text,jsonb)')
 ) v(x)
 LOOP
  SELECT pg_get_functiondef(to_regprocedure(fn)) INTO f;
  antiga:=$x$  WITH itens_relevantes AS MATERIALIZED (
   SELECT i.* FROM bigmais_exp.pedidos_itens i
   JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
   WHERE p.arquivo_id IS NULL
   AND (
     p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date
                          AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1
     OR EXISTS(
       SELECT 1 FROM bigmais_exp.producao_designacao_itens dx
       WHERE dx.item_id=i.id AND dx.ativo
     )
   )
  ), base AS ($x$;
  nova:=$x$  WITH base AS ($x$;
  IF f IS NULL THEN RAISE EXCEPTION 'Função ausente: %',fn;END IF;
  n:=(length(f)-length(replace(f,antiga,'')))/length(antiga);
  IF n<>1 THEN RAISE EXCEPTION 'Prefiltro não corresponde ao implantado (%): %',n,fn;END IF;
  f:=replace(f,antiga,nova);
  antiga:=$x$FROM itens_relevantes i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk$x$;
  nova:=$x$FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk$x$;
  n:=(length(f)-length(replace(f,antiga,'')))/length(antiga);
  IF n<>1 THEN RAISE EXCEPTION 'Origem divergiu (%): %',n,fn;END IF;
  f:=replace(f,antiga,nova);
  antiga:=$x$(p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date AND (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1 OR di.item_id IS NOT NULL)$x$;
  nova:=$x$p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1 AND (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1$x$;
  n:=(length(f)-length(replace(f,antiga,'')))/length(antiga);
  IF n<>1 THEN RAISE EXCEPTION 'Janela divergiu (%): %',n,fn;END IF;
  f:=replace(f,antiga,nova);
  IF fn='public.bigmais_exp_producao_departamentos_v1(uuid,uuid,text,jsonb)' THEN
   antiga:=$x$SELECT * FROM pedidos_diag WHERE data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1$x$;
   nova:=$x$SELECT * FROM pedidos_diag WHERE data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date-1 AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1$x$;
   n:=(length(f)-length(replace(f,antiga,'')))/length(antiga);
   IF n<>1 THEN RAISE EXCEPTION 'Diagnóstico divergiu (%)',n;END IF;
   f:=replace(f,antiga,nova);
  END IF;
  EXECUTE f;
 END LOOP;
 fn:='bigmais_exp.producao_itens_internos_v2(bigmais_exp.acessos_auth_exp)';
 SELECT pg_get_functiondef(to_regprocedure(fn)) INTO f;
 antiga:=$x$  WITH itens_relevantes AS MATERIALIZED (
   SELECT i.* FROM bigmais_exp.pedidos_itens i
   JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
   WHERE p.arquivo_id IS NULL
   AND (
      p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date
                          AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1
      OR EXISTS (
        SELECT 1 FROM bigmais_exp.producao_designacao_itens dx WHERE dx.item_id=i.id AND dx.ativo
      )
   )
  ), base AS ($x$;
 nova:=$x$  WITH pedidos_relevantes AS MATERIALIZED (
   SELECT p.id FROM bigmais_exp.pedidos p
   WHERE p.arquivo_id IS NULL AND (
     p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date-2
                         AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+2
     OR EXISTS(
       SELECT 1 FROM bigmais_exp.pedidos_itens pi
       JOIN bigmais_exp.producao_designacao_itens dx ON dx.item_id=pi.id
       WHERE pi.pedido_pk=p.id
     )
   )
  ), itens_relevantes AS MATERIALIZED (
   SELECT i.* FROM bigmais_exp.pedidos_itens i
   JOIN pedidos_relevantes pr ON pr.id=i.pedido_pk
  ), base AS ($x$;
 IF f IS NULL THEN RAISE EXCEPTION 'Função interna ausente';END IF;
 n:=(length(f)-length(replace(f,antiga,'')))/length(antiga);
 IF n<>1 THEN RAISE EXCEPTION 'Contrato de reversão interno não coincide (%)',n;END IF;
 EXECUTE replace(f,antiga,nova);
END $reverter$;
COMMIT;
