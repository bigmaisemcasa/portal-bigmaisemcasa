-- Hotfix 7.3.3: evento de agenda para colega da loja permitida.
-- Não libera autorregistro funcional nem edições fora de eventos compartilhados.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE OR REPLACE FUNCTION bigmais_exp.registro_evento_destinatario_autorizado_v733(p_pessoa text,p_loja text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT
   bigmais_exp.registro_evento_proprio_autorizado_v1(p_pessoa,p_loja)
   OR (
     auth.uid() IS NOT NULL
     AND bigmais_exp.colaboradores_pode_v1('gerenciar_eventos',p_loja)
     AND bigmais_exp.colaboradores_pode_v1('consultar_colaboradores',p_loja)
     AND EXISTS (
       SELECT 1 FROM bigmais_exp.colaboradores_vinculos v
       JOIN bigmais_exp.entregadores e ON e.id=v.pessoa_id
       WHERE v.pessoa_id=p_pessoa AND v.loja_id=p_loja
         AND v.fim_vinculo IS NULL
         AND v.inicio_vinculo<=(now() AT TIME ZONE 'America/Sao_Paulo')::date
         AND e.status='Ativo'
         AND p_loja=ANY(e.lojas_funcionais)
     )
   );
$$;
REVOKE ALL ON FUNCTION bigmais_exp.registro_evento_destinatario_autorizado_v733(text,text)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE f text; antiga text:='bigmais_exp.registro_evento_proprio_autorizado_v1(';
 nova text:='bigmais_exp.registro_evento_destinatario_autorizado_v733(';
 assinatura text;
 quantidade int;
 esperado int;
BEGIN
 FOR assinatura,esperado IN
 SELECT x.assinatura,x.qtd FROM (VALUES
   ('bigmais_exp.colaboradores_registros_listar_v1(text)',3),
   ('bigmais_exp.colaboradores_registro_criar_v1(text,jsonb)',1),
   ('bigmais_exp.colaboradores_registro_alterar_v1(uuid,uuid,text,jsonb)',2),
   ('bigmais_exp.agenda_operacional_listar_v1(date,date,text,text)',2),
   ('bigmais_exp.agenda_evento_alterar_v1(uuid,uuid,date,text,text,text,text,text)',1)
 ) AS x(assinatura,qtd)
 LOOP
   SELECT pg_get_functiondef(to_regprocedure(assinatura)) INTO f;
   IF f IS NULL THEN
     RAISE EXCEPTION 'Contrato de evento ausente: %',assinatura;
   END IF;
   quantidade:=(length(f)-length(replace(f,antiga,'')))/length(antiga);
   IF quantidade<>esperado THEN
     RAISE EXCEPTION 'Contrato de evento alterado: %, esperado %, obtido %',
       assinatura,esperado,quantidade;
   END IF;
   EXECUTE replace(f,antiga,nova);
 END LOOP;
END $patch$;
COMMIT;
