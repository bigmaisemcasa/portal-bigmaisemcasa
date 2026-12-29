-- Aplicar antes da publicação do parser. Preserva campos ausentes e não reabre pedidos.
ALTER TABLE bigmais_exp.pedidos_detalhes ADD COLUMN IF NOT EXISTS separadores text;
DO $patch$
DECLARE f text; a text[]; b text[]; j integer;
BEGIN
 SELECT pg_get_functiondef('bigmais_exp.importar_pedidos_lote_v1(text,text,bigint,text,jsonb)'::regprocedure) INTO f;
 IF position('d.separadores' in f)=0 THEN
 a:=ARRAY[
 $a$'forma_pagamento','status_pagamento','motivo_cancelamento']::text[]$a$,
 $a$d:=jsonb_populate_record(NULL::bigmais_exp.pedidos_detalhes,v_p->'detalhes');$a$,
 $a$INSERT INTO bigmais_exp.pedidos_detalhes(pedido_pk,forma_pagamento,status_pagamento,motivo_cancelamento) VALUES(v_pk,d.forma_pagamento,d.status_pagamento,d.motivo_cancelamento);$a$,
 $a$IF FOUND THEN v_old_det:=to_jsonb(old_d)-ARRAY['pedido_pk','nome_cliente']::text[]; END IF;$a$,
 $a$INSERT INTO bigmais_exp.pedidos_detalhes(pedido_pk,forma_pagamento,status_pagamento,motivo_cancelamento) VALUES(v_pk,d.forma_pagamento,d.status_pagamento,d.motivo_cancelamento) ON CONFLICT(pedido_pk) DO UPDATE SET forma_pagamento=excluded.forma_pagamento,status_pagamento=excluded.status_pagamento,motivo_cancelamento=excluded.motivo_cancelamento;$a$];
 b:=ARRAY[
 $b$'forma_pagamento','status_pagamento','motivo_cancelamento','separadores']::text[]$b$,
 $b$d:=jsonb_populate_record(NULL::bigmais_exp.pedidos_detalhes,v_p->'detalhes');
  IF v_p->'detalhes' ? 'separadores' AND (jsonb_typeof(v_p->'detalhes'->'separadores') NOT IN ('string','null') OR length(d.separadores)>500) THEN RAISE EXCEPTION 'Separadores inválidos'; END IF;
  d.separadores:=nullif(btrim(d.separadores),'');$b$,
 $b$INSERT INTO bigmais_exp.pedidos_detalhes(pedido_pk,forma_pagamento,status_pagamento,motivo_cancelamento,separadores) VALUES(v_pk,d.forma_pagamento,d.status_pagamento,d.motivo_cancelamento,d.separadores);$b$,
 $b$IF FOUND THEN v_old_det:=to_jsonb(old_d)-ARRAY['pedido_pk','nome_cliente']::text[]; IF NOT (v_p->'detalhes' ? 'separadores') THEN d.separadores:=old_d.separadores; v_det:=to_jsonb(d)-ARRAY['pedido_pk','nome_cliente']::text[]; END IF; END IF;$b$,
 $b$INSERT INTO bigmais_exp.pedidos_detalhes(pedido_pk,forma_pagamento,status_pagamento,motivo_cancelamento,separadores) VALUES(v_pk,d.forma_pagamento,d.status_pagamento,d.motivo_cancelamento,d.separadores) ON CONFLICT(pedido_pk) DO UPDATE SET forma_pagamento=excluded.forma_pagamento,status_pagamento=excluded.status_pagamento,motivo_cancelamento=excluded.motivo_cancelamento,separadores=excluded.separadores;$b$];
 FOR j IN 1..array_length(a,1) LOOP
 IF (length(f)-length(replace(f,a[j],'')))/length(a[j])<>1 THEN RAISE EXCEPTION 'Contrato do importador divergente: %',j;END IF;
 f:=replace(f,a[j],b[j]);END LOOP;
 EXECUTE f;
 END IF;
 -- Reenvio dos mesmos CSVs: completar apenas separador ausente no pedido ainda vinculado ao lote original.
 SELECT pg_get_functiondef('public.bigmais_exp_atualizar_base_pedidos_v1(uuid,uuid,text,text,bigint,jsonb,text)'::regprocedure) INTO f;
 IF position('SET separadores=' in f)=0 THEN
 a:=ARRAY[$a$v_itens_conhecidos:=v_itens_conhecidos+(SELECT coalesce(sum(jsonb_array_length(x->'itens')),0)::int FROM jsonb_array_elements(v_lote) x);$a$];
 b:=ARRAY[$b$v_itens_conhecidos:=v_itens_conhecidos+(SELECT coalesce(sum(jsonb_array_length(x->'itens')),0)::int FROM jsonb_array_elements(v_lote) x);
     UPDATE bigmais_exp.pedidos_detalhes d SET separadores=nullif(btrim(x->'detalhes'->>'separadores'),'')
     FROM jsonb_array_elements(v_lote) x JOIN bigmais_exp.pedidos p ON p.loja_id=x->'pedido'->>'loja_id' AND p.pedido_id=x->'pedido'->>'pedido_id'
     WHERE d.pedido_pk=p.id AND p.ultima_importacao_id=v_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND d.separadores IS NULL
       AND jsonb_typeof(x->'detalhes'->'separadores')='string' AND length(btrim(x->'detalhes'->>'separadores')) BETWEEN 1 AND 500;$b$];
 IF (length(f)-length(replace(f,a[1],'')))/length(a[1])<>1 THEN RAISE EXCEPTION 'Contrato de reenvio divergente';END IF;
 EXECUTE replace(f,a[1],b[1]);
 END IF;
END $patch$;
