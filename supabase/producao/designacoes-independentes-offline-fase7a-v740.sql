-- Fase 7A: impedir novo envio com pendências offline conhecidas.
-- Candidata: aplicar somente após 6C.5; a confirmação física continua obrigatória.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION bigmais_exp.producao_coletor_tem_pendencias_v740(p_separador uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 SELECT EXISTS (
  SELECT 1 FROM (
   SELECT DISTINCT ON (m.equipamento) m.equipamento,m.pendentes
   FROM bigmais_exp.producao_coletores_monitor_v1 m
   JOIN auth.sessions se ON se.id=m.sessao_id
   WHERE se.user_id=p_separador
   ORDER BY m.equipamento,m.ultima_comunicacao DESC NULLS FIRST
  ) atual WHERE atual.pendentes IS DISTINCT FROM 0
 );
$$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_coletor_tem_pendencias_v740(uuid)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('bigmais_exp.producao_gestao_complemento_v740(uuid,uuid,text,jsonb)'::regprocedure) INTO f;
 antigo:=$a$  reservada:=bigmais_exp.producao_reservar_complemento_v740($a$;
 novo:=$b$  -- A reconsulta idempotente de chave já consumida não é bloqueada.
  -- Um novo complemento não pode disputar execução com baixa offline conhecida.
  IF NOT EXISTS(
   SELECT 1 FROM bigmais_exp.producao_reservas_complemento_v740 z
   JOIN bigmais_exp.producao_designacao_itens di ON di.reserva_complemento_v740=z.chave
   WHERE z.chave=(p_dados->>'chave')::uuid AND z.item_id=item AND z.designacao_origem=did
    AND z.reservado_por=p_ator
  ) AND EXISTS(
   SELECT 1 FROM bigmais_exp.producao_designacoes d
   WHERE d.id=did
     AND bigmais_exp.producao_coletor_tem_pendencias_v740(d.separador_auth_id)
  ) THEN
   RAISE EXCEPTION 'Concilie as separações offline do colaborador antes de criar um complemento';
  END IF;
  reservada:=bigmais_exp.producao_reservar_complemento_v740($b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1
 THEN RAISE EXCEPTION 'Contrato de complemento 6C.5 divergente';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
COMMIT;
