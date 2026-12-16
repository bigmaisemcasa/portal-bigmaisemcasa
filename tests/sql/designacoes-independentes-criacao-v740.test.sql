\set ON_ERROR_STOP on
-- Executar APÓS a fixture da fase 1. Somente banco descartável.
-- As funções de criação e grupo abaixo foram obtidas por consulta somente leitura
-- à versão 7.3.0. Dependências de autorização/lote são simuladas; não é teste de RLS integral.
CREATE SCHEMA auth;
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid,not_after timestamptz);
CREATE TABLE bigmais_exp.acessos_auth_exp(auth_id uuid PRIMARY KEY,ativo boolean,perfil text,acoes text[]);
CREATE TABLE bigmais_exp.importacoes_pedidos(id bigint PRIMARY KEY,status text,resumo jsonb);
ALTER TABLE bigmais_exp.pedidos ADD COLUMN arquivo_id bigint, ADD COLUMN ultima_importacao_id bigint;
ALTER TABLE bigmais_exp.pedidos_itens ADD COLUMN item_incluido boolean DEFAULT false;
ALTER TABLE bigmais_exp.producao_identidades_separacao_v1 ADD COLUMN ativo boolean DEFAULT true,ADD COLUMN perfil text DEFAULT 'admin',ADD COLUMN loja_id text DEFAULT '9',ADD COLUMN lojas_adicionais text[] DEFAULT ARRAY['9'];
ALTER TABLE bigmais_exp.producao_designacoes ADD COLUMN chave_requisicao uuid UNIQUE,ADD COLUMN criado_por uuid,ADD COLUMN rota_retirada text,ADD COLUMN departamento text,ADD COLUMN situacao text DEFAULT 'RASCUNHO';
ALTER TABLE bigmais_exp.producao_designacoes ALTER COLUMN modo_separacao SET DEFAULT 'DEPARTAMENTO';
CREATE SEQUENCE bigmais_exp.fixture_designacoes_seq START 100;
ALTER TABLE bigmais_exp.producao_designacoes ALTER COLUMN id SET DEFAULT nextval('bigmais_exp.fixture_designacoes_seq');
ALTER TABLE bigmais_exp.producao_designacao_itens ADD COLUMN ativo boolean DEFAULT true, ADD COLUMN rota_origem text,ADD COLUMN departamento_origem text;
CREATE TABLE bigmais_exp.producao_grupos_separacao_v1(id uuid PRIMARY KEY,nome text,revisao bigint,ativo boolean);
CREATE TABLE bigmais_exp.producao_grupos_produtos_v1(grupo_id uuid,loja_id text,departamento text,sku text);
CREATE FUNCTION bigmais_exp.producao_autorizar_escrita_v2(uuid,uuid,text) RETURNS bigmais_exp.acessos_auth_exp LANGUAGE sql AS $$ SELECT a FROM bigmais_exp.acessos_auth_exp a JOIN auth.sessions s ON s.user_id=a.auth_id WHERE a.auth_id=$1 AND s.id=$2 AND a.ativo $$;
CREATE FUNCTION bigmais_exp.producao_exigir_itens_v2(bigmais_exp.acessos_auth_exp,bigint[],text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF $1.auth_id IS NULL THEN RAISE EXCEPTION 'Fixture: sem autorização'; END IF; END $$;
CREATE FUNCTION bigmais_exp.producao_exigir_designacao_v2(bigmais_exp.acessos_auth_exp,bigint) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF $1.auth_id IS NULL THEN RAISE EXCEPTION 'Fixture: sem autorização'; END IF; END $$;
CREATE FUNCTION bigmais_exp.loja_no_escopo_exp(text,text,text[],text) RETURNS boolean LANGUAGE sql AS $$ SELECT $2='9' AND $4='Loja 9 - Loja de teste' $$;
CREATE FUNCTION bigmais_exp.producao_status_elegiveis_v1() RETURNS text[] LANGUAGE sql AS $$ SELECT ARRAY['PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO'] $$;
CREATE FUNCTION bigmais_exp.producao_piloto_real_ativo() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION bigmais_exp.producao_lote_piloto_v1(jsonb,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $2='9' $$;
CREATE OR REPLACE FUNCTION bigmais_exp.producao_grupo_item_v1(p_loja text, p_depto text, p_sku text, p_designacao bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT CASE WHEN p_designacao IS NOT NULL THEN coalesce(
 (SELECT d.grupo FROM bigmais_exp.producao_designacoes_grupos_v1 d WHERE d.designacao_id=p_designacao),
 jsonb_build_object('chave','anterior','nome','Designação anterior','revisao','0'))
 ELSE coalesce((SELECT jsonb_build_object('chave',g.id::text,'nome',g.nome,'revisao',g.revisao::text)
 FROM bigmais_exp.producao_grupos_produtos_v1 i JOIN bigmais_exp.producao_grupos_separacao_v1 g ON g.id=i.grupo_id
 WHERE i.loja_id=p_loja AND i.departamento=p_depto AND i.sku=p_sku AND g.ativo),
 jsonb_build_object('chave','geral','nome','Geral','revisao','0')) END
$function$;

CREATE OR REPLACE FUNCTION bigmais_exp.producao_fixar_grupo_designacao_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v jsonb; anterior jsonb; modo text; rota text; depto text;
BEGIN
 -- Proteção inclusive para os caminhos antigos de designação e complemento.
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT modo_separacao INTO STRICT modo FROM bigmais_exp.producao_designacoes WHERE id=NEW.designacao_id;
 IF modo='PEDIDO' THEN
  SELECT CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END,i.departamento,
    bigmais_exp.producao_grupo_item_v1(p.loja_id,i.departamento,i.sku,NULL)
    INTO STRICT rota,depto,v
  FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk WHERE i.id=NEW.item_id;
  IF NEW.complemento_de IS NOT NULL THEN
    SELECT grupo_origem INTO STRICT v FROM bigmais_exp.producao_designacao_itens
    WHERE designacao_id=NEW.complemento_de AND item_id=NEW.item_id;
  END IF;
  IF nullif(btrim(rota),'') IS NULL OR nullif(btrim(depto),'') IS NULL OR v IS NULL THEN RAISE EXCEPTION 'Origem do item indisponível'; END IF;
  NEW.rota_origem:=rota; NEW.departamento_origem:=depto; NEW.grupo_origem:=v;
  RETURN NEW;
 END IF;
 SELECT bigmais_exp.producao_grupo_item_v1(p.loja_id,i.departamento,i.sku,NEW.complemento_de) INTO STRICT v
 FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk WHERE i.id=NEW.item_id;
 INSERT INTO bigmais_exp.producao_designacoes_grupos_v1(designacao_id,grupo) VALUES(NEW.designacao_id,v) ON CONFLICT(designacao_id) DO NOTHING;
 SELECT grupo INTO STRICT anterior FROM bigmais_exp.producao_designacoes_grupos_v1 WHERE designacao_id=NEW.designacao_id;
 IF anterior IS DISTINCT FROM v THEN RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='Uma designação deve conter um único grupo de separação'; END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION bigmais_exp.producao_designar_pedidos_v1(p_ator uuid, p_sessao uuid, p_separador uuid, p_loja text, p_rota text, p_departamento text, p_itens bigint[], p_chave uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_acesso bigmais_exp.acessos_auth_exp%ROWTYPE;v_id bigint;v_exist bigmais_exp.producao_designacoes%ROWTYPE;v_n int;v_rotulo text;v_old bigint[];
BEGIN
 IF current_user<>'postgres' OR p_ator IS NULL OR p_sessao IS NULL OR p_separador IS NULL OR p_chave IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Designação não autorizada'; END IF;
 v_acesso:=bigmais_exp.producao_autorizar_escrita_v2(p_ator,p_sessao,'designar');
 IF p_rota IS DISTINCT FROM 'ROTAS DIVERSAS' OR p_departamento IS DISTINCT FROM 'POR PEDIDO' OR p_loja IS NULL OR p_rota IS NULL OR p_departamento IS NULL OR length(btrim(p_rota)) NOT BETWEEN 1 AND 120 OR length(btrim(p_departamento)) NOT BETWEEN 1 AND 120 OR coalesce(cardinality(p_itens),0) NOT BETWEEN 1 AND 1000 OR array_position(p_itens,NULL) IS NOT NULL OR (SELECT count(DISTINCT x) FROM unnest(p_itens) x)<>cardinality(p_itens) THEN RAISE EXCEPTION 'Seleção inválida';END IF;
 SELECT 'Loja '||numero||' - '||nome INTO v_rotulo FROM bigmais_exp.lojas WHERE id=p_loja;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 a WHERE a.auth_id=p_separador AND a.ativo AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,v_rotulo)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Separador sem acesso à loja';END IF;
 -- Mesmo bloqueio da importação para não atribuir uma linha durante atualização.
 PERFORM pg_advisory_xact_lock(6192026,2);
 PERFORM bigmais_exp.producao_exigir_itens_v2(v_acesso,p_itens,p_loja);
 LOCK TABLE bigmais_exp.producao_designacoes,bigmais_exp.producao_designacao_itens IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO v_exist FROM bigmais_exp.producao_designacoes WHERE chave_requisicao=p_chave;
 IF FOUND THEN
  PERFORM bigmais_exp.producao_exigir_designacao_v2(v_acesso,v_exist.id);
  SELECT array_agg(item_id ORDER BY item_id) INTO v_old FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_exist.id;
  IF v_exist.modo_separacao IS DISTINCT FROM 'PEDIDO' OR v_exist.criado_por IS DISTINCT FROM p_ator OR v_exist.separador_auth_id IS DISTINCT FROM p_separador OR v_exist.loja_id IS DISTINCT FROM p_loja OR v_exist.rota_retirada IS DISTINCT FROM p_rota OR v_exist.departamento IS DISTINCT FROM p_departamento OR v_old IS DISTINCT FROM ARRAY(SELECT unnest(p_itens) ORDER BY 1) THEN RAISE EXCEPTION 'Chave de requisição em conflito';END IF;
  RETURN jsonb_build_object('id',v_exist.id::text,'itens',cardinality(v_old),'reenvio',true,'situacao',v_exist.situacao);
 END IF;
 SELECT count(*) INTO v_n FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk JOIN bigmais_exp.importacoes_pedidos imp ON imp.id=p.ultima_importacao_id
 WHERE i.id=ANY(p_itens) AND p.loja_id=p_loja AND nullif(btrim(i.departamento),'') IS NOT NULL
 AND nullif(btrim(CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END),'') IS NOT NULL
 AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND p.arquivo_id IS NULL
 AND i.qtd_origem>0 AND i.unidade IN ('UN','KG') AND i.item_cortado IS NOT TRUE AND i.item_incluido IS NOT TRUE
 AND imp.status='CONCLUIDA'
 AND (bigmais_exp.producao_piloto_real_ativo() AND bigmais_exp.producao_lote_piloto_v1(imp.resumo,p.loja_id))
 AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.item_id=i.id AND di.ativo);
 IF v_n<>cardinality(p_itens) THEN RAISE EXCEPTION 'Itens indisponíveis, incompatíveis ou já designados';END IF;
 INSERT INTO bigmais_exp.producao_designacoes(chave_requisicao,separador_auth_id,criado_por,loja_id,rota_retirada,departamento,modo_separacao) VALUES(p_chave,p_separador,p_ator,p_loja,p_rota,p_departamento,'PEDIDO') RETURNING id INTO v_id;
 INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem)
 SELECT v_id,i.id,i.qtd_origem,i.unidade,md5((to_jsonb(i)-'atualizado_em')::text) FROM bigmais_exp.pedidos_itens i WHERE i.id=ANY(p_itens);
 GET DIAGNOSTICS v_n=ROW_COUNT;IF v_n<>cardinality(p_itens) THEN RAISE EXCEPTION 'Designação incompleta';END IF;
 RETURN jsonb_build_object('id',v_id::text,'itens',v_n,'reenvio',false,'situacao','RASCUNHO');
END $function$;

CREATE OR REPLACE FUNCTION bigmais_exp.producao_designar_rascunho_v2(p_ator uuid, p_sessao uuid, p_separador uuid, p_loja text, p_rota text, p_departamento text, p_itens bigint[], p_chave uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_acesso bigmais_exp.acessos_auth_exp%ROWTYPE;v_id bigint;v_exist bigmais_exp.producao_designacoes%ROWTYPE;v_n int;v_rotulo text;v_old bigint[];
BEGIN
 IF current_user<>'postgres' OR p_ator IS NULL OR p_sessao IS NULL OR p_separador IS NULL OR p_chave IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Designação não autorizada'; END IF;
 v_acesso:=bigmais_exp.producao_autorizar_escrita_v2(p_ator,p_sessao,'designar');
 IF p_loja IS NULL OR p_rota IS NULL OR p_departamento IS NULL OR length(btrim(p_rota)) NOT BETWEEN 1 AND 120 OR length(btrim(p_departamento)) NOT BETWEEN 1 AND 120 OR coalesce(cardinality(p_itens),0) NOT BETWEEN 1 AND 1000 OR array_position(p_itens,NULL) IS NOT NULL OR (SELECT count(DISTINCT x) FROM unnest(p_itens) x)<>cardinality(p_itens) THEN RAISE EXCEPTION 'Seleção inválida';END IF;
 SELECT 'Loja '||numero||' - '||nome INTO v_rotulo FROM bigmais_exp.lojas WHERE id=p_loja;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 a WHERE a.auth_id=p_separador AND a.ativo AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,v_rotulo)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Separador sem acesso à loja';END IF;
 -- Mesmo bloqueio da importação para não atribuir uma linha durante atualização.
 PERFORM pg_advisory_xact_lock(6192026,2);
 PERFORM bigmais_exp.producao_exigir_itens_v2(v_acesso,p_itens,p_loja);
 LOCK TABLE bigmais_exp.producao_designacoes,bigmais_exp.producao_designacao_itens IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO v_exist FROM bigmais_exp.producao_designacoes WHERE chave_requisicao=p_chave;
 IF FOUND THEN
  PERFORM bigmais_exp.producao_exigir_designacao_v2(v_acesso,v_exist.id);
  SELECT array_agg(item_id ORDER BY item_id) INTO v_old FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_exist.id;
  IF v_exist.criado_por IS DISTINCT FROM p_ator OR v_exist.separador_auth_id IS DISTINCT FROM p_separador OR v_exist.loja_id IS DISTINCT FROM p_loja OR v_exist.rota_retirada IS DISTINCT FROM p_rota OR v_exist.departamento IS DISTINCT FROM p_departamento OR v_old IS DISTINCT FROM ARRAY(SELECT unnest(p_itens) ORDER BY 1) THEN RAISE EXCEPTION 'Chave de requisição em conflito';END IF;
  RETURN jsonb_build_object('id',v_exist.id::text,'itens',cardinality(v_old),'reenvio',true,'situacao',v_exist.situacao);
 END IF;
 SELECT count(*) INTO v_n FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk JOIN bigmais_exp.importacoes_pedidos imp ON imp.id=p.ultima_importacao_id
 WHERE i.id=ANY(p_itens) AND p.loja_id=p_loja AND i.departamento=p_departamento
 AND CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END=p_rota
 AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND p.arquivo_id IS NULL
 AND i.qtd_origem>0 AND i.unidade IN ('UN','KG') AND i.item_cortado IS NOT TRUE AND i.item_incluido IS NOT TRUE
 AND imp.status='CONCLUIDA'
 AND (bigmais_exp.producao_piloto_real_ativo() AND bigmais_exp.producao_lote_piloto_v1(imp.resumo,p.loja_id))
 AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.item_id=i.id AND di.ativo);
 IF v_n<>cardinality(p_itens) THEN RAISE EXCEPTION 'Itens indisponíveis, incompatíveis ou já designados';END IF;
 INSERT INTO bigmais_exp.producao_designacoes(chave_requisicao,separador_auth_id,criado_por,loja_id,rota_retirada,departamento) VALUES(p_chave,p_separador,p_ator,p_loja,p_rota,p_departamento) RETURNING id INTO v_id;
 INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem)
 SELECT v_id,i.id,i.qtd_origem,i.unidade,md5((to_jsonb(i)-'atualizado_em')::text) FROM bigmais_exp.pedidos_itens i WHERE i.id=ANY(p_itens);
 GET DIAGNOSTICS v_n=ROW_COUNT;IF v_n<>cardinality(p_itens) THEN RAISE EXCEPTION 'Designação incompleta';END IF;
 RETURN jsonb_build_object('id',v_id::text,'itens',v_n,'reenvio',false,'situacao','RASCUNHO');
END $function$;

CREATE OR REPLACE FUNCTION bigmais_exp.producao_designar_rascunho_v1(p_ator uuid, p_sessao uuid, p_separador uuid, p_loja text, p_rota text, p_departamento text, p_itens bigint[], p_chave uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_id bigint;v_exist bigmais_exp.producao_designacoes%ROWTYPE;v_n int;v_rotulo text;v_old bigint[];
BEGIN
 IF current_user<>'postgres' OR p_ator IS NULL OR p_sessao IS NULL OR p_separador IS NULL OR p_chave IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Designação não autorizada'; END IF;
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.acessos_auth_exp a JOIN auth.sessions s ON s.user_id=a.auth_id WHERE a.auth_id=p_ator AND s.id=p_sessao AND (s.not_after IS NULL OR s.not_after>now()) AND a.ativo AND a.perfil='admin' AND 'gerenciar_usuarios'=ANY(a.acoes)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Designação não autorizada';END IF;
 IF p_loja IS NULL OR p_rota IS NULL OR p_departamento IS NULL OR length(btrim(p_rota)) NOT BETWEEN 1 AND 120 OR length(btrim(p_departamento)) NOT BETWEEN 1 AND 120 OR coalesce(cardinality(p_itens),0) NOT BETWEEN 1 AND 1000 OR array_position(p_itens,NULL) IS NOT NULL OR (SELECT count(DISTINCT x) FROM unnest(p_itens) x)<>cardinality(p_itens) THEN RAISE EXCEPTION 'Seleção inválida';END IF;
 SELECT 'Loja '||numero||' - '||nome INTO v_rotulo FROM bigmais_exp.lojas WHERE id=p_loja;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 a WHERE a.auth_id=p_separador AND a.ativo AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,v_rotulo)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Separador sem acesso à loja';END IF;
 -- Mesmo bloqueio da importação para não atribuir uma linha durante atualização.
 PERFORM pg_advisory_xact_lock(6192026,2);
 LOCK TABLE bigmais_exp.producao_designacoes,bigmais_exp.producao_designacao_itens IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO v_exist FROM bigmais_exp.producao_designacoes WHERE chave_requisicao=p_chave;
 IF FOUND THEN
  SELECT array_agg(item_id ORDER BY item_id) INTO v_old FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_exist.id;
  IF v_exist.criado_por IS DISTINCT FROM p_ator OR v_exist.separador_auth_id IS DISTINCT FROM p_separador OR v_exist.loja_id IS DISTINCT FROM p_loja OR v_exist.rota_retirada IS DISTINCT FROM p_rota OR v_exist.departamento IS DISTINCT FROM p_departamento OR v_old IS DISTINCT FROM ARRAY(SELECT unnest(p_itens) ORDER BY 1) THEN RAISE EXCEPTION 'Chave de requisição em conflito';END IF;
  RETURN jsonb_build_object('id',v_exist.id::text,'itens',cardinality(v_old),'reenvio',true,'situacao',v_exist.situacao);
 END IF;
 SELECT count(*) INTO v_n FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk JOIN bigmais_exp.importacoes_pedidos imp ON imp.id=p.ultima_importacao_id
 WHERE i.id=ANY(p_itens) AND p.loja_id=p_loja AND i.departamento=p_departamento
 AND CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END=p_rota
 AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND p.arquivo_id IS NULL
 AND i.qtd_origem>0 AND i.unidade IN ('UN','KG') AND i.item_cortado IS NOT TRUE AND i.item_incluido IS NOT TRUE
 AND imp.status='CONCLUIDA'
 AND (bigmais_exp.producao_piloto_real_ativo() AND bigmais_exp.producao_lote_piloto_v1(imp.resumo,p.loja_id))
 AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.item_id=i.id AND di.ativo);
 IF v_n<>cardinality(p_itens) THEN RAISE EXCEPTION 'Itens indisponíveis, incompatíveis ou já designados';END IF;
 INSERT INTO bigmais_exp.producao_designacoes(chave_requisicao,separador_auth_id,criado_por,loja_id,rota_retirada,departamento) VALUES(p_chave,p_separador,p_ator,p_loja,p_rota,p_departamento) RETURNING id INTO v_id;
 INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem)
 SELECT v_id,i.id,i.qtd_origem,i.unidade,md5((to_jsonb(i)-'atualizado_em')::text) FROM bigmais_exp.pedidos_itens i WHERE i.id=ANY(p_itens);
 GET DIAGNOSTICS v_n=ROW_COUNT;IF v_n<>cardinality(p_itens) THEN RAISE EXCEPTION 'Designação incompleta';END IF;
 RETURN jsonb_build_object('id',v_id::text,'itens',v_n,'reenvio',false,'situacao','RASCUNHO');
END $function$;

CREATE TRIGGER producao_fixar_grupo_designacao_v1 BEFORE INSERT ON bigmais_exp.producao_designacao_itens FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_fixar_grupo_designacao_v1();
INSERT INTO bigmais_exp.acessos_auth_exp VALUES ('00000000-0000-4000-8000-000000000001',true,'admin',ARRAY['gerenciar_usuarios']);
INSERT INTO auth.sessions VALUES ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',null);
INSERT INTO bigmais_exp.importacoes_pedidos VALUES (1,'CONCLUIDA','{}');
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES (3,'9','1003','2026-12-16','ENTREGA','ROTA 13','EM SEPARACAO',1),(4,'9','1004','2026-12-16','ENTREGA','ROTA 07','PAGAMENTO AUTORIZADO',1);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,observacao,qtd_origem,preco_venda,unidade) VALUES
(20,3,'20','00020','Carne A','ACOUGUE','Bife',1,40,'KG'),(21,3,'21','00021','Carne B','ACOUGUE',null,2,50,'KG'),
(22,4,'22','00022','Balcão','PERECIVEIS','2 unidades',2,5,'UN'),(23,3,'23','00023','Carne C','ACOUGUE',null,1,30,'KG'),
(24,3,'24','00024','Carne D','ACOUGUE',null,1,30,'KG'),(25,3,'25','00025','Carne E','ACOUGUE',null,1,30,'KG'),
(26,3,'26','00026','Carne F','ACOUGUE',null,1,30,'KG');
INSERT INTO bigmais_exp.producao_grupos_separacao_v1 VALUES ('00000000-0000-4000-8000-000000000010','Carnes',1,true),('00000000-0000-4000-8000-000000000011','Balcão',1,true),('00000000-0000-4000-8000-000000000012','Outro grupo',1,true);
INSERT INTO bigmais_exp.producao_grupos_produtos_v1 VALUES ('00000000-0000-4000-8000-000000000010','9','ACOUGUE','20'),('00000000-0000-4000-8000-000000000010','9','ACOUGUE','21'),('00000000-0000-4000-8000-000000000011','9','PERECIVEIS','22'),('00000000-0000-4000-8000-000000000010','9','ACOUGUE','23'),('00000000-0000-4000-8000-000000000010','9','ACOUGUE','24'),('00000000-0000-4000-8000-000000000012','9','ACOUGUE','25');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001'; sess uuid:='00000000-0000-4000-8000-000000000002'; chave uuid; resp jsonb; de bigint; pe bigint; le bigint; co bigint;
BEGIN
 chave:='00000000-0000-4000-8000-000000000020';
 resp:=bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 13','ACOUGUE',ARRAY[20,21]::bigint[],chave);de:=(resp->>'id')::bigint;
 IF (SELECT count(*) FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=de AND origem->'grupo_origem'->>'nome'='Carnes')<>2 THEN RAISE EXCEPTION 'Departamento: cópia incompleta';END IF;
 resp:=bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 13','ACOUGUE',ARRAY[21,20]::bigint[],chave);
 IF resp->>'reenvio'<>'true' OR (resp->>'id')::bigint<>de OR (SELECT count(*) FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=de)<>2 THEN RAISE EXCEPTION 'Reenvio duplicado';END IF;
 resp:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[22,23]::bigint[],'00000000-0000-4000-8000-000000000021');pe:=(resp->>'id')::bigint;
 IF (SELECT origem->>'rota' FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=pe AND item_id=22)<>'ROTA 07' OR (SELECT origem->>'rota' FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=pe AND item_id=23)<>'ROTA 13' OR (SELECT origem->'grupo_origem'->>'nome' FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=pe AND item_id=22)<>'Balcão' THEN RAISE EXCEPTION 'Pedido multirrota: cópia incorreta';END IF;
 resp:=bigmais_exp.producao_designar_rascunho_v1(uid,sess,uid,'9','ROTA 13','ACOUGUE',ARRAY[24]::bigint[],'00000000-0000-4000-8000-000000000022');le:=(resp->>'id')::bigint;
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=le AND item_id=24) THEN RAISE EXCEPTION 'Legado: captura ausente';END IF;
 BEGIN
  PERFORM bigmais_exp.producao_designar_rascunho_v2(uid,sess,uid,'9','ROTA 13','ACOUGUE',ARRAY[25,26]::bigint[],'00000000-0000-4000-8000-000000000023');
  RAISE EXCEPTION 'Grupos diferentes aceitos';
 EXCEPTION WHEN check_violation THEN NULL; END;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes WHERE chave_requisicao='00000000-0000-4000-8000-000000000023') OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE item_id IN (25,26)) THEN RAISE EXCEPTION 'Falha de atomicidade';END IF;
 -- Reproduz a inserção usada pelos dois RPCs de complemento (não simula sua autorização).
 UPDATE bigmais_exp.pedidos_itens SET qtd_origem=1.5 WHERE id=20;
 UPDATE bigmais_exp.producao_grupos_separacao_v1 SET nome='Carnes novo',revisao=2 WHERE nome='Carnes';
 INSERT INTO bigmais_exp.producao_designacoes(loja_id,separador_auth_id,modo_separacao) VALUES ('9',uid,'DEPARTAMENTO') RETURNING id INTO co;
 INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem,complemento_de,saldo_anterior,alvo_origem) VALUES (co,20,0.5,'KG','rev2',de,1,1.5);
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=co AND quantidade=0.5 AND origem->>'complemento_de'=de::text AND (origem->>'saldo_anterior')::numeric=1 AND (origem->>'alvo_origem')::numeric=1.5 AND origem->'grupo_origem'->>'nome'='Carnes') THEN RAISE EXCEPTION 'Complemento: saldo ou grupo incorreto';END IF;
 IF (SELECT quantidade FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=de AND item_id=20)<>1 THEN RAISE EXCEPTION 'Complemento alterou origem anterior';END IF;
 -- A inserção acima exercita a captura de um complemento sintético, não uma segunda execução ativa.
 UPDATE bigmais_exp.producao_designacao_itens SET ativo=false WHERE designacao_id=co AND item_id=20;
 RAISE NOTICE 'OK: RPCs de criação, reenvio idempotente, multirrota, grupo legado, complemento e rollback';
END $$;
