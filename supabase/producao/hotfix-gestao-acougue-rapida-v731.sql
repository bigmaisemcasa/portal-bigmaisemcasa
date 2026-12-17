-- 7.3.1: gestão de açougue não deve carregar toda a produção para listar os envios.
-- Deriva o estado diretamente da baixa física e do cabeçalho, sem recalcular
-- uma designação encerrada após mudanças comerciais.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure) INTO f;
 antigo:=$a$  r:=public.bigmais_exp_producao_consulta_v2(p_auth_id,p_session_id,'designacoes');
  SELECT coalesce(jsonb_agg(jsonb_build_object($a$;
 novo:=$b$  -- A consulta de gestão usa somente os envios do açougue.
  -- Evita a varredura global de itens comerciais a cada atualização.
  SELECT coalesce(jsonb_agg(jsonb_build_object($b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1
 THEN RAISE EXCEPTION 'Ponto de consulta de gestão divergente';END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$ELSE coalesce((SELECT x->>'situacao_separacao' FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=d.id::text AND x->>'item_id'=di.item_id::text LIMIT 1),'REVISAR') END$a$;
 novo:=$b$ELSE CASE
    WHEN p.status_origem='CANCELADO' OR NOT di.ativo OR di.origem_superada THEN 'CANCELADA'
    WHEN di.concluido_em IS NOT NULL THEN CASE
      WHEN di.quantidade_separada>=di.quantidade THEN 'SEPARADO'
      ELSE 'DIVERGENCIA' END
    WHEN di.iniciado_em IS NOT NULL THEN 'EM_SEPARACAO'
    ELSE 'DESIGNADO' END END$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1
 THEN RAISE EXCEPTION 'Ponto de situação física divergente';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;