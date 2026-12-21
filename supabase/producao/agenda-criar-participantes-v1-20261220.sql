-- Migração aplicada no Supabase oficial. Consulta autorizada de participantes disponíveis
-- e criação atômica de evento + participantes sem duplicidade de registros.
CREATE OR REPLACE FUNCTION public.bigmais_exp_agenda_participantes_opcoes_v1(
  p_pessoa text,p_loja text
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE v_opcoes jsonb;
BEGIN
  IF auth.uid() IS NULL OR nullif(btrim(p_pessoa),'') IS NULL OR nullif(btrim(p_loja),'') IS NULL
    OR NOT bigmais_exp.colaboradores_pode_v1('gerenciar_eventos',p_loja)
    OR NOT bigmais_exp.registro_evento_destinatario_autorizado_v733(p_pessoa,p_loja)
  THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Participantes não autorizados'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'nome',e.nome) ORDER BY e.nome),'[]'::jsonb)
  INTO v_opcoes
  FROM bigmais_exp.colaboradores_vinculos v
  JOIN bigmais_exp.entregadores e ON e.id=v.pessoa_id
  WHERE v.loja_id=p_loja AND v.fim_vinculo IS NULL
    AND v.inicio_vinculo<=(now() AT TIME ZONE 'America/Sao_Paulo')::date
    AND e.status='Ativo' AND p_loja=ANY(e.lojas_funcionais)
    AND e.id<>p_pessoa;
  RETURN coalesce(v_opcoes,'[]'::jsonb);
END; $$;
REVOKE ALL ON FUNCTION public.bigmais_exp_agenda_participantes_opcoes_v1(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_agenda_participantes_opcoes_v1(text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_evento_criar_com_participantes_v1(
  p_pessoa text,p_dados jsonb,p_pessoas jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
 v_result jsonb;v_registro uuid;v_loja text;v_id text;
BEGIN
  IF auth.uid() IS NULL OR p_pessoa IS NULL OR p_dados IS NULL
     OR p_pessoas IS NULL OR jsonb_typeof(p_pessoas)<>'array'
     OR jsonb_array_length(p_pessoas)>30 OR
     (p_dados->>'compartilhar_agenda') IS DISTINCT FROM 'true'
  THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Evento ou participantes inválidos'; END IF;

  -- A função já existente faz todas as verificações de datas, perfil, pessoa e loja.
  -- O evento e seus participantes entram na MESMA transação do PostgreSQL.
  v_result:=bigmais_exp.colaboradores_registro_criar_v1(p_pessoa,p_dados);
  v_registro:=(v_result->>'id')::uuid;
  IF v_registro IS NULL THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Evento não confirmado'; END IF;
  SELECT loja_id INTO v_loja FROM bigmais_exp.colaboradores_registros
  WHERE id=v_registro AND pessoa_id=p_pessoa AND excluido_em IS NULL
    AND compartilhar_agenda FOR UPDATE;
  IF v_loja IS NULL OR NOT bigmais_exp.colaboradores_pode_v1('gerenciar_eventos',v_loja)
     OR NOT bigmais_exp.registro_evento_destinatario_autorizado_v733(p_pessoa,v_loja)
  THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Vínculo de participantes não autorizado'; END IF;
  -- Verifica formato antes de depender de deduplicação da chave única.
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_pessoas) x WHERE jsonb_typeof(x.value)<>'string')
    OR (SELECT count(*) FROM jsonb_array_elements_text(p_pessoas))<>
       (SELECT count(DISTINCT value) FROM jsonb_array_elements_text(p_pessoas))
  THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Participantes duplicados ou inválidos'; END IF;
  FOR v_id IN SELECT value FROM jsonb_array_elements_text(p_pessoas)
  LOOP
    IF v_id=p_pessoa OR length(v_id)>160 OR NOT EXISTS(
      SELECT 1 FROM bigmais_exp.colaboradores_vinculos v
      JOIN bigmais_exp.entregadores e ON e.id=v.pessoa_id
      WHERE v.loja_id=v_loja AND v.pessoa_id=v_id AND v.fim_vinculo IS NULL
        AND v.inicio_vinculo<=(now() AT TIME ZONE 'America/Sao_Paulo')::date
        AND e.status='Ativo' AND v_loja=ANY(e.lojas_funcionais)
    ) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Participante fora da loja ou inativo'; END IF;
  END LOOP;
  INSERT INTO bigmais_exp.agenda_participantes_v1(evento_id,pessoa_id,criado_por)
    SELECT v_registro,value,auth.uid() FROM jsonb_array_elements_text(p_pessoas);
  RETURN v_result||jsonb_build_object('participantes',jsonb_array_length(p_pessoas));
END; $$;
REVOKE ALL ON FUNCTION public.bigmais_exp_evento_criar_com_participantes_v1(text,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_evento_criar_com_participantes_v1(text,jsonb,jsonb) TO authenticated;
