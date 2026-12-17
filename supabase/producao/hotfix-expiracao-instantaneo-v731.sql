BEGIN; SET LOCAL lock_timeout='3s';
DO $fix$
DECLARE f text;
BEGIN
 SELECT pg_get_functiondef('bigmais_exp.acougue_expirar_aguardando_v731()'::regprocedure) INTO f;
 IF strpos(f,'decisao_em=clock_timestamp()')=0 OR
    strpos(f,'expirou_automaticamente_em=clock_timestamp()')=0 THEN
  RAISE EXCEPTION 'Contrato de expiração divergente';
 END IF;
 -- Todos os horários da decisão automática devem ser idênticos para o CHECK de auditoria.
 EXECUTE replace(f,'clock_timestamp()','statement_timestamp()');
END $fix$;
COMMIT;