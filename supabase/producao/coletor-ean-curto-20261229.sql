-- Não modifica designações, baixas, catálogo ou fila. Aplicar em transação.
DO $patch$
DECLARE f text; assinatura text; n integer; a text; b text;
BEGIN
 FOREACH assinatura IN ARRAY ARRAY['bigmais_exp.producao_coletor_operar_v740(uuid,uuid,text,jsonb)','public.bigmais_exp_producao_coletor_v1(uuid,uuid,text,jsonb)'] LOOP
 SELECT pg_get_functiondef(assinatura::regprocedure) INTO f;
 IF position('EAN_CURTO_20261229' in f)>0 THEN CONTINUE; END IF;
 IF position('WHEN pr.sku=v_codigo OR pr.ean=v_codigo THEN 1' in f)>0 THEN
   a:=$a$CASE WHEN p_operacao IN ('baixar','corrigir') AND pr.sku=v_codigo THEN 0
     WHEN pr.sku=v_codigo OR pr.ean=v_codigo THEN 1$a$;
   IF position(a in f)>0 THEN f:=replace(f,a,$b$CASE WHEN p_operacao IN ('baixar','corrigir') AND pr.sku=v_codigo THEN 0
     WHEN p_operacao IN ('baixar','corrigir') THEN NULL
     WHEN v_codigo !~ '^0+$' AND (pr.sku=v_codigo OR pr.ean=v_codigo OR (pr.ean ~ '^[0-9]{1,14}$' AND v_codigo ~ '^[0-9]{1,14}$' AND ltrim(pr.ean,'0')<>'' AND ltrim(pr.ean,'0')=ltrim(v_codigo,'0'))) THEN 1 /* EAN_CURTO_20261229 */$b$);
   ELSE
     a:=$a$CASE WHEN pr.sku=v_codigo OR pr.ean=v_codigo THEN 1$a$;
     IF position(a in f)=0 THEN RAISE EXCEPTION 'Catálogo divergente: %',assinatura;END IF;
     f:=replace(f,a,$b$CASE WHEN p_operacao IN ('baixar','corrigir') AND pr.sku=v_codigo THEN 0
     WHEN p_operacao IN ('baixar','corrigir') THEN NULL
     WHEN v_codigo !~ '^0+$' AND (pr.sku=v_codigo OR pr.ean=v_codigo OR (pr.ean ~ '^[0-9]{1,14}$' AND v_codigo ~ '^[0-9]{1,14}$' AND ltrim(pr.ean,'0')<>'' AND ltrim(pr.ean,'0')=ltrim(v_codigo,'0'))) THEN 1 /* EAN_CURTO_20261229 */$b$);
   END IF;
   a:=$a$WHEN pr.ean ~ '^[0-9]{8,14}$' AND v_codigo ~ '^[0-9]{8,14}$' AND ltrim(pr.ean,'0')<>'' AND ltrim(pr.ean,'0')=ltrim(v_codigo,'0') THEN 2$a$;
   IF position(a in f)=0 THEN RAISE EXCEPTION 'Equivalência divergente: %',assinatura;END IF;
   f:=replace(f,a,'');
   IF position($a$pr.ean=v_bloco OR (pr.ean~'^[0-9]+$'$a$ in f)=0 THEN RAISE EXCEPTION 'PLU divergente: %',assinatura;END IF;
   f:=replace(f,$a$pr.ean=v_bloco OR (pr.ean~'^[0-9]+$'$a$,$b$(pr.ean ~ '^[0-9]{1,14}$' AND length(ltrim(pr.ean,'0')) BETWEEN 1 AND 6 AND ltrim(pr.ean,'0')=ltrim(v_bloco,'0')) OR (pr.ean~'^[0-9]+$'$b$);
 ELSE
   -- Catálogo legado DEV, que preserva a massa fictícia quando não há piloto real.
   a:=$a$AND (pr.sku=v_codigo OR pr.ean=v_codigo OR (v_bloco IS NOT NULL$a$;
   IF position(a in f)=0 THEN RAISE EXCEPTION 'Legado divergente: %',assinatura;END IF;
   f:=replace(f,a,$b$AND (pr.sku=v_codigo OR pr.ean=v_codigo OR (pr.ean ~ '^[0-9]{1,14}$' AND v_codigo ~ '^[0-9]{1,14}$' AND ltrim(pr.ean,'0')<>'' AND ltrim(pr.ean,'0')=ltrim(v_codigo,'0')) OR (v_bloco IS NOT NULL$b$);
   a:=$a$SELECT * FROM catalogo c WHERE c.sku=v_codigo OR c.ean=v_codigo$a$;
   IF position(a in f)=0 THEN RAISE EXCEPTION 'Legado exatos divergente: %',assinatura;END IF;
   f:=replace(f,a,$b$SELECT * FROM catalogo c WHERE CASE WHEN bigmais_exp.producao_piloto_real_ativo() AND p_operacao IN ('baixar','corrigir') THEN c.sku=v_codigo WHEN bigmais_exp.producao_piloto_real_ativo() THEN v_codigo !~ '^0+$' AND (c.sku=v_codigo OR c.ean=v_codigo OR (c.ean ~ '^[0-9]{1,14}$' AND v_codigo ~ '^[0-9]{1,14}$' AND ltrim(c.ean,'0')<>'' AND ltrim(c.ean,'0')=ltrim(v_codigo,'0'))) ELSE c.sku=v_codigo OR c.ean=v_codigo END /* EAN_CURTO_20261229 */$b$);
   a:=$a$SELECT * FROM catalogo c WHERE NOT EXISTS(SELECT 1 FROM exatos) AND$a$;
   IF position(a in f)=0 THEN RAISE EXCEPTION 'Legado encontrados divergente: %',assinatura;END IF;
   f:=replace(f,a,$b$SELECT * FROM catalogo c WHERE NOT EXISTS(SELECT 1 FROM exatos) AND (NOT bigmais_exp.producao_piloto_real_ativo() OR p_operacao='sugerir') AND$b$);
   IF position($a$pr.ean=v_bloco OR (pr.ean~'^[0-9]+$'$a$ in f)=0 OR position($a$c.ean=v_bloco OR (c.ean~'^[0-9]+$'$a$ in f)=0 THEN RAISE EXCEPTION 'PLU legado divergente';END IF;
   f:=replace(replace(f,$a$pr.ean=v_bloco OR (pr.ean~'^[0-9]+$'$a$,$b$(pr.ean ~ '^[0-9]{1,14}$' AND length(ltrim(pr.ean,'0')) BETWEEN 1 AND 6 AND ltrim(pr.ean,'0')=ltrim(v_bloco,'0')) OR (pr.ean~'^[0-9]+$'$b$),$a$c.ean=v_bloco OR (c.ean~'^[0-9]+$'$a$,$b$(c.ean ~ '^[0-9]{1,14}$' AND length(ltrim(c.ean,'0')) BETWEEN 1 AND 6 AND ltrim(c.ean,'0')=ltrim(v_bloco,'0')) OR (c.ean~'^[0-9]+$'$b$);
   a:=$a$AND c.unidade='KG'$a$;
   IF position(a in f)=0 THEN RAISE EXCEPTION 'Unidade legado divergente';END IF;
   f:=replace(f,a,$b$AND (c.unidade='KG' OR (bigmais_exp.producao_piloto_real_ativo() AND c.unidade='UN'))$b$);
 END IF;
 EXECUTE f;
 END LOOP;
END $patch$;
