BEGIN READ ONLY;
DO $teste$
DECLARE a record; ctx jsonb; velho jsonb; novo jsonb; truncado jsonb; loja text; inicio date; fim date; total bigint; maximo int;
BEGIN
 SELECT u.auth_id,s.id sessao INTO a FROM bigmais_exp.acessos_auth_exp u JOIN auth.sessions s ON s.user_id=u.auth_id
 WHERE u.ativo AND u.tipo_acesso IN ('admin','operacional') AND (u.perfil='admin' OR u.acoes @> ARRAY['consultar_dashboard','consultar_dashboard_produtos']) AND (s.not_after IS NULL OR s.not_after>now())
 ORDER BY (u.perfil='admin') DESC,s.created_at DESC LIMIT 1;
 IF a.auth_id IS NULL THEN RAISE EXCEPTION 'Sem sessão autorizada para teste'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a.auth_id,'session_id',a.sessao,'role','authenticated')::text,true);
 ctx:=public.bigmais_exp_contexto_acesso();
 FOR inicio,fim IN SELECT * FROM (VALUES (date '2026-12-01',date '2026-12-30'),(date '2026-12-29',date '2026-12-30'),(date '2000-01-01',date '2000-01-01')) f LOOP
  FOR loja IN SELECT NULL::text UNION ALL SELECT value->>'id' FROM jsonb_array_elements(ctx->'lojas') LOOP
   velho:=public.bigmais_exp_dashboard_rupturas_v2(inicio,fim,loja);
   novo:=public.bigmais_exp_dashboard_rupturas_v3(inicio,fim,loja);
   SELECT coalesce(jsonb_agg(jsonb_set(d,'{itens}',(SELECT coalesce(jsonb_agg(i ORDER BY (i->>'posicao')::int),'[]') FROM jsonb_array_elements(d->'itens') i WHERE (i->>'posicao')::int<=10)) ORDER BY ord),'[]') INTO truncado FROM jsonb_array_elements(novo->'departamentos') WITH ORDINALITY AS x(d,ord);
   IF velho IS DISTINCT FROM jsonb_set(novo,'{departamentos}',truncado) THEN RAISE EXCEPTION 'Compatibilidade v2 divergente'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(novo->'departamentos') d WHERE jsonb_array_length(d->'itens')<>(d->>'produtos')::int OR (SELECT sum((i->>'rupturas')::bigint) FROM jsonb_array_elements(d->'itens') i) IS DISTINCT FROM (d->>'rupturas')::bigint) THEN RAISE EXCEPTION 'Detalhamento incompleto'; END IF;
   SELECT coalesce(sum((d->>'rupturas')::bigint),0) INTO total FROM jsonb_array_elements(novo->'departamentos') d;
   IF total<>(novo->>'total_rupturas')::bigint THEN RAISE EXCEPTION 'Total divergente'; END IF;
  END LOOP;
 END LOOP;
 PERFORM set_config('request.jwt.claims','{}',true);
 BEGIN PERFORM public.bigmais_exp_dashboard_rupturas_v3(date '2026-12-01',date '2026-12-30',NULL); RAISE EXCEPTION 'Sessão ausente aceita'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $teste$;
ROLLBACK;