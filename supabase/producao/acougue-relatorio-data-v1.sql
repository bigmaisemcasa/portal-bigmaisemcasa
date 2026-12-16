-- Consulta de conferência por previsão, somente para a gestão já autorizada.
-- Mantém os filtros de loja, permissões, canal, snapshots e a consulta operacional padrão.
DO $relatorio$
DECLARE f text; anterior text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure) INTO f;
 anterior:=$a$IF p_operacao='listar' AND gestor THEN
  IF (p_dados-ARRAY['pedido'])<>'{}' OR coalesce(p_dados->>'pedido','') !~ '^[0-9]{0,24}$' THEN RAISE EXCEPTION 'Pedido inválido';END IF;$a$;
 novo:=$b$IF p_operacao='listar' AND gestor THEN
  IF (p_dados-ARRAY['pedido','data'])<>'{}' OR coalesce(p_dados->>'pedido','') !~ '^[0-9]{0,24}$' THEN RAISE EXCEPTION 'Pedido inválido';END IF;
  IF p_dados ? 'data' THEN
   IF coalesce(p_dados->>'data','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR coalesce(p_dados->>'pedido','')<>'' THEN RAISE EXCEPTION 'Data de relatório inválida';END IF;
   PERFORM (p_dados->>'data')::date;
  END IF;$b$;
 IF strpos(f,anterior)=0 THEN RAISE EXCEPTION 'Consulta gestão divergente';END IF;
 f:=replace(f,anterior,novo);
 anterior:=$a$AND (coalesce(p_dados->>'pedido','')='' AND (d.finalizado_em IS NULL OR d.finalizado_em >= date_trunc('day',now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo') OR (CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'pedido_id') ELSE p.pedido_id END)=p_dados->>'pedido');$a$;
 novo:=$b$AND (CASE WHEN p_dados ? 'data' THEN (CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'data_prevista')::date ELSE p.data_prevista END)=(p_dados->>'data')::date
  ELSE (coalesce(p_dados->>'pedido','')='' AND (d.finalizado_em IS NULL OR d.finalizado_em >= date_trunc('day',now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo') OR (CASE WHEN snap.j IS NOT NULL THEN (snap.j->>'pedido_id') ELSE p.pedido_id END)=p_dados->>'pedido') END);$b$;
 IF strpos(f,anterior)=0 THEN RAISE EXCEPTION 'Filtro gestão divergente';END IF;
 f:=replace(f,anterior,novo);
 anterior:=$a$'modo','GESTAO_ACOUGUE','homologacao',true,'itens',r,$a$;
 IF strpos(f,anterior)=0 THEN RAISE EXCEPTION 'Resposta gestão divergente';END IF;
 f:=replace(f,anterior,$b$'modo','GESTAO_ACOUGUE','homologacao',true,'itens',r,'data_relatorio',p_dados->>'data',$b$);
 EXECUTE f;
 SELECT pg_get_functiondef('bigmais_exp.acougue_avulsas_v1(uuid,uuid,text,jsonb,text)'::regprocedure) INTO f;
 anterior:=$a$IF p_operacao='avulsas' THEN
  IF (p_dados-ARRAY['pedido'])<>'{}' OR coalesce(p_dados->>'pedido','') !~ '^[0-9]{0,24}$' THEN RAISE EXCEPTION 'Pedido inválido';END IF;$a$;
 novo:=$b$IF p_operacao='avulsas' THEN
  IF (p_dados-ARRAY['pedido','data'])<>'{}' OR coalesce(p_dados->>'pedido','') !~ '^[0-9]{0,24}$' THEN RAISE EXCEPTION 'Pedido inválido';END IF;
  IF p_dados ? 'data' THEN
   IF p_canal<>'GESTAO' OR coalesce(p_dados->>'data','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR coalesce(p_dados->>'pedido','')<>'' THEN RAISE EXCEPTION 'Data de relatório inválida';END IF;
   PERFORM (p_dados->>'data')::date;
  END IF;$b$;
 IF strpos(f,anterior)=0 THEN RAISE EXCEPTION 'Consulta avulsa divergente';END IF;
 f:=replace(f,anterior,novo);
 anterior:=$a$AND (coalesce(p_dados->>'pedido','')<>'' AND v.pedido_id=p_dados->>'pedido' OR coalesce(p_dados->>'pedido','')='' AND (v.situacao='PENDENTE' OR (v.criado_em AT TIME ZONE 'America/Sao_Paulo')::date=(now() AT TIME ZONE 'America/Sao_Paulo')::date));$a$;
 novo:=$b$AND (CASE WHEN p_dados ? 'data' THEN coalesce((SELECT min(p.data_prevista) FROM bigmais_exp.pedidos p WHERE p.pedido_id=v.pedido_id AND p.loja_id=v.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL HAVING count(DISTINCT p.data_prevista)=1),(v.criado_em AT TIME ZONE 'America/Sao_Paulo')::date)=(p_dados->>'data')::date
  ELSE (coalesce(p_dados->>'pedido','')<>'' AND v.pedido_id=p_dados->>'pedido' OR coalesce(p_dados->>'pedido','')='' AND (v.situacao='PENDENTE' OR (v.criado_em AT TIME ZONE 'America/Sao_Paulo')::date=(now() AT TIME ZONE 'America/Sao_Paulo')::date)) END);$b$;
 IF strpos(f,anterior)=0 THEN RAISE EXCEPTION 'Filtro avulsa divergente';END IF;
 f:=replace(f,anterior,novo);
 anterior:=$a$'modo','AVULSAS_ACOUGUE','homologacao',true,'avulsas',r,$a$;
 IF strpos(f,anterior)=0 THEN RAISE EXCEPTION 'Resposta avulsa divergente';END IF;
 f:=replace(f,anterior,$b$'modo','AVULSAS_ACOUGUE','homologacao',true,'avulsas',r,'data_relatorio',p_dados->>'data',$b$);
 EXECUTE f;
END $relatorio$;
