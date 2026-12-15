BEGIN;
CREATE TABLE bigmais_exp.producao_elegibilidade_v1 (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 status text[] NOT NULL CHECK(cardinality(status) BETWEEN 1 AND 6 AND status <@ ARRAY['PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA']::text[] AND array_position(status,NULL) IS NULL),
 revisao bigint NOT NULL DEFAULT 1,
 atualizado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
 atualizado_por uuid,
 historico jsonb NOT NULL DEFAULT '[]'::jsonb
);
ALTER TABLE bigmais_exp.producao_elegibilidade_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bigmais_exp.producao_elegibilidade_v1 FROM PUBLIC, anon, authenticated;
INSERT INTO bigmais_exp.producao_elegibilidade_v1(status) VALUES(ARRAY['PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO']);
CREATE FUNCTION bigmais_exp.producao_status_elegiveis_v1() RETURNS text[] LANGUAGE sql STABLE SET search_path='' AS $f$
 SELECT coalesce((SELECT status FROM bigmais_exp.producao_elegibilidade_v1 WHERE id),ARRAY[]::text[])
$f$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_status_elegiveis_v1() FROM PUBLIC, anon, authenticated;
CREATE FUNCTION bigmais_exp.producao_elegibilidade_admin_v1(u uuid, op text, dados jsonb) RETURNS jsonb
 LANGUAGE plpgsql SET search_path='' AS $f$
DECLARE c bigmais_exp.producao_elegibilidade_v1%ROWTYPE; novo text[]; permitidos text[]:=ARRAY['PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA'];
BEGIN
 IF u IS DISTINCT FROM bigmais_exp.producao_grupos_admin_v1() OR NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Configuração não autorizada'; END IF;
 IF jsonb_typeof(dados) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Configuração inválida';END IF;
 IF op='elegibilidade_salvar' THEN
  IF (dados-ARRAY['status','revisao'])<>'{}' OR jsonb_typeof(dados->'status') IS DISTINCT FROM 'array' OR coalesce(dados->>'revisao','') !~ '^[0-9]{1,18}$' THEN RAISE EXCEPTION 'Configuração inválida';END IF;
  IF jsonb_array_length(dados->'status') NOT BETWEEN 1 AND 6 OR EXISTS(SELECT 1 FROM jsonb_array_elements(dados->'status') x WHERE jsonb_typeof(x)<>'string') THEN RAISE EXCEPTION 'Selecione status válidos';END IF;
  SELECT array_agg(x ORDER BY array_position(permitidos,x)) INTO novo FROM jsonb_array_elements_text(dados->'status') x;
  IF NOT novo <@ permitidos OR cardinality(novo)<>(SELECT count(DISTINCT x) FROM unnest(novo) x) THEN RAISE EXCEPTION 'Status inválido ou bloqueado';END IF;
  PERFORM pg_advisory_xact_lock(6192026,2);
  SELECT * INTO STRICT c FROM bigmais_exp.producao_elegibilidade_v1 WHERE id FOR UPDATE;
  IF c.revisao<>(dados->>'revisao')::bigint THEN RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Configuração alterada. Atualize e tente novamente';END IF;
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk WHERE di.ativo AND d.situacao NOT IN ('FINALIZADA','CANCELADA') AND d.finalizado_em IS NULL AND p.status_origem=ANY(c.status) AND NOT p.status_origem=ANY(novo)) THEN RAISE EXCEPTION 'Existem designações abertas em status que seriam desabilitados';END IF;
  IF c.status IS DISTINCT FROM novo THEN
   UPDATE bigmais_exp.producao_elegibilidade_v1 SET status=novo,revisao=revisao+1,atualizado_em=clock_timestamp(),atualizado_por=u,historico=historico||jsonb_build_array(jsonb_build_object('por',u,'em',clock_timestamp(),'antes',c.status,'depois',novo)) WHERE id;
  END IF;
 ELSIF op<>'elegibilidade_listar' OR dados<>'{}' THEN RAISE EXCEPTION 'Operação inválida';END IF;
 SELECT * INTO STRICT c FROM bigmais_exp.producao_elegibilidade_v1 WHERE id;
 RETURN jsonb_build_object('modo','ELEGIBILIDADE','status',c.status,'revisao',c.revisao::text);
END $f$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_elegibilidade_admin_v1(uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
-- Somente as dez funções identificadas com a regra operacional exata; não alterar a lista de status aceitos na importação.
DO $migration$
DECLARE r record; d text; total int:=0; n int; origem text:=$old$IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO')$old$; destino text:='IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1()))';
BEGIN
 FOR r IN SELECT p.oid,p.proname FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace WHERE ns.nspname IN ('public','bigmais_exp') AND p.proname IN ('producao_designar_pedidos_v1','producao_designar_rascunho_v1','producao_designar_rascunho_v2','producao_itens_internos_v2','producao_reconciliar_origem_v1','bigmais_exp_producao_coletor_v1','bigmais_exp_producao_consulta_v2','bigmais_exp_producao_departamentos_v1','bigmais_exp_producao_painel_v1','bigmais_exp_producao_painel_v2') LOOP
  d:=pg_get_functiondef(r.oid);
  n:=(length(d)-length(replace(d,origem,'')))/length(origem);
  IF n=0 THEN RAISE EXCEPTION 'Regra original ausente: %',r.proname; END IF;
  total:=total+n;
  d:=replace(d,origem,destino);
  IF r.proname IN ('bigmais_exp_producao_consulta_v2','bigmais_exp_producao_departamentos_v1') THEN
   d:=replace(d,$a$jsonb_build_object('modo','DEPARTAMENTOS','homologacao',true,$a$,$b$jsonb_build_object('modo','DEPARTAMENTOS','homologacao',true,'status_elegiveis',bigmais_exp.producao_status_elegiveis_v1(),$b$);
  END IF;
  EXECUTE d;
 END LOOP;
 IF total<>83 THEN RAISE EXCEPTION 'Quantidade de regras inesperada: %',total; END IF;
 FOR r IN SELECT p.oid FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace WHERE ns.nspname='public' AND p.proname IN ('bigmais_exp_producao_contexto_v1','bigmais_exp_producao_contexto_v2') LOOP
  d:=pg_get_functiondef(r.oid);
  IF strpos(d,$a$'lojas',v_lojas$a$)=0 THEN RAISE EXCEPTION 'Contexto alterado';END IF;
  EXECUTE replace(d,$a$'lojas',v_lojas$a$,$b$'lojas',v_lojas,'status_elegiveis',bigmais_exp.producao_status_elegiveis_v1()$b$);
 END LOOP;
 SELECT pg_get_functiondef('public.bigmais_exp_producao_grupos_v1(text,jsonb)'::regprocedure) INTO d;
 IF strpos(d,'u:=bigmais_exp.producao_grupos_admin_v1();')=0 THEN RAISE EXCEPTION 'Autorização administrativa alterada';END IF;
 EXECUTE replace(d,'u:=bigmais_exp.producao_grupos_admin_v1();',$branch$u:=bigmais_exp.producao_grupos_admin_v1();
 IF p_operacao IN ('elegibilidade_listar','elegibilidade_salvar') THEN
  RETURN bigmais_exp.producao_elegibilidade_admin_v1(u,p_operacao,p_dados);
 END IF;$branch$);
END $migration$;
COMMIT;
