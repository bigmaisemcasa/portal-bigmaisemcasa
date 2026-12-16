\set ON_ERROR_STOP on
-- Ambiente fictício: simula o contrato atual da consulta pública sem dados de clientes reais.
CREATE SCHEMA IF NOT EXISTS bigmais_consulta_privada;
CREATE TABLE IF NOT EXISTS bigmais_consulta_privada.separacao_limites_v1(
 chave text NOT NULL,janela timestamptz NOT NULL,tentativas integer NOT NULL DEFAULT 1,
 PRIMARY KEY(chave,janela)
);
CREATE FUNCTION bigmais_consulta_privada.consultar_separacao_v1(p_pedido text,p_origem text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
declare v_janela timestamptz:=date_trunc('minute',now()); v_n integer; v_ids bigint[]; v_itens jsonb;
begin
if p_pedido is null or p_pedido !~ '^[0-9]{4,20}$' or p_origem is null or p_origem !~ '^[a-f0-9]{64}$' then return jsonb_build_object('erro','entrada'); end if;
delete from bigmais_consulta_privada.separacao_limites_v1 where janela<v_janela-interval '10 minutes';
insert into bigmais_consulta_privada.separacao_limites_v1 as l(chave,janela) values ('global',v_janela) on conflict(chave,janela) do update set tentativas=l.tentativas+1 returning tentativas into v_n;
if v_n>300 then return jsonb_build_object('erro','limite'); end if;
insert into bigmais_consulta_privada.separacao_limites_v1 as l(chave,janela) values (p_origem,v_janela) on conflict(chave,janela) do update set tentativas=l.tentativas+1 returning tentativas into v_n;
if v_n>60 then return jsonb_build_object('erro','limite'); end if;
select array_agg(p.id) into v_ids from bigmais_exp.pedidos p where p.pedido_id=p_pedido;
if coalesce(cardinality(v_ids),0)<>1 then return jsonb_build_object('erro','nao_encontrado'); end if;
with ult as (
select di.item_id,i.descricao,i.sku,i.ean,di.quantidade,di.unidade,di.concluido_em,di.quantidade_separada
from bigmais_exp.producao_designacao_itens di
join bigmais_exp.pedidos_itens i on i.id=di.item_id where i.pedido_pk=v_ids[1]
), itens as (
select u.descricao,u.sku,u.ean,u.quantidade,u.unidade,
case when u.concluido_em is null then 'PENDENTE' else 'TEM' end as status,
u.quantidade_separada as quantidade_encontrada,'[]'::jsonb as sugestoes from ult u
) select coalesce(jsonb_agg(to_jsonb(itens)),'[]'::jsonb) into v_itens from itens;
return jsonb_build_object('pedido',p_pedido,'itens',v_itens);
end $$;
\ir ../../supabase/producao/designacoes-independentes-consulta-fase8a-v740.sql
DO $$
DECLARE pk bigint; pedido text; sku text; dados jsonb; linha jsonb;
 previsto numeric; encontrado numeric; n int;
BEGIN
 SELECT s.pedido_pk,s.pedido_id,s.origem->>'sku' INTO STRICT pk,pedido,sku
 FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE s.item_id=140 LIMIT 1;
 dados:=bigmais_consulta_privada.consultar_separacao_v1(pedido,repeat('a',64));
 IF dados->>'pedido' IS DISTINCT FROM pedido OR jsonb_typeof(dados->'itens') IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'Resposta pública incompatível: %',dados;END IF;
 SELECT value INTO STRICT linha FROM jsonb_array_elements(dados->'itens') value
 WHERE value->>'sku'=sku;
 SELECT sum(di.quantidade),
    sum(di.quantidade_separada) FILTER (WHERE di.concluido_em IS NOT NULL)
 INTO previsto,encontrado
 FROM bigmais_exp.producao_designacao_snapshot_v1 s
 JOIN bigmais_exp.producao_designacao_itens di USING(designacao_id,item_id)
 JOIN bigmais_exp.producao_designacoes d ON d.id=s.designacao_id
 WHERE s.item_id=140 AND di.ativo AND NOT di.origem_superada
 AND d.situacao NOT IN ('CANCELADA','CANCELADO');
 IF (linha->>'quantidade')::numeric IS DISTINCT FROM previsto
   OR (linha->>'quantidade_encontrada')::numeric IS DISTINCT FROM encontrado
   OR linha->>'status' IS DISTINCT FROM 'TEM'
 THEN RAISE EXCEPTION 'Consulta não acumulou envios físicos: %, esperado % e %',linha,previsto,encontrado;END IF;
 IF EXISTS (SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 s
   JOIN bigmais_exp.producao_designacao_itens di USING(designacao_id,item_id)
   JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id
   WHERE s.item_id=140 AND d.situacao='CANCELADA' AND di.ativo)
 THEN RAISE EXCEPTION 'Fixture de cancelamento inconsistente';END IF;
 SELECT count(*) INTO n FROM jsonb_array_elements(dados->'itens') value WHERE value->>'sku'=sku;
 IF n<>1 THEN RAISE EXCEPTION 'Consulta duplicou o mesmo SKU';END IF;
 IF has_function_privilege('anon','bigmais_exp.producao_consulta_separacao_itens_v740(bigint)','EXECUTE')
 THEN RAISE EXCEPTION 'Consulta interna exposta diretamente';END IF;
 RAISE NOTICE 'OK: consulta pública preserva formato, soma envios e omite cancelamentos';
END $$;
