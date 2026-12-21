-- Cópia do SQL de desenvolvimento homologado, aplicada no Supabase oficial em 21/12/2026.
-- Perfis e contratos de cadastro comercial permanecem inalterados.
CREATE TABLE IF NOT EXISTS bigmais_exp.catalogo_departamentos_v1 (
  nome text PRIMARY KEY,
  criado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
  criado_por uuid NOT NULL
);
ALTER TABLE bigmais_exp.catalogo_departamentos_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bigmais_exp.catalogo_departamentos_v1 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_catalogo_departamento_criar_v1(p_nome text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE v_nome text;v_ja boolean;v_inseridos integer;
BEGIN
  IF auth.uid() IS NULL OR NOT bigmais_exp.pode_gerenciar_produtos_v1() THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Gestão de departamentos não autorizada';
  END IF;
  v_nome:=upper(btrim(regexp_replace(coalesce(p_nome,''),'[[:space:]]+',' ','g')));
  IF length(v_nome) NOT BETWEEN 2 AND 120
    OR v_nome ~ '[[:cntrl:]]' OR v_nome !~ '[[:alnum:]]'
  THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Informe nome válido de departamento (2 a 120 caracteres)';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM bigmais_exp.produtos p
    WHERE upper(btrim(p.departamento))=v_nome
  ) INTO v_ja;
  INSERT INTO bigmais_exp.catalogo_departamentos_v1(nome,criado_por)
  VALUES(v_nome,auth.uid()) ON CONFLICT (nome) DO NOTHING;
  GET DIAGNOSTICS v_inseridos=ROW_COUNT;
  RETURN jsonb_build_object('departamento',v_nome,'criado',(v_inseridos=1 AND NOT v_ja));
END;$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_catalogo_departamento_criar_v1(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_catalogo_departamento_criar_v1(text) TO authenticated;

-- A consulta utiliza departamentos dos produtos reais E da lista complementar,
-- inclusive os ainda sem produtos. A interface mantém os dois valores
-- canônicos do campo unidade: UNIDADE e PESO.
CREATE OR REPLACE FUNCTION public.bigmais_exp_catalogo_filtros_v1()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE v_d jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT bigmais_exp.pode_catalogo_exp() THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Catálogo não autorizado';
  END IF;
  SELECT coalesce(jsonb_agg(x.nome ORDER BY x.nome),'[]'::jsonb)
  INTO v_d
  FROM (
    SELECT DISTINCT upper(btrim(departamento)) nome
      FROM bigmais_exp.produtos WHERE nullif(btrim(departamento),'') IS NOT NULL
    UNION
    SELECT nome FROM bigmais_exp.catalogo_departamentos_v1
  ) x;
  RETURN jsonb_build_object(
    'departamentos',v_d,
    'unidades',jsonb_build_array('UNIDADE','PESO')
  );
END;$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_catalogo_filtros_v1() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_catalogo_filtros_v1() TO authenticated;
