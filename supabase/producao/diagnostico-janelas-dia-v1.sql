-- Diagnóstico somente leitura para Produção. Não altera pedidos, designações ou permissões.
-- Executar manualmente com acesso administrativo após importação de pedidos de um dia
-- que tenha operação. Sem dados de hoje e amanhã, não há como medir redução real.
-- Fuso operacional: America/Sao_Paulo.
-- O predicado deve continuar preservando itens que pertencem a designações ativas.
WITH contexto AS (
  SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS hoje
),
base AS (
  SELECT p.id AS pedido_pk, p.data_prevista, i.id AS item_id,
    EXISTS (
      SELECT 1 FROM bigmais_exp.producao_designacao_itens di
      WHERE di.item_id = i.id AND di.ativo
    ) AS designado_ativo
  FROM bigmais_exp.pedidos p
  JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk = p.id
  WHERE p.arquivo_id IS NULL
)
SELECT c.hoje,
  COUNT(DISTINCT pedido_pk) FILTER (WHERE data_prevista=c.hoje) AS pedidos_hoje,
  COUNT(DISTINCT pedido_pk) FILTER (WHERE data_prevista=c.hoje+1) AS pedidos_amanha,
  COUNT(item_id) FILTER (WHERE data_prevista=c.hoje) AS itens_comerciais_hoje,
  COUNT(item_id) FILTER (WHERE data_prevista=c.hoje+1) AS itens_comerciais_amanha,
  COUNT(item_id) FILTER (
    WHERE (data_prevista IS DISTINCT FROM c.hoje)
      AND (data_prevista IS DISTINCT FROM c.hoje+1)
      AND designado_ativo
  ) AS itens_designados_fora_janela,
  COUNT(item_id) FILTER (
    WHERE data_prevista BETWEEN c.hoje AND c.hoje+1 OR designado_ativo
  ) AS itens_janela_atual_mais_designados,
  COUNT(item_id) FILTER (
    WHERE data_prevista=c.hoje OR designado_ativo
  ) AS itens_projetados_hoje_mais_designados,
  COUNT(item_id) FILTER (
    WHERE data_prevista=c.hoje+1 OR designado_ativo
  ) AS itens_projetados_amanha_mais_designados
FROM base CROSS JOIN contexto c
GROUP BY c.hoje;

-- Confirmar índices utilizados na seleção por previsão, loja e itens designados.
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname='bigmais_exp'
  AND tablename IN ('pedidos','pedidos_itens','producao_designacao_itens')
  AND (indexdef ILIKE '%data_prevista%' OR indexdef ILIKE '%pedido_pk%'
       OR indexdef ILIKE '%item_id%')
ORDER BY tablename, indexname;
