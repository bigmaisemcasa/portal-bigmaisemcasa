-- Hotfix 7.3.1: limite de 2 horas para sugestão aguardando atendimento.
-- Não afeta sugestões já aprovadas, preparadas ou resolvidas.
BEGIN;
SET LOCAL lock_timeout='3s';
ALTER TABLE bigmais_exp.producao_acougue_sugestoes
 ADD COLUMN IF NOT EXISTS expirou_automaticamente_em timestamptz;

ALTER TABLE bigmais_exp.producao_acougue_sugestoes DROP CONSTRAINT acougue_decisao_auditavel;
ALTER TABLE bigmais_exp.producao_acougue_sugestoes
 ADD CONSTRAINT acougue_decisao_auditavel CHECK(
   (decisao_cliente='AGUARDANDO' AND decisao_em IS NULL AND decisao_por IS NULL AND expirou_automaticamente_em IS NULL)
   OR (
     decisao_cliente IN ('APROVADA','RECUSADA') AND decisao_em IS NOT NULL
     AND (
       (decisao_por IS NOT NULL AND expirou_automaticamente_em IS NULL)
       OR (decisao_cliente='RECUSADA' AND decisao_por IS NULL
           AND expirou_automaticamente_em IS NOT NULL
           AND decisao_em=expirou_automaticamente_em
           AND situacao='INDISPONIVEL' AND concluido_em IS NOT NULL
           AND quantidade_autorizada IS NULL AND observacao_autorizada IS NULL)
     )
   )
 );

CREATE INDEX IF NOT EXISTS acougue_prazo_cliente_v731
 ON bigmais_exp.producao_acougue_sugestoes(criado_em,id)
 WHERE situacao='PENDENTE' AND decisao_cliente='AGUARDANDO';

CREATE OR REPLACE FUNCTION bigmais_exp.acougue_expirar_aguardando_v731()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v_total integer;
BEGIN
 WITH vencidas AS (
  SELECT s.id FROM bigmais_exp.producao_acougue_sugestoes s
  WHERE s.situacao='PENDENTE' AND s.decisao_cliente='AGUARDANDO'
    AND s.criado_em <= clock_timestamp()-interval '2 hours'
  ORDER BY s.criado_em,s.id
  LIMIT 200 FOR UPDATE SKIP LOCKED
 )
 UPDATE bigmais_exp.producao_acougue_sugestoes s
 SET decisao_cliente='RECUSADA',decisao_em=clock_timestamp(),
     decisao_por=NULL,quantidade_autorizada=NULL,observacao_autorizada=NULL,
     situacao='INDISPONIVEL',concluido_em=clock_timestamp(),concluido_por=NULL,
     expirou_automaticamente_em=clock_timestamp()
 FROM vencidas v WHERE s.id=v.id AND s.situacao='PENDENTE'
   AND s.decisao_cliente='AGUARDANDO';
 GET DIAGNOSTICS v_total=ROW_COUNT;
 RETURN v_total;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.acougue_expirar_aguardando_v731()
 FROM PUBLIC,anon,authenticated,service_role;

-- Impede novo envio vinculado a uma sugestão já expirada.
-- Uma nova necessidade será tratada pela sugestão AVULSA, separada da designação.
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure) INTO f;
 antigo:=$a$  IF gestor AND (i.concluido_em IS NULL OR coalesce(i.quantidade_separada,0)>=i.quantidade) THEN RAISE EXCEPTION 'Registre a falta do original antes de sugerir';END IF;$a$;
 novo:=$b$  IF gestor AND p_operacao='enviar' AND EXISTS(
     SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes venc
     WHERE venc.designacao_id=did AND venc.item_id=iid AND venc.expirou_automaticamente_em IS NOT NULL
  ) THEN RAISE EXCEPTION 'Prazo de 2 horas encerrado. Envie uma sugestão avulsa manualmente';END IF;
  IF gestor AND (i.concluido_em IS NULL OR coalesce(i.quantidade_separada,0)>=i.quantidade) THEN RAISE EXCEPTION 'Registre a falta do original antes de sugerir';END IF;$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN
  RAISE EXCEPTION 'Contrato do açougue divergente; migração interrompida';
 END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$  IF p_dados->>'decisao'='APROVADA' THEN
   IF coalesce(p_dados->>'quantidade_autorizada'$a$;
 novo:=$b$  IF p_dados->>'decisao'='APROVADA' AND sug.decisao_cliente='AGUARDANDO'
    AND sug.criado_em <= clock_timestamp()-interval '2 hours' THEN
    RAISE EXCEPTION 'Sugestão vencida após 2 horas sem resposta; utilize a opção avulsa';
  END IF;
  IF p_dados->>'decisao'='APROVADA' THEN
   IF coalesce(p_dados->>'quantidade_autorizada'$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN
  RAISE EXCEPTION 'Contrato de decisão do açougue divergente'; END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;
