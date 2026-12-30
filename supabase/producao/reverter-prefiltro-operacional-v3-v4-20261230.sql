-- Reversão somente se ambas as funções ainda tiverem a definição homologada.
-- Conserva ACL, proprietário e contrato; não altera dados.
SET LOCAL lock_timeout = '3s';
DO $reverter$
DECLARE f record; original text; restaurado text; antigo text;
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
    ('public.bigmais_exp_producao_consulta_operacional_v3(uuid,uuid,text,text)','c9d97d81df66fdbeb430b701bb527ec0','be2f8c403c3ea9d2dd5b5b25f37c7576','antiga'),
    ('public.bigmais_exp_producao_admin_operacional_v4(uuid,uuid,text)','d5ecb0bbad4fb292017a714337e555f7','c63c7264cd59ffa37b4df9e66e78aa7a','hist')
  ) v(assinatura,hash_novo,hash_antigo,alias_historico)
  LOOP
    SELECT pg_get_functiondef(to_regprocedure(f.assinatura)) INTO original;
    IF original IS NULL OR md5(original)<>f.hash_novo THEN
      RAISE EXCEPTION 'Definição mudou; reavaliar reversão: %', f.assinatura;
    END IF;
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
  ), base AS ($antigo$,'ALIAS_HIST',f.alias_historico);
    restaurado := replace(original,prefiltro,antigo);
    IF md5(restaurado)<>f.hash_antigo THEN
      RAISE EXCEPTION 'Reversão não corresponde à definição original';
    END IF;
    EXECUTE restaurado;
    IF md5(pg_get_functiondef(to_regprocedure(f.assinatura)))<>f.hash_antigo THEN
      RAISE EXCEPTION 'Hash restaurado divergente';
    END IF;
  END LOOP;
END $reverter$;
