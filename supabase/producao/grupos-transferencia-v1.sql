-- Transferência atômica entre grupos da mesma loja e departamento.
SET LOCAL lock_timeout='3s';
DO $guard$ BEGIN IF pg_get_functiondef('public.bigmais_exp_producao_grupos_v1(text,jsonb)'::regprocedure) IS DISTINCT FROM $old$CREATE OR REPLACE FUNCTION public.bigmais_exp_producao_grupos_v1(p_operacao text, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '30s'
AS $function$
DECLARE u uuid; g bigmais_exp.producao_grupos_separacao_v1%ROWTYPE; antigo jsonb; novo jsonb; v_id uuid; v_loja text; v_dep text; v_nome text; v_skus text[]; v_ativo boolean; v_rev bigint;
BEGIN
 u:=bigmais_exp.producao_grupos_admin_v1();
 IF p_operacao IN ('elegibilidade_listar','elegibilidade_salvar') THEN
  RETURN bigmais_exp.producao_elegibilidade_admin_v1(u,p_operacao,p_dados);
 END IF;
 IF p_operacao IS NULL OR p_operacao NOT IN ('listar','salvar') OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>150000 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Requisição inválida'; END IF;
 IF p_operacao='salvar' THEN
  IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION USING ERRCODE='25000',MESSAGE='Use READ COMMITTED'; END IF;
  IF NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Configuração indisponível no modo fictício'; END IF;
  IF (p_dados-ARRAY['id','loja','departamento','nome','ativo','revisao','skus'])<>'{}' OR jsonb_typeof(p_dados->'skus') IS DISTINCT FROM 'array' OR jsonb_array_length(p_dados->'skus')>3000 OR jsonb_typeof(p_dados->'ativo') IS DISTINCT FROM 'boolean' OR coalesce(p_dados->>'revisao','') !~ '^[0-9]{1,18}$' OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_dados->'skus') x WHERE jsonb_typeof(x)<>'string' OR length(btrim(x#>>'{}')) NOT BETWEEN 1 AND 32 OR x#>>'{}'<>btrim(x#>>'{}')) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Grupo inválido'; END IF;
  v_id:=nullif(p_dados->>'id','')::uuid; v_loja:=p_dados->>'loja'; v_dep:=btrim(p_dados->>'departamento'); v_nome:=btrim(p_dados->>'nome'); v_ativo:=(p_dados->>'ativo')::boolean; v_rev:=(p_dados->>'revisao')::bigint;
  SELECT coalesce(array_agg(x#>>'{}' ORDER BY x#>>'{}'),ARRAY[]::text[]) INTO v_skus FROM jsonb_array_elements(p_dados->'skus') x;
  IF v_loja IS NULL OR v_dep IS NULL OR v_nome IS NULL OR length(v_dep) NOT BETWEEN 1 AND 120 OR length(v_nome) NOT BETWEEN 1 AND 80 OR cardinality(v_skus)<>(SELECT count(DISTINCT x) FROM unnest(v_skus) x) OR NOT EXISTS(SELECT 1 FROM bigmais_exp.lojas l WHERE l.id=v_loja) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Grupo inválido'; END IF;
  PERFORM pg_advisory_xact_lock(6192026,2);
  IF v_id IS NOT NULL THEN
   SELECT * INTO g FROM bigmais_exp.producao_grupos_separacao_v1 WHERE id=v_id FOR UPDATE;
   IF NOT FOUND OR g.revisao<>v_rev OR g.loja_id<>v_loja OR g.departamento<>v_dep THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Grupo alterado; atualize a configuração'; END IF;
   antigo:=to_jsonb(g)||jsonb_build_object('skus',(SELECT coalesce(jsonb_agg(sku ORDER BY sku),'[]') FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=v_id));
  ELSIF v_rev<>0 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Revisão inválida'; END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_grupos_produtos_v1 x WHERE x.loja_id=v_loja AND x.departamento=v_dep AND x.sku=ANY(v_skus) AND x.grupo_id IS DISTINCT FROM v_id) THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='Produto já vinculado a outro grupo da loja/departamento'; END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_grupos_separacao_v1 x WHERE x.loja_id=v_loja AND x.departamento=v_dep AND lower(x.nome)=lower(v_nome) AND x.id IS DISTINCT FROM v_id) THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='Nome de grupo já utilizado'; END IF;
  IF v_id IS NULL THEN
   INSERT INTO bigmais_exp.producao_grupos_separacao_v1(loja_id,departamento,nome,ativo,atualizado_por) VALUES(v_loja,v_dep,v_nome,v_ativo,u) RETURNING * INTO g;
   v_id:=g.id;
  ELSE
   UPDATE bigmais_exp.producao_grupos_separacao_v1 SET nome=v_nome,ativo=v_ativo,revisao=revisao+1,atualizado_em=clock_timestamp(),atualizado_por=u WHERE id=v_id RETURNING * INTO g;
   DELETE FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=v_id;
  END IF;
  INSERT INTO bigmais_exp.producao_grupos_produtos_v1(grupo_id,loja_id,departamento,sku) SELECT v_id,v_loja,v_dep,x FROM unnest(v_skus) x;
  novo:=to_jsonb(g)||jsonb_build_object('skus',to_jsonb(v_skus));
  INSERT INTO bigmais_exp.producao_grupos_historico_v1(grupo_id,autor,antes,depois) VALUES(v_id,u,antigo,novo);
 END IF;
 RETURN jsonb_build_object('modo','GRUPOS_SEPARACAO','grupos',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',gg.id::text,'loja',gg.loja_id,'departamento',gg.departamento,'nome',gg.nome,'ativo',gg.ativo,'revisao',gg.revisao::text,'skus',(SELECT coalesce(jsonb_agg(sku ORDER BY sku),'[]') FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=gg.id)) ORDER BY gg.loja_id,gg.departamento,gg.nome),'[]') FROM bigmais_exp.producao_grupos_separacao_v1 gg),'lojas',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'nome','Loja '||l.numero||' - '||l.nome) ORDER BY l.numero),'[]') FROM bigmais_exp.lojas l));
END $function$
$old$ THEN RAISE EXCEPTION 'Contrato de grupos alterado';END IF;END $guard$;
CREATE OR REPLACE FUNCTION public.bigmais_exp_producao_grupos_v1(p_operacao text, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '30s'
AS $function$
DECLARE u uuid; g bigmais_exp.producao_grupos_separacao_v1%ROWTYPE; antigo jsonb; novo jsonb; v_id uuid; v_loja text; v_dep text; v_nome text; v_skus text[]; v_ativo boolean; v_rev bigint; v_transferencias jsonb; v_conflitos jsonb; origem record; origem_antes jsonb; origem_depois jsonb;
BEGIN
 u:=bigmais_exp.producao_grupos_admin_v1();
 IF p_operacao IN ('elegibilidade_listar','elegibilidade_salvar') THEN
  RETURN bigmais_exp.producao_elegibilidade_admin_v1(u,p_operacao,p_dados);
 END IF;
 IF p_operacao IS NULL OR p_operacao NOT IN ('listar','salvar') OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>600000 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Requisição inválida'; END IF;
 IF p_operacao='salvar' THEN
  IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION USING ERRCODE='25000',MESSAGE='Use READ COMMITTED'; END IF;
  IF NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Configuração indisponível no modo fictício'; END IF;
  IF (p_dados-ARRAY['id','loja','departamento','nome','ativo','revisao','skus','transferencias'])<>'{}' OR jsonb_typeof(p_dados->'skus') IS DISTINCT FROM 'array' OR jsonb_array_length(p_dados->'skus')>3000 OR jsonb_typeof(p_dados->'ativo') IS DISTINCT FROM 'boolean' OR coalesce(p_dados->>'revisao','') !~ '^[0-9]{1,18}$' OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_dados->'skus') x WHERE jsonb_typeof(x)<>'string' OR length(btrim(x#>>'{}')) NOT BETWEEN 1 AND 32 OR x#>>'{}'<>btrim(x#>>'{}')) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Grupo inválido'; END IF;
  v_id:=nullif(p_dados->>'id','')::uuid; v_loja:=p_dados->>'loja'; v_dep:=btrim(p_dados->>'departamento'); v_nome:=btrim(p_dados->>'nome'); v_ativo:=(p_dados->>'ativo')::boolean; v_rev:=(p_dados->>'revisao')::bigint;
  SELECT coalesce(array_agg(x#>>'{}' ORDER BY x#>>'{}'),ARRAY[]::text[]) INTO v_skus FROM jsonb_array_elements(p_dados->'skus') x;
  IF v_loja IS NULL OR v_dep IS NULL OR v_nome IS NULL OR length(v_dep) NOT BETWEEN 1 AND 120 OR length(v_nome) NOT BETWEEN 1 AND 80 OR cardinality(v_skus)<>(SELECT count(DISTINCT x) FROM unnest(v_skus) x) OR NOT EXISTS(SELECT 1 FROM bigmais_exp.lojas l WHERE l.id=v_loja) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Grupo inválido'; END IF;
  PERFORM pg_advisory_xact_lock(6192026,2);
  IF v_id IS NOT NULL THEN
   SELECT * INTO g FROM bigmais_exp.producao_grupos_separacao_v1 WHERE id=v_id FOR UPDATE;
   IF NOT FOUND OR g.revisao<>v_rev OR g.loja_id<>v_loja OR g.departamento<>v_dep THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Grupo alterado; atualize a configuração'; END IF;
   antigo:=to_jsonb(g)||jsonb_build_object('skus',(SELECT coalesce(jsonb_agg(sku ORDER BY sku),'[]') FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=v_id));
  ELSIF v_rev<>0 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Revisão inválida'; END IF;
  v_transferencias:=coalesce(p_dados->'transferencias','[]'::jsonb);
  IF jsonb_typeof(v_transferencias) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Transferências inválidas';END IF;
  IF jsonb_array_length(v_transferencias)>3000 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Transferências inválidas';END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('sku',x.sku,'grupo_id',gg.id::text,'revisao',gg.revisao::text) ORDER BY x.sku),'[]') INTO v_conflitos
  FROM bigmais_exp.producao_grupos_produtos_v1 x JOIN bigmais_exp.producao_grupos_separacao_v1 gg ON gg.id=x.grupo_id
  WHERE x.loja_id=v_loja AND x.departamento=v_dep AND x.sku=ANY(v_skus) AND x.grupo_id IS DISTINCT FROM v_id;
  IF jsonb_array_length(v_conflitos)<>jsonb_array_length(v_transferencias) OR NOT (v_conflitos @> v_transferencias AND v_transferencias @> v_conflitos) THEN
   RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Vínculos alterados ou transferência não confirmada; atualize a configuração';
  END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_grupos_separacao_v1 x WHERE x.loja_id=v_loja AND x.departamento=v_dep AND lower(x.nome)=lower(v_nome) AND x.id IS DISTINCT FROM v_id) THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='Nome de grupo já utilizado'; END IF;
  -- Remover apenas os códigos explicitamente confirmados, atualizar revisão e histórico de cada origem.
  FOR origem IN SELECT gg.* FROM bigmais_exp.producao_grupos_separacao_v1 gg
   WHERE gg.id IN (SELECT DISTINCT (x->>'grupo_id')::uuid FROM jsonb_array_elements(v_conflitos) x)
   ORDER BY gg.id FOR UPDATE
  LOOP
   origem_antes:=to_jsonb(origem)||jsonb_build_object('skus',(SELECT coalesce(jsonb_agg(sku ORDER BY sku),'[]') FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=origem.id));
   DELETE FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=origem.id AND loja_id=v_loja AND departamento=v_dep AND sku=ANY(v_skus);
   UPDATE bigmais_exp.producao_grupos_separacao_v1 SET revisao=revisao+1,atualizado_em=clock_timestamp(),atualizado_por=u WHERE id=origem.id;
   SELECT to_jsonb(gg)||jsonb_build_object('skus',(SELECT coalesce(jsonb_agg(sku ORDER BY sku),'[]') FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=origem.id)) INTO origem_depois FROM bigmais_exp.producao_grupos_separacao_v1 gg WHERE gg.id=origem.id;
   INSERT INTO bigmais_exp.producao_grupos_historico_v1(grupo_id,autor,antes,depois) VALUES(origem.id,u,origem_antes,origem_depois);
  END LOOP;
  IF v_id IS NULL THEN
   INSERT INTO bigmais_exp.producao_grupos_separacao_v1(loja_id,departamento,nome,ativo,atualizado_por) VALUES(v_loja,v_dep,v_nome,v_ativo,u) RETURNING * INTO g;
   v_id:=g.id;
  ELSE
   UPDATE bigmais_exp.producao_grupos_separacao_v1 SET nome=v_nome,ativo=v_ativo,revisao=revisao+1,atualizado_em=clock_timestamp(),atualizado_por=u WHERE id=v_id RETURNING * INTO g;
   DELETE FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=v_id;
  END IF;
  INSERT INTO bigmais_exp.producao_grupos_produtos_v1(grupo_id,loja_id,departamento,sku) SELECT v_id,v_loja,v_dep,x FROM unnest(v_skus) x;
  novo:=to_jsonb(g)||jsonb_build_object('skus',to_jsonb(v_skus));
  INSERT INTO bigmais_exp.producao_grupos_historico_v1(grupo_id,autor,antes,depois) VALUES(v_id,u,antigo,novo);
 END IF;
 RETURN jsonb_build_object('modo','GRUPOS_SEPARACAO','grupos',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',gg.id::text,'loja',gg.loja_id,'departamento',gg.departamento,'nome',gg.nome,'ativo',gg.ativo,'revisao',gg.revisao::text,'skus',(SELECT coalesce(jsonb_agg(sku ORDER BY sku),'[]') FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=gg.id)) ORDER BY gg.loja_id,gg.departamento,gg.nome),'[]') FROM bigmais_exp.producao_grupos_separacao_v1 gg),'lojas',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'nome','Loja '||l.numero||' - '||l.nome) ORDER BY l.numero),'[]') FROM bigmais_exp.lojas l));
END $function$;
DO $check$ BEGIN IF has_function_privilege('anon','public.bigmais_exp_producao_grupos_v1(text,jsonb)','EXECUTE') OR NOT has_function_privilege('authenticated','public.bigmais_exp_producao_grupos_v1(text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Permissões alteradas';END IF;END $check$;

-- Teste transacional dos produtos em questão. Não persistir mudanças de vínculos.
DO $test$
DECLARE adm record; orig record; dest record; payload jsonb; trans jsonb; r jsonb; h bigint; antes bigint; codigos text[]; n_orig int; n_dest int;
BEGIN
 SELECT a.auth_id uid,s.id sid INTO adm FROM bigmais_exp.acessos_auth_exp a CROSS JOIN LATERAL(SELECT id FROM auth.sessions WHERE user_id=a.auth_id AND (not_after IS NULL OR not_after>now()) LIMIT 1)s WHERE a.ativo AND a.tipo_acesso='admin' AND a.perfil='admin' AND 'gerenciar_usuarios'=ANY(a.acoes) AND bigmais_exp.raiz54(a.auth_id) LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Sem administrador com sessão para homologação';END IF;
 SELECT g.* INTO orig FROM bigmais_exp.producao_grupos_separacao_v1 g WHERE g.nome='HORTIFRUTI' AND g.departamento='HORTIFRUTI' AND (SELECT count(*) FROM bigmais_exp.producao_grupos_produtos_v1 v WHERE v.grupo_id=g.id)>=2 AND EXISTS(SELECT 1 FROM bigmais_exp.producao_grupos_separacao_v1 dd WHERE dd.loja_id=g.loja_id AND dd.departamento=g.departamento AND dd.nome='HORTALIÇAS') ORDER BY g.loja_id LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Origem de teste não localizada';END IF;
 SELECT array_agg(sku ORDER BY sku) INTO codigos FROM (SELECT sku FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=orig.id ORDER BY sku LIMIT 2) z;
 SELECT g.* INTO dest FROM bigmais_exp.producao_grupos_separacao_v1 g WHERE g.loja_id=orig.loja_id AND g.departamento=orig.departamento AND g.nome='HORTALIÇAS';
 IF NOT FOUND THEN RAISE EXCEPTION 'Destino de teste não localizado';END IF;
 SELECT count(*) INTO n_orig FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=orig.id;
 SELECT count(*) INTO n_dest FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=dest.id;
 SELECT count(*) INTO h FROM bigmais_exp.producao_grupos_historico_v1 WHERE grupo_id IN(orig.id,dest.id);
 SELECT count(*) INTO antes FROM bigmais_exp.producao_designacoes_grupos_v1;
 SELECT jsonb_agg(jsonb_build_object('sku',x,'grupo_id',orig.id::text,'revisao',orig.revisao::text)) INTO trans FROM unnest(codigos)x;
 payload:=jsonb_build_object('id',dest.id::text,'loja',dest.loja_id,'departamento',dest.departamento,'nome',dest.nome,'ativo',dest.ativo,'revisao',dest.revisao::text,'skus',(SELECT jsonb_agg(sku ORDER BY sku) FROM (SELECT sku FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=dest.id UNION SELECT unnest(codigos))z));
 BEGIN
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',adm.uid::text,'session_id',adm.sid::text,'role','authenticated')::text,true);
  IF auth.uid() IS DISTINCT FROM adm.uid THEN RAISE EXCEPTION 'Contexto de teste não confirmado';END IF;
  BEGIN
   PERFORM public.bigmais_exp_producao_grupos_v1('salvar',payload);
   RAISE EXCEPTION 'Aceitou transferência não confirmada';
  EXCEPTION WHEN serialization_failure THEN
   IF SQLERRM NOT LIKE '%transferência não confirmada%' THEN RAISE;END IF;
  END;
  BEGIN
   PERFORM public.bigmais_exp_producao_grupos_v1('salvar',payload||jsonb_build_object('transferencias',jsonb_set(trans,'{0,revisao}',to_jsonb((orig.revisao+1)::text))));
   RAISE EXCEPTION 'Aceitou revisão de origem incorreta';
  EXCEPTION WHEN serialization_failure THEN
   IF SQLERRM NOT LIKE '%transferência não confirmada%' THEN RAISE;END IF;
  END;
  r:=public.bigmais_exp_producao_grupos_v1('salvar',payload||jsonb_build_object('transferencias',trans));
  IF r->>'modo' IS DISTINCT FROM 'GRUPOS_SEPARACAO' OR (SELECT count(*) FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=dest.id AND sku=ANY(codigos))<>2 OR (SELECT count(*) FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=orig.id)<>n_orig-2 OR (SELECT count(*) FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=dest.id)<>n_dest+2 OR (SELECT count(*) FROM bigmais_exp.producao_grupos_separacao_v1 WHERE (id=orig.id AND revisao=orig.revisao+1) OR (id=dest.id AND revisao=dest.revisao+1))<>2 OR (SELECT count(*) FROM bigmais_exp.producao_grupos_historico_v1 WHERE grupo_id IN(orig.id,dest.id))<>h+2 OR (SELECT count(*) FROM bigmais_exp.producao_designacoes_grupos_v1)<>antes THEN RAISE EXCEPTION 'Transferência não preservou a integridade';END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Reverter transferência de teste';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 IF (SELECT count(*) FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=orig.id AND sku=ANY(codigos))<>2 OR (SELECT count(*) FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=orig.id)<>n_orig OR (SELECT count(*) FROM bigmais_exp.producao_grupos_produtos_v1 WHERE grupo_id=dest.id)<>n_dest OR (SELECT count(*) FROM bigmais_exp.producao_grupos_historico_v1 WHERE grupo_id IN(orig.id,dest.id))<>h THEN RAISE EXCEPTION 'Teste não revertido';END IF;
 RAISE NOTICE 'Transferência de 2 SKUs, histórico, revisão e rejeições validados; vínculos originais mantidos';
END $test$;
