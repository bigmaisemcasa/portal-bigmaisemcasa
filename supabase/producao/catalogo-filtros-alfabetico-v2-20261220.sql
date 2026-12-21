-- Catálogo v2: filtros reais de departamento/unidade, ordenação alfabética
-- e paginação por descrição, SKU e id. Apenas ambiente experimental.
-- O cadastro, os pedidos e as composições anteriores permanecem inalterados.
CREATE OR REPLACE FUNCTION public.bigmais_exp_catalogo_filtros_v1()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE v_d jsonb; v_u jsonb;
BEGIN
  IF NOT bigmais_exp.pode_catalogo_exp() THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Catálogo não autorizado';
  END IF;
  SELECT coalesce(jsonb_agg(x.departamento ORDER BY x.departamento),'[]'::jsonb)
    INTO v_d FROM (SELECT DISTINCT upper(btrim(departamento)) departamento
      FROM bigmais_exp.produtos WHERE nullif(btrim(departamento),'') IS NOT NULL) x;
  SELECT coalesce(jsonb_agg(x.unidade ORDER BY x.unidade),'[]'::jsonb)
    INTO v_u FROM (SELECT DISTINCT upper(btrim(unidade)) unidade
      FROM bigmais_exp.produtos WHERE nullif(btrim(unidade),'') IS NOT NULL) x;
  RETURN jsonb_build_object('departamentos',v_d,'unidades',v_u);
END; $$;
REVOKE ALL ON FUNCTION public.bigmais_exp_catalogo_filtros_v1() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_catalogo_filtros_v1() TO authenticated;

CREATE OR REPLACE FUNCTION public.bigmais_exp_consultar_catalogo_v2(
 p_modo text DEFAULT 'TODOS',
 p_busca text DEFAULT NULL,
 p_departamento text DEFAULT NULL,
 p_unidade text DEFAULT NULL,
 p_limite integer DEFAULT 25,
 p_cursor_descricao text DEFAULT NULL,
 p_cursor_sku text DEFAULT NULL,
 p_cursor_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
 v_busca text; v_norm text; v_depto text; v_unidade text; v_resultado jsonb;
BEGIN
  IF NOT bigmais_exp.pode_catalogo_exp() THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Catálogo não autorizado';
  END IF;
  IF p_modo IS NULL OR p_modo NOT IN ('TODOS','SKU','EAN','DESCRICAO')
    OR length(coalesce(p_busca,''))>160 OR length(coalesce(p_departamento,''))>120
    OR length(coalesce(p_unidade,''))>80 OR p_limite IS NULL OR p_limite NOT BETWEEN 1 AND 100
    OR ((p_cursor_descricao IS NULL)::int + (p_cursor_sku IS NULL)::int + (p_cursor_id IS NULL)::int) NOT IN (0,3)
    OR length(coalesce(p_cursor_descricao,''))>240
    OR length(coalesce(p_cursor_sku,''))>160 OR length(coalesce(p_cursor_id,''))>160
  THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Filtros de catálogo ou paginação inválidos';
  END IF;
  v_busca := nullif(btrim(p_busca),'');
  v_norm := bigmais_exp.normalizar_codigo_produto_exp(v_busca);
  v_depto := nullif(upper(btrim(p_departamento)),'');
  v_unidade := nullif(upper(btrim(p_unidade)),'');
  IF p_modo <> 'TODOS' AND v_busca IS NULL THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Informe um termo para pesquisar por SKU, EAN ou descrição';
  END IF;

  WITH filtrados AS MATERIALIZED (
    SELECT x.id,x.sku,x.ean,x.descricao,x.unidade,x.departamento
    FROM bigmais_exp.produtos x
    WHERE (v_depto IS NULL OR upper(btrim(x.departamento))=v_depto)
      AND (v_unidade IS NULL OR upper(btrim(x.unidade))=v_unidade)
      AND (
        v_busca IS NULL
        OR (p_modo IN ('TODOS','SKU') AND bigmais_exp.normalizar_codigo_produto_exp(x.sku)=v_norm)
        OR (p_modo IN ('TODOS','EAN') AND bigmais_exp.normalizar_codigo_produto_exp(x.ean)=v_norm)
        OR (p_modo IN ('TODOS','DESCRICAO') AND strpos(lower(x.descricao),lower(v_busca))>0)
      )
  ), proximos AS MATERIALIZED (
    SELECT f.* FROM filtrados f
    WHERE p_cursor_id IS NULL
      OR (lower(btrim(f.descricao)),f.sku,f.id)
           > (lower(btrim(p_cursor_descricao)),p_cursor_sku,p_cursor_id)
    ORDER BY lower(btrim(f.descricao)),f.sku,f.id
    LIMIT p_limite+1
  ), pagina AS MATERIALIZED (
    SELECT * FROM proximos
    ORDER BY lower(btrim(descricao)),sku,id LIMIT p_limite
  )
  SELECT jsonb_build_object(
    'total',(SELECT count(*) FROM filtrados),
    'registros',(SELECT coalesce(jsonb_agg(
       bigmais_exp.projetar_produto_exp(p.sku,p.ean,p.descricao,p.unidade,p.departamento)
       || jsonb_build_object('id',p.id)
       ORDER BY lower(btrim(p.descricao)),p.sku,p.id),'[]'::jsonb)
       FROM pagina p),
    'proximoCursor',CASE WHEN (SELECT count(*) FROM proximos)>p_limite
      THEN (SELECT jsonb_build_object('descricao',p.descricao,'sku',p.sku,'id',p.id)
            FROM pagina p ORDER BY lower(btrim(p.descricao)) DESC,p.sku DESC,p.id DESC LIMIT 1)
      ELSE NULL END
  ) INTO v_resultado;
  RETURN v_resultado;
END; $$;
REVOKE ALL ON FUNCTION public.bigmais_exp_consultar_catalogo_v2(text,text,text,text,integer,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_consultar_catalogo_v2(text,text,text,text,integer,text,text,text) TO authenticated;
