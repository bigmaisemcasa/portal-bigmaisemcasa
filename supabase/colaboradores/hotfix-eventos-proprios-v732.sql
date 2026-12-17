-- Hotfix 7.3.2: autorizar apenas eventos de agenda no próprio cadastro.
-- Não altera a proteção contra autorregistro de férias, advertências,
-- atestados, feedback privado ou outros dados funcionais.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE OR REPLACE FUNCTION bigmais_exp.registro_evento_proprio_autorizado_v1(p_pessoa text,p_loja text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT auth.uid() IS NOT NULL
  AND EXISTS (
   SELECT 1
   FROM bigmais_exp.acessos_entregador_exp ae
   JOIN bigmais_exp.acessos_auth_exp a ON a.auth_id=ae.auth_id
   JOIN bigmais_exp.colaboradores_vinculos v ON v.pessoa_id=ae.entregador_id
   JOIN bigmais_exp.entregadores e ON e.id=ae.entregador_id
   WHERE ae.auth_id=auth.uid() AND ae.entregador_id=p_pessoa
     AND a.ativo AND v.loja_id=p_loja AND v.fim_vinculo IS NULL
     AND v.inicio_vinculo<=(now() AT TIME ZONE 'America/Sao_Paulo')::date
     AND e.status='Ativo' AND p_loja=ANY(e.lojas_funcionais)
  )
  AND bigmais_exp.colaboradores_pode_v1('gerenciar_eventos',p_loja);
$$;
REVOKE ALL ON FUNCTION bigmais_exp.registro_evento_proprio_autorizado_v1(text,text)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE f text; original text; novo text; n integer;
BEGIN
 -- Exibir gerenciar_eventos na ficha própria somente se houver permissão
 -- real por loja e sessão. Outras categorias permanecem bloqueadas.
 SELECT pg_get_functiondef('bigmais_exp.colaboradores_registros_listar_v1(text)'::regprocedure) INTO f;
 original:=$old$and (pode or c.codigo in ('consultar_agenda','consultar_ferias_folgas'))$old$;
 novo:=$new$and (pode or c.codigo in ('consultar_agenda','consultar_ferias_folgas')
    or (c.codigo='gerenciar_eventos'
        and bigmais_exp.registro_evento_proprio_autorizado_v1(p_pessoa,v.loja_id)))$new$;
 IF (length(f)-length(replace(f,original,'')))/length(original)<>1 THEN RAISE EXCEPTION 'Contrato de ações do colaborador mudou';END IF;
 f:=replace(f,original,novo);
 original:=$old$bigmais_exp.registro_pode_alterar_v1(r,pode,acoes)$old$;
 novo:=$new$bigmais_exp.registro_pode_alterar_v1(r,
    pode OR (r.compartilhar_agenda AND r.tipo IN ('reuniao','alinhamento','treinamento','reconhecimento','compromisso','demanda')
     AND bigmais_exp.registro_evento_proprio_autorizado_v1(r.pessoa_id,r.loja_id)),acoes)$new$;
 n:=(length(f)-length(replace(f,original,'')))/length(original);
 IF n<>2 THEN RAISE EXCEPTION 'Contrato de edição de registros mudou: %',n;END IF;
 EXECUTE replace(f,original,novo);

 -- Criar o evento próprio exige agenda compartilhada, ausência de observação
 -- privada, permissão de eventos e vínculo do próprio usuário à ficha.
 SELECT pg_get_functiondef('bigmais_exp.colaboradores_registro_criar_v1(text,jsonb)'::regprocedure) INTO f;
 original:=$old$not bigmais_exp.registro_colaborador_alvo_v1(p_pessoa)$old$;
 novo:=$new$not (bigmais_exp.registro_colaborador_alvo_v1(p_pessoa)
   OR (compartilhar AND t IN ('reuniao','alinhamento','treinamento','reconhecimento','compromisso','demanda')
     AND obs='' AND bigmais_exp.registro_evento_proprio_autorizado_v1(p_pessoa,v.loja_id)))$new$;
 IF (length(f)-length(replace(f,original,'')))/length(original)<>1 THEN RAISE EXCEPTION 'Contrato de criação de registros mudou';END IF;
 EXECUTE replace(f,original,novo);

 -- Edição e exclusão: somente para evento de agenda, nunca registros privados.
 SELECT pg_get_functiondef('bigmais_exp.colaboradores_registro_alterar_v1(uuid,uuid,text,jsonb)'::regprocedure) INTO f;
 original:=$old$or not bigmais_exp.registro_colaborador_alvo_v1(pessoa) then raise exception using errcode='42501',message='Registro não autorizado.';end if;$old$;
 novo:=$new$or not (bigmais_exp.registro_colaborador_alvo_v1(pessoa)
   OR (r.compartilhar_agenda AND r.tipo IN ('reuniao','alinhamento','treinamento','reconhecimento','compromisso','demanda')
     AND bigmais_exp.registro_evento_proprio_autorizado_v1(pessoa,r.loja_id)))
 then raise exception using errcode='42501',message='Registro não autorizado.';end if;$new$;
 IF (length(f)-length(replace(f,original,'')))/length(original)<>1 THEN RAISE EXCEPTION 'Contrato de alteração de registros mudou';END IF;
 f:=replace(f,original,novo);
 original:=$old$ if not coalesce(acao=any(acoes),false)$old$;
 novo:=$new$ if bigmais_exp.registro_evento_proprio_autorizado_v1(pessoa,r.loja_id)
   and not bigmais_exp.registro_colaborador_alvo_v1(pessoa)
   and (compartilhar IS DISTINCT FROM TRUE
     OR t NOT IN ('reuniao','alinhamento','treinamento','reconhecimento','compromisso','demanda')
     OR obs<>'') then
   raise exception using errcode='42501',message='Evento próprio permite somente registro compartilhado, sem observação privada.';
 end if;
 if not coalesce(acao=any(acoes),false)$new$;
 IF (length(f)-length(replace(f,original,'')))/length(original)<>1 THEN RAISE EXCEPTION 'Contrato de edição de eventos mudou';END IF;
 EXECUTE replace(f,original,novo);

 -- Agenda operacional: os eventos próprios continuam com revisão e edição
 -- exclusivamente para o usuário autorizado.
 SELECT pg_get_functiondef('bigmais_exp.agenda_operacional_listar_v1(date,date,text,text)'::regprocedure) INTO f;
 original:=$old$bigmais_exp.registro_colaborador_alvo_v1(r.pessoa_id)$old$;
 novo:=$new$(bigmais_exp.registro_colaborador_alvo_v1(r.pessoa_id)
  OR (r.compartilhar_agenda
    AND r.tipo IN ('reuniao','alinhamento','treinamento','reconhecimento','compromisso','demanda')
    AND bigmais_exp.registro_evento_proprio_autorizado_v1(r.pessoa_id,r.loja_id)))$new$;
 n:=(length(f)-length(replace(f,original,'')))/length(original);
 IF n<>2 THEN RAISE EXCEPTION 'Contrato da agenda mudou: %',n;END IF;
 EXECUTE replace(f,original,novo);

 SELECT pg_get_functiondef('bigmais_exp.agenda_evento_alterar_v1(uuid,uuid,date,text,text,text,text,text)'::regprocedure) INTO f;
 original:=$old$or not bigmais_exp.registro_colaborador_alvo_v1(pessoa)$old$;
 novo:=$new$or not (bigmais_exp.registro_colaborador_alvo_v1(pessoa)
  OR (r.compartilhar_agenda
    AND r.tipo IN ('reuniao','alinhamento','treinamento','reconhecimento','compromisso','demanda')
    AND bigmais_exp.registro_evento_proprio_autorizado_v1(pessoa,r.loja_id)))$new$;
 IF (length(f)-length(replace(f,original,'')))/length(original)<>1 THEN RAISE EXCEPTION 'Contrato de alteração na agenda mudou';END IF;
 EXECUTE replace(f,original,novo);
END $patch$;
COMMIT;
