-- Proposta v7.3.x: limitar somente as consultas operacionais da Produção.
-- Não altera pedidos, designações, saldos, sugestões, importação, solicitações ou coletor.
-- Itens vinculados a designações continuam consultáveis mesmo fora da janela.
-- A janela civil usa America/Sao_Paulo (hoje e amanhã).
-- Revisar hashes/contratos da produção antes de aplicar; este arquivo não é autoexecutado.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';

DO $ajuste$
DECLARE
  origem text;
  atualizada text;
  antiga text;
  nova text;
  ocorrencias integer;
  fn text;
BEGIN
  -- 1) Consulta interna usada por mutações e outras rotinas protegidas.
  fn:='bigmais_exp.producao_itens_internos_v2(bigmais_exp.acessos_auth_exp)';
  SELECT pg_get_functiondef(to_regprocedure(fn)) INTO origem;
  -- Filtrar pelo ITEM para não puxar todos os itens de pedidos históricos
  -- que possuem apenas um item designado.
  antiga:=$x$  WITH pedidos_relevantes AS MATERIALIZED (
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
  nova:=$x$  WITH itens_relevantes AS MATERIALIZED (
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
  IF origem IS NULL THEN RAISE EXCEPTION 'Contrato ausente: %',fn;END IF;
  ocorrencias:=(length(origem)-length(replace(origem,antiga,'')))/length(antiga);
  IF ocorrencias<>1 THEN
     RAISE EXCEPTION 'Contrato interno divergente; não aplicar (%).',ocorrencias;
  END IF;
  EXECUTE replace(origem,antiga,nova);

  -- 2) Consulta com permissões por área. A composição do histórico segue igual.
  fn:='public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)';
  SELECT pg_get_functiondef(to_regprocedure(fn)) INTO origem;
  antiga:=$x$p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1 AND (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1$x$;
  nova:=$x$(p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date AND (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1 OR di.item_id IS NOT NULL)$x$;
  IF origem IS NULL OR strpos(origem,'LEFT JOIN bigmais_exp.producao_designacao_itens di ON di.item_id=i.id AND di.ativo')=0
  THEN RAISE EXCEPTION 'Contrato de consulta por área divergente.';END IF;
  ocorrencias:=(length(origem)-length(replace(origem,antiga,'')))/length(antiga);
  IF ocorrencias<>1 THEN RAISE EXCEPTION 'Janela de consulta por área alterada (%).',ocorrencias;END IF;
  EXECUTE replace(origem,antiga,nova);

  -- 3) Consulta administrativa. Mantém o histórico completo das designações e diagnósticos.
  fn:='public.bigmais_exp_producao_departamentos_v1(uuid,uuid,text,jsonb)';
  SELECT pg_get_functiondef(to_regprocedure(fn)) INTO origem;
  IF origem IS NULL OR strpos(origem,'LEFT JOIN bigmais_exp.producao_designacao_itens di ON di.item_id=i.id AND di.ativo')=0
  THEN RAISE EXCEPTION 'Contrato administrativo divergente.';END IF;
  ocorrencias:=(length(origem)-length(replace(origem,antiga,'')))/length(antiga);
  IF ocorrencias<>1 THEN RAISE EXCEPTION 'Janela administrativa alterada (%).',ocorrencias;END IF;
  atualizada:=replace(origem,antiga,nova);

  -- O resumo agregado de elegibilidade também passa a refletir hoje e amanhã.
  antiga:=$x$SELECT * FROM pedidos_diag WHERE data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date-1 AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1$x$;
  nova:=$x$SELECT * FROM pedidos_diag WHERE data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1$x$;
  ocorrencias:=(length(atualizada)-length(replace(atualizada,antiga,'')))/length(antiga);
  IF ocorrencias<>1 THEN RAISE EXCEPTION 'Contrato de diagnóstico divergente (%).',ocorrencias;END IF;
  EXECUTE replace(atualizada,antiga,nova);
END $ajuste$;

-- Pré-filtrar no banco antes de calcular as expressões caras da projeção.
-- A projeção original e as verificações por loja/perfil permanecem intactas.
DO $prefiltro$
DECLARE f text; fn text; antiga text; nova text; ocorrencias int;
BEGIN
 FOR fn IN SELECT x FROM (VALUES
  ('public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)'),
  ('public.bigmais_exp_producao_departamentos_v1(uuid,uuid,text,jsonb)')
 ) fns(x)
 LOOP
  SELECT pg_get_functiondef(to_regprocedure(fn)) INTO f;
  IF f IS NULL THEN RAISE EXCEPTION 'Contrato não encontrado: %',fn;END IF;
  antiga:=$q$  WITH base AS ($q$;
  nova:=$q$  WITH itens_relevantes AS MATERIALIZED (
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
  ), base AS ($q$;
  ocorrencias:=(length(f)-length(replace(f,antiga,'')))/length(antiga);
  IF ocorrencias<>1 THEN RAISE EXCEPTION 'CTE de % mudou (% vezes)',fn,ocorrencias;END IF;
  f:=replace(f,antiga,nova);
  antiga:=$q$FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk$q$;
  nova:=$q$FROM itens_relevantes i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk$q$;
  ocorrencias:=(length(f)-length(replace(f,antiga,'')))/length(antiga);
  IF ocorrencias<>1 THEN RAISE EXCEPTION 'Origem de % mudou (% vezes)',fn,ocorrencias;END IF;
  EXECUTE replace(f,antiga,nova);
 END LOOP;
END $prefiltro$;

COMMIT;
