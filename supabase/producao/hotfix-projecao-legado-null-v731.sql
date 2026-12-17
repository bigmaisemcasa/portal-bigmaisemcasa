BEGIN;
SET LOCAL lock_timeout='3s';
DO $fix$
DECLARE f text; velho text:=$a$OR situacao_designacao='CANCELADA' OR ativo IS FALSE))$a$;
novo text:=$b$OR coalesce(situacao_designacao='CANCELADA',false) OR ativo IS FALSE))$b$;
BEGIN
SELECT pg_get_functiondef('bigmais_exp.producao_projetar_envios_v731(jsonb,boolean)'::regprocedure) INTO f;
IF (length(f)-length(replace(f,velho,'')))/length(velho)<>1 THEN
 RAISE EXCEPTION 'Contrato de filtro divergente';END IF;
EXECUTE replace(f,velho,novo);
END $fix$;
COMMIT;