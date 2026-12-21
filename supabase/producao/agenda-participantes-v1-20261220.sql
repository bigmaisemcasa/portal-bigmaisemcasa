-- Migração aplicada no Supabase oficial: participantes adicionais de eventos; o colaborador principal
-- continua armazenado em colaboradores_registros.pessoa_id.
CREATE TABLE IF NOT EXISTS bigmais_exp.agenda_participantes_v1 (
  evento_id uuid NOT NULL REFERENCES bigmais_exp.colaboradores_registros(id) ON DELETE CASCADE,
  pessoa_id text NOT NULL REFERENCES bigmais_exp.entregadores(id) ON DELETE RESTRICT,
  criado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
  criado_por uuid NOT NULL,
  PRIMARY KEY (evento_id,pessoa_id)
);
CREATE INDEX IF NOT EXISTS agenda_participantes_v1_pessoa_idx
  ON bigmais_exp.agenda_participantes_v1(pessoa_id,evento_id);
ALTER TABLE bigmais_exp.agenda_participantes_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bigmais_exp.agenda_participantes_v1 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_agenda_participantes_v1(
  p_registro uuid, p_acao text DEFAULT 'consultar',
  p_pessoas jsonb DEFAULT '[]'::jsonb, p_revisao uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
  v_evento bigmais_exp.colaboradores_registros%ROWTYPE;
  v_principal text;
  v_autoriza boolean;
  v_edita boolean;
  v_pessoa text;
  v_id uuid;
  v_equipe jsonb;
  v_participantes jsonb;
  v_revisao uuid;
BEGIN
  IF auth.uid() IS NULL OR p_registro IS NULL OR p_acao NOT IN ('consultar','salvar') THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Evento não autorizado';
  END IF;
  SELECT * INTO v_evento FROM bigmais_exp.colaboradores_registros
    WHERE id=p_registro AND excluido_em IS NULL;
  IF NOT FOUND OR NOT v_evento.compartilhar_agenda
    OR v_evento.tipo NOT IN ('reuniao','alinhamento','treinamento','reconhecimento','compromisso','demanda')
  THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Evento indisponível'; END IF;
  v_autoriza:=bigmais_exp.colaboradores_pode_v1('consultar_agenda',v_evento.loja_id);
  IF NOT v_autoriza THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Consulta de agenda não autorizada';
  END IF;
  v_edita:=bigmais_exp.colaboradores_pode_v1('gerenciar_eventos',v_evento.loja_id)
    AND (bigmais_exp.registro_colaborador_alvo_v1(v_evento.pessoa_id)
      OR bigmais_exp.registro_evento_destinatario_autorizado_v733(v_evento.pessoa_id,v_evento.loja_id))
    AND v_evento.data_inicio >= (now() AT TIME ZONE 'America/Sao_Paulo')::date;

  IF p_acao='salvar' THEN
    IF NOT v_edita OR p_revisao IS NULL OR p_pessoas IS NULL
      OR jsonb_typeof(p_pessoas)<>'array' OR jsonb_array_length(p_pessoas)>30 THEN
      RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Participantes não autorizados';
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_registro::text));
    SELECT * INTO v_evento FROM bigmais_exp.colaboradores_registros
      WHERE id=p_registro AND excluido_em IS NULL FOR UPDATE;
    IF v_evento.agenda_revisao IS DISTINCT FROM p_revisao THEN
      RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Evento atualizado por outra pessoa. Reabra os detalhes.';
    END IF;
    FOR v_pessoa IN SELECT value #>> '{}' FROM jsonb_array_elements(p_pessoas)
    LOOP
      IF v_pessoa IS NULL OR length(v_pessoa)>160 OR v_pessoa=v_evento.pessoa_id
        OR NOT EXISTS (
          SELECT 1 FROM bigmais_exp.colaboradores_vinculos v
          JOIN bigmais_exp.entregadores e ON e.id=v.pessoa_id
          WHERE v.pessoa_id=v_pessoa AND v.loja_id=v_evento.loja_id
            AND v.fim_vinculo IS NULL AND v.inicio_vinculo<=current_date
            AND e.status='Ativo' AND v.loja_id=ANY(e.lojas_funcionais)
        ) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Participante inválido ou fora da loja do evento'; END IF;
    END LOOP;
    IF (SELECT count(*) FROM jsonb_array_elements_text(p_pessoas))<>
       (SELECT count(DISTINCT value) FROM jsonb_array_elements_text(p_pessoas)) THEN
      RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Participantes duplicados';
    END IF;
    DELETE FROM bigmais_exp.agenda_participantes_v1 WHERE evento_id=p_registro;
    INSERT INTO bigmais_exp.agenda_participantes_v1(evento_id,pessoa_id,criado_por)
      SELECT p_registro,value,auth.uid() FROM jsonb_array_elements_text(p_pessoas);
    UPDATE bigmais_exp.colaboradores_registros SET agenda_revisao=gen_random_uuid(),
      alterado_em=clock_timestamp() WHERE id=p_registro RETURNING agenda_revisao INTO v_revisao;
  ELSE
    v_revisao:=v_evento.agenda_revisao;
  END IF;
  SELECT e.nome INTO v_principal FROM bigmais_exp.entregadores e WHERE e.id=v_evento.pessoa_id;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'nome',e.nome) ORDER BY e.nome),'[]'::jsonb)
    INTO v_participantes
    FROM bigmais_exp.agenda_participantes_v1 ap
    JOIN bigmais_exp.entregadores e ON e.id=ap.pessoa_id WHERE ap.evento_id=p_registro;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'nome',e.nome) ORDER BY e.nome),'[]'::jsonb)
    INTO v_equipe
    FROM bigmais_exp.colaboradores_vinculos v
    JOIN bigmais_exp.entregadores e ON e.id=v.pessoa_id
    WHERE v.loja_id=v_evento.loja_id AND v.fim_vinculo IS NULL
      AND v.inicio_vinculo<=current_date AND e.status='Ativo'
      AND v.loja_id=ANY(e.lojas_funcionais) AND e.id<>v_evento.pessoa_id
      AND v_edita;
  RETURN jsonb_build_object('registro',p_registro,'principal',v_principal,'principal_id',v_evento.pessoa_id,
    'participantes',v_participantes,'disponiveis',v_equipe,'pode_editar',v_edita,
    'revisao',v_revisao,'loja',v_evento.loja_id);
END;
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_agenda_participantes_v1(uuid,text,jsonb,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_agenda_participantes_v1(uuid,text,jsonb,uuid) TO authenticated;