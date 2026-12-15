-- Produção: designação por pedido com múltiplas rotas no painel de preparo.
-- Usa os snapshots de departamento/grupo de cada linha, sem alterar designações existentes.
SET LOCAL lock_timeout='3s';
SELECT pg_advisory_xact_lock(6192026,2);
CREATE OR REPLACE FUNCTION bigmais_exp.producao_painel_preparo_v1(p_id bigint)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $f$
 SELECT EXISTS (
  SELECT 1 FROM bigmais_exp.producao_designacoes d WHERE d.id=p_id AND (
   (d.modo_separacao='PEDIDO'
    AND EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens i WHERE i.designacao_id=d.id)
    AND NOT EXISTS(
      SELECT 1 FROM bigmais_exp.producao_designacao_itens i WHERE i.designacao_id=d.id
      AND NOT coalesce(translate(upper(i.departamento_origem),'Ç','C')='ACOUGUE'
       OR (translate(upper(i.departamento_origem),'Í','I')='PERECIVEIS'
        AND translate(upper(btrim(i.grupo_origem->>'nome')),'ÍÃ','IA')='PERECIVEIS DE BALCAO'),false)
    ))
   OR (d.modo_separacao IS DISTINCT FROM 'PEDIDO' AND (
      translate(upper(d.departamento),'Ç','C')='ACOUGUE'
      OR (translate(upper(d.departamento),'Í','I')='PERECIVEIS' AND EXISTS(
       SELECT 1 FROM bigmais_exp.producao_designacoes_grupos_v1 g
       WHERE g.designacao_id=d.id AND translate(upper(btrim(g.grupo->>'nome')),'ÍÃ','IA')='PERECIVEIS DE BALCAO'
      ))
   ))
  )
 );
$f$;
DO $m$
DECLARE f regprocedure:='public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure;s text;a text;
BEGIN
 s:=pg_get_functiondef(f);
 a:='WHERE bigmais_exp.producao_painel_preparo_v1(d.id) AND pi.departamento=d.departamento AND d.loja_id=p.loja_id';
 IF position(a IN s)=0 THEN RAISE EXCEPTION 'Contrato da gestão alterado';END IF;
 s:=replace(s,a,'WHERE bigmais_exp.producao_painel_preparo_v1(d.id) AND (d.modo_separacao=''PEDIDO'' OR pi.departamento=d.departamento) AND d.loja_id=p.loja_id');
 a:='AND z.ativo AND pi.departamento IS DISTINCT FROM d.departamento)';
 IF position(a IN s)=0 THEN RAISE EXCEPTION 'Contrato de abertura alterado';END IF;
 s:=replace(s,a,'AND z.ativo AND pi.departamento IS DISTINCT FROM CASE WHEN d.modo_separacao=''PEDIDO'' THEN z.departamento_origem ELSE d.departamento END)');
 a:='AND pi.departamento=d.departamento AND bigmais_exp.producao_painel_preparo_v1(d.id)';
 IF position(a IN s)=0 THEN RAISE EXCEPTION 'Contrato de origem alterado';END IF;
 s:=replace(s,a,'AND pi.departamento=CASE WHEN d.modo_separacao=''PEDIDO'' THEN i.departamento_origem ELSE d.departamento END AND (d.modo_separacao IS DISTINCT FROM ''PEDIDO'' OR i.rota_origem IS NOT DISTINCT FROM CASE WHEN p.modalidade=''RETIRADA'' THEN ''RETIRADA'' ELSE p.rota END) AND bigmais_exp.producao_painel_preparo_v1(d.id)');
 EXECUTE s;
END $m$;
-- Verificação global da classificação, sem inserir ou modificar linhas operacionais.
DO $v$
BEGIN
 IF EXISTS(
  SELECT 1 FROM bigmais_exp.producao_designacoes d WHERE d.modo_separacao='PEDIDO'
   AND bigmais_exp.producao_painel_preparo_v1(d.id) IS DISTINCT FROM coalesce((
    SELECT bool_and(coalesce(translate(upper(i.departamento_origem),'Ç','C')='ACOUGUE' OR
      (translate(upper(i.departamento_origem),'Í','I')='PERECIVEIS' AND translate(upper(btrim(i.grupo_origem->>'nome')),'ÍÃ','IA')='PERECIVEIS DE BALCAO'),false))
    FROM bigmais_exp.producao_designacao_itens i WHERE i.designacao_id=d.id
   ),false)
 ) THEN RAISE EXCEPTION 'Classificação inconsistente';END IF;
 IF has_function_privilege('anon','public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION 'Permissões inesperadas';END IF;
END $v$;
