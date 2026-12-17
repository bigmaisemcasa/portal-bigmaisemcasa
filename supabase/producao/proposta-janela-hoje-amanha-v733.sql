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
  antiga:=$x$p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date-2
                         AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+2$x$;
  nova:=$x$p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date
                         AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1$x$;
  IF origem IS NULL THEN RAISE EXCEPTION 'Contrato ausente: %',fn;END IF;
  ocorrencias:=(length(origem)-length(replace(origem,antiga,'')))/length(antiga);
  IF ocorrencias<>1 OR strpos(origem,'JOIN bigmais_exp.producao_designacao_itens dx ON dx.item_id=pi.id')=0
  THEN RAISE EXCEPTION 'Contrato interno divergente; não aplicar (%).',ocorrencias;END IF;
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
COMMIT;
