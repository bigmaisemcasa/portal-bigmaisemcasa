-- Reversão pontual, sem excluir registros.
DO $migracao$
DECLARE v_def text;
BEGIN
  v_def := pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure);
  IF strpos(v_def,$old$  WITH linhas AS MATERIALIZED (
    SELECT x,ord,de.id,de.canal_inicio,de.criado_em,de.iniciado_coletor_em,de.finalizado_em
    FROM jsonb_array_elements(r->'itens') WITH ORDINALITY t(x,ord)
    JOIN bigmais_exp.producao_designacoes de ON de.id=(x->>'designacao_id')::bigint
    WHERE (p_canal='COLETOR' AND de.canal_inicio IS DISTINCT FROM 'ACOUGUE')
       OR (p_canal='ACOUGUE' AND (de.canal_inicio='ACOUGUE' OR (de.canal_inicio IS NULL AND de.iniciado_coletor_em IS NULL AND de.finalizado_em IS NULL AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=de.id AND z.iniciado_em IS NOT NULL))))
  ), preparos AS MATERIALIZED (
    SELECT id,bigmais_exp.producao_painel_preparo_v1(id) AS painel_preparo
    FROM (SELECT DISTINCT id FROM linhas) ids
  )
  SELECT coalesce(jsonb_agg(x||jsonb_build_object('canal_inicio',de.canal_inicio,'designacao_enviada_em',de.criado_em,'painel_preparo',pr.painel_preparo,'aguardando_cliente',EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.situacao='PENDENTE' AND (s.decisao_cliente='AGUARDANDO' OR (s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NULL))),'sugestoes',CASE WHEN p_canal='ACOUGUE' THEN coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NOT NULL),'[]') ELSE '[]'::jsonb END) ORDER BY ord),'[]') INTO produtos
  FROM linhas de JOIN preparos pr ON pr.id=de.id
  WHERE p_canal='COLETOR' OR (p_canal='ACOUGUE' AND pr.painel_preparo);
$old$)=0 OR strpos(v_def,$new$  SELECT coalesce(jsonb_agg(x||jsonb_build_object('canal_inicio',de.canal_inicio,'designacao_enviada_em',de.criado_em,'painel_preparo',bigmais_exp.producao_painel_preparo_v1(de.id),'aguardando_cliente',EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.situacao='PENDENTE' AND (s.decisao_cliente='AGUARDANDO' OR (s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NULL))),'sugestoes',CASE WHEN p_canal='ACOUGUE' THEN coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NOT NULL),'[]') ELSE '[]'::jsonb END) ORDER BY ord),'[]') INTO produtos
  FROM jsonb_array_elements(r->'itens') WITH ORDINALITY t(x,ord) JOIN bigmais_exp.producao_designacoes de ON de.id=(x->>'designacao_id')::bigint
  WHERE (p_canal='COLETOR' AND de.canal_inicio IS DISTINCT FROM 'ACOUGUE') OR (p_canal='ACOUGUE' AND bigmais_exp.producao_painel_preparo_v1(de.id) AND (de.canal_inicio='ACOUGUE' OR (de.canal_inicio IS NULL AND de.iniciado_coletor_em IS NULL AND de.finalizado_em IS NULL AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=de.id AND z.iniciado_em IS NOT NULL))));
$new$)>0 THEN RAISE EXCEPTION 'Trecho inesperado: public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'; END IF;
  EXECUTE replace(v_def,$old$  WITH linhas AS MATERIALIZED (
    SELECT x,ord,de.id,de.canal_inicio,de.criado_em,de.iniciado_coletor_em,de.finalizado_em
    FROM jsonb_array_elements(r->'itens') WITH ORDINALITY t(x,ord)
    JOIN bigmais_exp.producao_designacoes de ON de.id=(x->>'designacao_id')::bigint
    WHERE (p_canal='COLETOR' AND de.canal_inicio IS DISTINCT FROM 'ACOUGUE')
       OR (p_canal='ACOUGUE' AND (de.canal_inicio='ACOUGUE' OR (de.canal_inicio IS NULL AND de.iniciado_coletor_em IS NULL AND de.finalizado_em IS NULL AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=de.id AND z.iniciado_em IS NOT NULL))))
  ), preparos AS MATERIALIZED (
    SELECT id,bigmais_exp.producao_painel_preparo_v1(id) AS painel_preparo
    FROM (SELECT DISTINCT id FROM linhas) ids
  )
  SELECT coalesce(jsonb_agg(x||jsonb_build_object('canal_inicio',de.canal_inicio,'designacao_enviada_em',de.criado_em,'painel_preparo',pr.painel_preparo,'aguardando_cliente',EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.situacao='PENDENTE' AND (s.decisao_cliente='AGUARDANDO' OR (s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NULL))),'sugestoes',CASE WHEN p_canal='ACOUGUE' THEN coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NOT NULL),'[]') ELSE '[]'::jsonb END) ORDER BY ord),'[]') INTO produtos
  FROM linhas de JOIN preparos pr ON pr.id=de.id
  WHERE p_canal='COLETOR' OR (p_canal='ACOUGUE' AND pr.painel_preparo);
$old$,$new$  SELECT coalesce(jsonb_agg(x||jsonb_build_object('canal_inicio',de.canal_inicio,'designacao_enviada_em',de.criado_em,'painel_preparo',bigmais_exp.producao_painel_preparo_v1(de.id),'aguardando_cliente',EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.situacao='PENDENTE' AND (s.decisao_cliente='AGUARDANDO' OR (s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NULL))),'sugestoes',CASE WHEN p_canal='ACOUGUE' THEN coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NOT NULL),'[]') ELSE '[]'::jsonb END) ORDER BY ord),'[]') INTO produtos
  FROM jsonb_array_elements(r->'itens') WITH ORDINALITY t(x,ord) JOIN bigmais_exp.producao_designacoes de ON de.id=(x->>'designacao_id')::bigint
  WHERE (p_canal='COLETOR' AND de.canal_inicio IS DISTINCT FROM 'ACOUGUE') OR (p_canal='ACOUGUE' AND bigmais_exp.producao_painel_preparo_v1(de.id) AND (de.canal_inicio='ACOUGUE' OR (de.canal_inicio IS NULL AND de.iniciado_coletor_em IS NULL AND de.finalizado_em IS NULL AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=de.id AND z.iniciado_em IS NOT NULL))));
$new$);
  v_def := pg_get_functiondef('bigmais_exp.producao_projetar_envios_v731(jsonb,boolean)'::regprocedure);
  IF strpos(v_def,$old$s.designacao_id=CASE WHEN (x.j->>'designacao_id') ~ '^(0|-?[1-9][0-9]{0,18})$'
    THEN CASE WHEN (x.j->>'designacao_id')::numeric BETWEEN -9223372036854775808 AND 9223372036854775807
      THEN (x.j->>'designacao_id')::bigint END END
  AND s.item_id=CASE WHEN (x.j->>'item_id') ~ '^(0|-?[1-9][0-9]{0,18})$'
    THEN CASE WHEN (x.j->>'item_id')::numeric BETWEEN -9223372036854775808 AND 9223372036854775807
      THEN (x.j->>'item_id')::bigint END END$old$)=0 OR strpos(v_def,$new$s.designacao_id::text=x.j->>'designacao_id' AND s.item_id::text=x.j->>'item_id'$new$)>0 THEN RAISE EXCEPTION 'Trecho inesperado: bigmais_exp.producao_projetar_envios_v731(jsonb,boolean)'; END IF;
  EXECUTE replace(v_def,$old$s.designacao_id=CASE WHEN (x.j->>'designacao_id') ~ '^(0|-?[1-9][0-9]{0,18})$'
    THEN CASE WHEN (x.j->>'designacao_id')::numeric BETWEEN -9223372036854775808 AND 9223372036854775807
      THEN (x.j->>'designacao_id')::bigint END END
  AND s.item_id=CASE WHEN (x.j->>'item_id') ~ '^(0|-?[1-9][0-9]{0,18})$'
    THEN CASE WHEN (x.j->>'item_id')::numeric BETWEEN -9223372036854775808 AND 9223372036854775807
      THEN (x.j->>'item_id')::bigint END END$old$,$new$s.designacao_id::text=x.j->>'designacao_id' AND s.item_id::text=x.j->>'item_id'$new$);
END
$migracao$;
