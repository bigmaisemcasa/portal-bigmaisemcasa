-- DEV / candidata: acrescenta somente a preferência na lista legada autorizada.
-- Snapshot, quando existente, prevalece inclusive se a preferência for nula.
DO $patch$
DECLARE f text; a text; b text; c text; d text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_producao_coletor_v1(uuid,uuid,text,jsonb)'::regprocedure) INTO f;
 a:=$a$i.item_cortado,i.observacao,$a$;
 b:=$b$i.item_cortado,i.observacao,CASE WHEN pref_snapshot.item_id IS NOT NULL THEN pref_snapshot.origem->>'opcao_troca' ELSE p.opcao_troca END AS opcao_troca,$b$;
 c:=$c$LEFT JOIN bigmais_exp.producao_designacao_itens di ON di.item_id=i.id AND di.ativo$c$;
 d:=$d$LEFT JOIN bigmais_exp.producao_designacao_itens di ON di.item_id=i.id AND di.ativo LEFT JOIN bigmais_exp.producao_designacao_snapshot_v1 pref_snapshot ON pref_snapshot.designacao_id=di.designacao_id AND pref_snapshot.item_id=di.item_id$d$;
 IF position(b in f)>0 AND position(d in f)>0 THEN RETURN;END IF;
 IF (length(f)-length(replace(f,a,'')))/length(a)<>1 OR (length(f)-length(replace(f,c,'')))/length(c)<>1 THEN RAISE EXCEPTION 'Projeção do coletor divergente; não aplicar automaticamente';END IF;
 EXECUTE replace(replace(f,a,b),c,d);
END $patch$;
