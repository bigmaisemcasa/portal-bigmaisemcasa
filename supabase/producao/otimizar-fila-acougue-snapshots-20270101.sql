-- Otimização de consultas, sem alteração de dados, permissões ou contratos.
DO $migracao$
DECLARE
  v_def text;
  v_amostra jsonb;
  v_antes jsonb;
  v_antes_sem_filtro jsonb;
BEGIN
  SELECT jsonb_build_object('itens', coalesce(jsonb_agg(jsonb_build_object('designacao_id',designacao_id::text,'item_id',item_id::text) ORDER BY designacao_id,item_id),'[]') || '[{"designacao_id":"abc","item_id":"1"},{"designacao_id":"0001","item_id":"1"},{"designacao_id":"9223372036854775808","item_id":"1"},{"designacao_id":null,"item_id":"1"},{}]'::jsonb)
  INTO v_amostra FROM (SELECT designacao_id,item_id FROM bigmais_exp.producao_designacao_snapshot_v1 ORDER BY designacao_id DESC,item_id LIMIT 300) t;
  v_antes := bigmais_exp.producao_projetar_envios_v731(v_amostra,true);
  v_antes_sem_filtro := bigmais_exp.producao_projetar_envios_v731(v_amostra,false);
  v_def := pg_get_functiondef('bigmais_exp.producao_projetar_envios_v731(jsonb,boolean)'::regprocedure);
  IF md5(v_def) <> '91362888c8f42e4b9617829f9f254de8' THEN RAISE EXCEPTION 'Definição divergiu: bigmais_exp.producao_projetar_envios_v731(jsonb,boolean)'; END IF;
  IF strpos(v_def,$old$s.designacao_id::text=x.j->>'designacao_id' AND s.item_id::text=x.j->>'item_id'$old$)=0 OR strpos(v_def,$new$s.designacao_id=CASE WHEN (x.j->>'designacao_id') ~ '^(0|-?[1-9][0-9]{0,18})$'
    THEN CASE WHEN (x.j->>'designacao_id')::numeric BETWEEN -9223372036854775808 AND 9223372036854775807
      THEN (x.j->>'designacao_id')::bigint END END
  AND s.item_id=CASE WHEN (x.j->>'item_id') ~ '^(0|-?[1-9][0-9]{0,18})$'
    THEN CASE WHEN (x.j->>'item_id')::numeric BETWEEN -9223372036854775808 AND 9223372036854775807
      THEN (x.j->>'item_id')::bigint END END$new$)>0 THEN RAISE EXCEPTION 'Trecho inesperado: bigmais_exp.producao_projetar_envios_v731(jsonb,boolean)'; END IF;
  EXECUTE replace(v_def,$old$s.designacao_id::text=x.j->>'designacao_id' AND s.item_id::text=x.j->>'item_id'$old$,$new$s.designacao_id=CASE WHEN (x.j->>'designacao_id') ~ '^(0|-?[1-9][0-9]{0,18})$'
    THEN CASE WHEN (x.j->>'designacao_id')::numeric BETWEEN -9223372036854775808 AND 9223372036854775807
      THEN (x.j->>'designacao_id')::bigint END END
  AND s.item_id=CASE WHEN (x.j->>'item_id') ~ '^(0|-?[1-9][0-9]{0,18})$'
    THEN CASE WHEN (x.j->>'item_id')::numeric BETWEEN -9223372036854775808 AND 9223372036854775807
      THEN (x.j->>'item_id')::bigint END END$new$);
  v_def := pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure);
  IF md5(v_def) <> 'c887a47b3f06ff78f43a7c032e495990' THEN RAISE EXCEPTION 'Definição divergiu: public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'; END IF;
  IF strpos(v_def,$old$  SELECT coalesce(jsonb_agg(x||jsonb_build_object('canal_inicio',de.canal_inicio,'designacao_enviada_em',de.criado_em,'painel_preparo',bigmais_exp.producao_painel_preparo_v1(de.id),'aguardando_cliente',EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.situacao='PENDENTE' AND (s.decisao_cliente='AGUARDANDO' OR (s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NULL))),'sugestoes',CASE WHEN p_canal='ACOUGUE' THEN coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NOT NULL),'[]') ELSE '[]'::jsonb END) ORDER BY ord),'[]') INTO produtos
  FROM jsonb_array_elements(r->'itens') WITH ORDINALITY t(x,ord) JOIN bigmais_exp.producao_designacoes de ON de.id=(x->>'designacao_id')::bigint
  WHERE (p_canal='COLETOR' AND de.canal_inicio IS DISTINCT FROM 'ACOUGUE') OR (p_canal='ACOUGUE' AND bigmais_exp.producao_painel_preparo_v1(de.id) AND (de.canal_inicio='ACOUGUE' OR (de.canal_inicio IS NULL AND de.iniciado_coletor_em IS NULL AND de.finalizado_em IS NULL AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=de.id AND z.iniciado_em IS NOT NULL))));
$old$)=0 OR strpos(v_def,$new$  WITH linhas AS MATERIALIZED (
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
$new$)>0 THEN RAISE EXCEPTION 'Trecho inesperado: public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'; END IF;
  EXECUTE replace(v_def,$old$  SELECT coalesce(jsonb_agg(x||jsonb_build_object('canal_inicio',de.canal_inicio,'designacao_enviada_em',de.criado_em,'painel_preparo',bigmais_exp.producao_painel_preparo_v1(de.id),'aguardando_cliente',EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.situacao='PENDENTE' AND (s.decisao_cliente='AGUARDANDO' OR (s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NULL))),'sugestoes',CASE WHEN p_canal='ACOUGUE' THEN coalesce((SELECT jsonb_agg(to_jsonb(s)-ARRAY['criado_por','concluido_por','decisao_por'] ORDER BY s.id) FROM bigmais_exp.producao_acougue_sugestoes s WHERE s.designacao_id=de.id AND s.item_id=(x->>'item_id')::bigint AND s.decisao_cliente='APROVADA' AND s.quantidade_autorizada IS NOT NULL),'[]') ELSE '[]'::jsonb END) ORDER BY ord),'[]') INTO produtos
  FROM jsonb_array_elements(r->'itens') WITH ORDINALITY t(x,ord) JOIN bigmais_exp.producao_designacoes de ON de.id=(x->>'designacao_id')::bigint
  WHERE (p_canal='COLETOR' AND de.canal_inicio IS DISTINCT FROM 'ACOUGUE') OR (p_canal='ACOUGUE' AND bigmais_exp.producao_painel_preparo_v1(de.id) AND (de.canal_inicio='ACOUGUE' OR (de.canal_inicio IS NULL AND de.iniciado_coletor_em IS NULL AND de.finalizado_em IS NULL AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.designacao_id=de.id AND z.iniciado_em IS NOT NULL))));
$old$,$new$  WITH linhas AS MATERIALIZED (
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
$new$);

  IF bigmais_exp.producao_projetar_envios_v731(v_amostra,true) IS DISTINCT FROM v_antes
    OR bigmais_exp.producao_projetar_envios_v731(v_amostra,false) IS DISTINCT FROM v_antes_sem_filtro THEN
    RAISE EXCEPTION 'Projeção divergente; migração revertida';
  END IF;
END
$migracao$;
