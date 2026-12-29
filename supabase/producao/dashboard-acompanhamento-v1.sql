-- DEV: grupos comerciais independentes da operação de separação.
CREATE TABLE IF NOT EXISTS bigmais_exp.dashboard_grupos_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 nome text NOT NULL CHECK(length(nome) BETWEEN 2 AND 80),
 skus text[] NOT NULL CHECK(cardinality(skus) BETWEEN 1 AND 3000),
 ativo boolean NOT NULL DEFAULT true,
 revisao integer NOT NULL DEFAULT 1 CHECK(revisao>0),
 atualizado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 atualizado_por uuid NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS dashboard_grupos_nome_v1 ON bigmais_exp.dashboard_grupos_v1(lower(nome));
CREATE TABLE IF NOT EXISTS bigmais_exp.dashboard_grupos_auditoria_v1 (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 ocorrido_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 usuario uuid NOT NULL, antes jsonb, depois jsonb NOT NULL
);
ALTER TABLE bigmais_exp.dashboard_grupos_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE bigmais_exp.dashboard_grupos_auditoria_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bigmais_exp.dashboard_grupos_v1,bigmais_exp.dashboard_grupos_auditoria_v1 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION bigmais_exp.dashboard_acompanhamento_v1(p_acao text,p_dados jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ctx jsonb; ini date; fim date; loja text; dept text; termo text; grupo uuid;
 codigos text[]; gid uuid; nome_novo text; ativo_novo boolean; rev integer; anterior jsonb; depois jsonb;
 desloc integer; resultado jsonb; gerencia boolean;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso negado'; END IF;
 PERFORM bigmais_exp.cargo_exigir_sessao_v1();
 ctx:=public.bigmais_exp_contexto_acesso();
 IF NOT (coalesce(ctx->'acoes','[]'::jsonb) ?& ARRAY['consultar_dashboard','consultar_dashboard_acompanhamento']) THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Dashboard não autorizado';
 END IF;
 IF jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Dados inválidos'; END IF;
 gerencia:=coalesce((ctx->>'escopo_global')::boolean,false) AND (ctx->'acoes' ? 'gerenciar_dashboard_grupos');
 IF p_acao='salvar' THEN
   IF NOT gerencia THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Gestão de grupos não autorizada'; END IF;
   gid:=(p_dados->>'id')::uuid; nome_novo:=btrim(p_dados->>'nome'); rev:=(p_dados->>'revisao')::int; ativo_novo:=(p_dados->>'ativo')::boolean;
   IF jsonb_typeof(p_dados->'skus') IS DISTINCT FROM 'array' OR jsonb_array_length(p_dados->'skus')>3000 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_dados->'skus') j WHERE jsonb_typeof(j)<>'string') THEN
     RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Lista de SKUs inválida';
   END IF;
   SELECT array_agg(DISTINCT btrim(s) ORDER BY btrim(s)) INTO codigos FROM jsonb_array_elements_text(p_dados->'skus') s WHERE btrim(s)<>'';
   IF nome_novo IS NULL OR length(nome_novo) NOT BETWEEN 2 AND 80 OR rev IS NULL OR rev<0 OR ativo_novo IS NULL OR coalesce(cardinality(codigos),0)=0 OR EXISTS(SELECT 1 FROM unnest(codigos) s WHERE length(s)>80) THEN
     RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Grupo inválido';
   END IF;
   IF EXISTS(SELECT 1 FROM unnest(codigos) s WHERE NOT EXISTS(SELECT 1 FROM bigmais_exp.produtos p WHERE p.sku=s)) THEN
     RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Há SKUs não cadastrados no catálogo';
   END IF;
   PERFORM pg_advisory_xact_lock(hashtext('dashboard_grupos_v1'));
   IF gid IS NULL THEN
     IF rev<>0 THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Revisão inválida'; END IF;
     INSERT INTO bigmais_exp.dashboard_grupos_v1(nome,skus,ativo,atualizado_por) VALUES(nome_novo,codigos,ativo_novo,auth.uid()) RETURNING to_jsonb(dashboard_grupos_v1.*) INTO depois;
   ELSE
     SELECT to_jsonb(g) INTO anterior FROM bigmais_exp.dashboard_grupos_v1 g WHERE g.id=gid AND g.revisao=rev;
     IF anterior IS NULL THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Grupo alterado. Reconsulte.'; END IF;
     UPDATE bigmais_exp.dashboard_grupos_v1 SET nome=nome_novo,skus=codigos,ativo=ativo_novo,revisao=rev+1,atualizado_por=auth.uid(),atualizado_em=clock_timestamp() WHERE id=gid RETURNING to_jsonb(dashboard_grupos_v1.*) INTO depois;
   END IF;
   INSERT INTO bigmais_exp.dashboard_grupos_auditoria_v1(usuario,antes,depois) VALUES(auth.uid(),anterior,depois);
   RETURN jsonb_build_object('sucesso',true,'id',depois->'id');
 END IF;
 IF p_acao='membros' THEN
   IF NOT gerencia THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Busca de catálogo não autorizada'; END IF;
   IF jsonb_typeof(p_dados->'skus') IS DISTINCT FROM 'array' OR jsonb_array_length(p_dados->'skus')>3000 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_dados->'skus') j WHERE jsonb_typeof(j)<>'string' OR length(j#>>'{}')>80) THEN
     RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Lista de SKUs inválida';
   END IF;
   SELECT array_agg(DISTINCT s) INTO codigos FROM jsonb_array_elements_text(p_dados->'skus') s;
   RETURN jsonb_build_object('produtos',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.descricao,x.sku) FROM (
     SELECT p.sku,max(p.descricao) descricao,max(p.departamento) departamento FROM bigmais_exp.produtos p
     WHERE p.sku=ANY(codigos) GROUP BY p.sku
   ) x),'[]'::jsonb));
 END IF;
 IF p_acao='catalogo' THEN
   IF NOT gerencia THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Busca de catálogo não autorizada'; END IF;
   termo:=btrim(p_dados->>'busca');
   IF termo IS NULL OR length(termo) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Informe código ou descrição'; END IF;
   RETURN jsonb_build_object('produtos',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.descricao,x.sku) FROM (
     SELECT sku,max(descricao) descricao,max(departamento) departamento FROM bigmais_exp.produtos
     WHERE sku=termo OR ean=termo OR strpos(lower(descricao),lower(termo))>0 GROUP BY sku ORDER BY max(descricao),sku LIMIT 50
   ) x),'[]'::jsonb));
 END IF;
 ini:=(p_dados->>'p_inicio')::date; fim:=(p_dados->>'p_fim')::date; loja:=nullif(p_dados->>'p_loja','');
 IF ini IS NULL OR fim IS NULL OR ini>fim OR fim-ini>92 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Selecione até 93 dias'; END IF;
 IF loja IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'lojas') l WHERE l->>'id'=loja) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Loja não autorizada'; END IF;
 IF p_acao='config' THEN
   RETURN jsonb_build_object('gerencia',gerencia,'grupos',coalesce((SELECT jsonb_agg(to_jsonb(g)-'atualizado_por' ORDER BY g.nome) FROM bigmais_exp.dashboard_grupos_v1 g WHERE g.ativo OR gerencia),'[]'::jsonb),
    'departamentos',coalesce((SELECT jsonb_agg(x.depto ORDER BY x.depto) FROM (
      SELECT DISTINCT coalesce(nullif(translate(upper(btrim(i.departamento)),'ÁÀÂÃÉÊÍÓÔÕÚÜÇ','AAAAEEIOOOUUC'),''),'SEM DEPARTAMENTO') depto
      FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk
      WHERE p.arquivado_em IS NULL AND p.data_nota_fiscal BETWEEN ini AND fim AND (loja IS NULL OR p.loja_id=loja)
        AND EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'lojas') l WHERE l->>'id'=p.loja_id)
    ) x),'[]'::jsonb));
 END IF;
 IF p_acao IS DISTINCT FROM 'consultar' THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Operação inválida'; END IF;
 dept:=nullif(p_dados->>'departamento',''); termo:=nullif(btrim(p_dados->>'busca'),''); grupo:=(p_dados->>'grupo')::uuid;
 desloc:=coalesce((p_dados->>'offset')::int,0);
 IF length(dept)>160 OR length(termo)>160 OR desloc<0 OR desloc>100000 THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Filtro inválido'; END IF;
 IF grupo IS NOT NULL THEN
   SELECT g.skus INTO codigos FROM bigmais_exp.dashboard_grupos_v1 g WHERE g.id=grupo AND g.ativo;
   IF codigos IS NULL THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Grupo inativo ou inexistente'; END IF;
 END IF;
 WITH vendas AS MATERIALIZED (
   SELECT i.id,i.sku,i.descricao,CASE upper(btrim(i.unidade)) WHEN 'UNIDADE' THEN 'UN' WHEN 'PESO' THEN 'KG' ELSE coalesce(nullif(upper(btrim(i.unidade)),''),'NÃO INFORMADA') END unidade,i.qtd_original,i.qtd_origem,i.valor_original,i.valor_origem,i.desconto,
    coalesce(nullif(translate(upper(btrim(i.departamento)),'ÁÀÂÃÉÊÍÓÔÕÚÜÇ','AAAAEEIOOOUUC'),''),'SEM DEPARTAMENTO') departamento,
    p.id pedido_pk,p.pedido_id pedido,p.data_nota_fiscal data,p.status_origem status,l->>'rotulo' loja
   FROM bigmais_exp.pedidos p JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id
   JOIN jsonb_array_elements(ctx->'lojas') l ON l->>'id'=p.loja_id
   WHERE p.arquivado_em IS NULL AND (loja IS NULL OR p.loja_id=loja)
     AND p.status_origem IN ('ENTREGUE','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA')
     AND btrim(p.nota_fiscal) ~ '^[0-9]+$' AND btrim(p.nota_fiscal) !~ '^0+$' AND p.data_nota_fiscal BETWEEN ini AND fim
     AND i.qtd_origem>0 AND NOT coalesce(i.item_cortado,false)
     AND (grupo IS NULL OR i.sku=ANY(codigos))
     AND (dept IS NULL OR coalesce(nullif(translate(upper(btrim(i.departamento)),'ÁÀÂÃÉÊÍÓÔÕÚÜÇ','AAAAEEIOOOUUC'),''),'SEM DEPARTAMENTO')=dept)
     AND (termo IS NULL OR i.sku=termo OR i.ean=termo OR strpos(lower(i.descricao),lower(termo))>0)
 ), produtos AS (
   SELECT sku,max(descricao) descricao,departamento,unidade,count(DISTINCT pedido_pk) pedidos,sum(qtd_origem) quantidade,sum(valor_origem) valor,count(*) FILTER(WHERE valor_origem IS NULL) sem_valor FROM vendas GROUP BY sku,departamento,unidade
 ), dep AS (
   SELECT departamento,count(DISTINCT pedido_pk) pedidos,count(*) linhas,sum(valor_origem) valor,count(*) FILTER(WHERE valor_origem IS NULL) sem_valor FROM vendas GROUP BY departamento
 )
 SELECT jsonb_build_object('resumo',(SELECT jsonb_build_object('pedidos',count(DISTINCT pedido_pk),'linhas',count(*),'skus',count(DISTINCT sku),'valor',sum(valor_origem),'sem_valor',count(*) FILTER(WHERE valor_origem IS NULL),'desconto_item',sum(desconto),'sem_desconto',count(*) FILTER(WHERE desconto IS NULL)) FROM vendas),
  'departamentos',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.valor DESC NULLS LAST,x.departamento) FROM dep x),'[]'::jsonb),
  'produtos',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.valor DESC NULLS LAST,x.sku,x.departamento,x.unidade) FROM (SELECT * FROM produtos ORDER BY valor DESC NULLS LAST,sku,departamento,unidade LIMIT 50) x),'[]'::jsonb),
  'total_produtos',(SELECT count(*) FROM produtos),
  'diario',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.data) FROM (SELECT data,sum(valor_origem) valor,count(DISTINCT pedido_pk) pedidos,count(*) FILTER(WHERE valor_origem IS NULL) pendentes FROM vendas GROUP BY data) x),'[]'::jsonb),
  'vendas',coalesce((SELECT jsonb_agg(to_jsonb(x)-'id'-'pedido_pk' ORDER BY x.data DESC,x.pedido_pk,x.id) FROM (SELECT * FROM vendas ORDER BY data DESC,pedido_pk,id LIMIT 10 OFFSET desloc) x),'[]'::jsonb)) INTO resultado;
 RETURN resultado;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.dashboard_acompanhamento_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION bigmais_exp.dashboard_acompanhamento_v1(text,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.bigmais_exp_dashboard_acompanhamento_v1(p_acao text,p_dados jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT bigmais_exp.dashboard_acompanhamento_v1(p_acao,p_dados);
$$;
REVOKE ALL ON FUNCTION public.bigmais_exp_dashboard_acompanhamento_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_dashboard_acompanhamento_v1(text,jsonb) TO authenticated;
