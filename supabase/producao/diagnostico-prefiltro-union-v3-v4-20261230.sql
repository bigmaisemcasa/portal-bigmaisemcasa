-- Somente leitura. Compara os conjuntos candidatos, não o resultado da RPC completa.
-- Nenhuma tabela, índice, função, grant ou designação é modificada.
WITH periodos AS (
  SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS dia
  UNION ALL
  SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1
), atual AS (
  SELECT periodo.dia, i.id
  FROM periodos periodo
  CROSS JOIN bigmais_exp.pedidos p
  JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id
  WHERE p.arquivo_id IS NULL
    AND (p.data_prevista=periodo.dia OR EXISTS (
      SELECT 1 FROM bigmais_exp.producao_designacao_itens di
      JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id
      WHERE di.item_id=i.id AND di.ativo
        AND d.finalizado_em IS NULL AND d.situacao IS DISTINCT FROM 'CANCELADA'
    ))
), alternativa AS (
  SELECT periodo.dia, i.id
  FROM periodos periodo
  JOIN bigmais_exp.pedidos p ON p.data_prevista=periodo.dia
  JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id
  WHERE p.arquivo_id IS NULL
  UNION
  SELECT periodo.dia, di.item_id
  FROM periodos periodo
  CROSS JOIN bigmais_exp.producao_designacao_itens di
  JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id
  JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id
  JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
  WHERE di.ativo AND d.finalizado_em IS NULL
    AND d.situacao IS DISTINCT FROM 'CANCELADA' AND p.arquivo_id IS NULL
), faltantes AS (
  SELECT dia,id FROM atual EXCEPT SELECT dia,id FROM alternativa
), adicionais AS (
  SELECT dia,id FROM alternativa EXCEPT SELECT dia,id FROM atual
)
SELECT periodo.dia,
  (SELECT count(*) FROM atual a WHERE a.dia=periodo.dia) AS atual,
  (SELECT count(*) FROM alternativa a WHERE a.dia=periodo.dia) AS alternativa,
  (SELECT count(*) FROM faltantes a WHERE a.dia=periodo.dia) AS ausentes,
  (SELECT count(*) FROM adicionais a WHERE a.dia=periodo.dia) AS adicionais
FROM periodos periodo ORDER BY periodo.dia;
