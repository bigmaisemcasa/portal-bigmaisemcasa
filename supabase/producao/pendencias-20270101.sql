-- PRODUÇÃO: instalação independente. Nenhum dado experimental é copiado.
-- Origem das rotinas homologadas: DEV 7c71c406387f8b1614b9aac58af6780c8e8d84f6. Novos nomes e chave exclusiva de produção.
DO $pre$ BEGIN
 IF to_regclass('bigmais_exp.pendencias_v1') IS NOT NULL OR to_regclass('bigmais_exp.pendencias_contatos_v1') IS NOT NULL THEN RAISE EXCEPTION 'Módulo já instalado'; END IF;
 IF md5(pg_get_functiondef('bigmais_exp.acoes_perfil_base_exp(text)'::regprocedure))<>'a1e00106bca089b7c1b6a24a654457e8' OR md5(pg_get_functiondef('public.bigmais_exp_contexto_acesso()'::regprocedure))<>'31745c9eb11986ad43ce05cb1423bfe9' THEN RAISE EXCEPTION 'Base de permissões divergiu'; END IF;
END $pre$;
CREATE TABLE bigmais_exp.pendencias_v1 (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_pk bigint NOT NULL,
  loja text NOT NULL,
  pedido text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  itens jsonb NOT NULL CHECK (jsonb_typeof(itens) = 'array'),
  criado_por uuid NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  expira_em timestamptz NOT NULL,
  estado text NOT NULL DEFAULT 'aguardando' CHECK (estado IN ('aguardando','respondido','cancelado','processado')),
  escolhas jsonb,
  respondido_em timestamptz,
  encerrado_em timestamptz,
  encerrado_por uuid
);
ALTER TABLE bigmais_exp.pendencias_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bigmais_exp.pendencias_v1 FROM PUBLIC, anon, authenticated;
CREATE UNIQUE INDEX pendencias_aberta_v1 ON bigmais_exp.pendencias_v1(pedido_pk) WHERE estado='aguardando';
CREATE INDEX pendencias_pedido_v1 ON bigmais_exp.pendencias_v1(pedido_pk, criado_em DESC);

ALTER TABLE bigmais_exp.pendencias_v1 ADD COLUMN codigo_cifrado bytea;
CREATE TABLE bigmais_exp.pendencias_contatos_v1(loja_id text PRIMARY KEY REFERENCES bigmais_exp.lojas(id),telefone text NOT NULL CHECK(telefone ~ '^55[1-9][0-9]{9,10}$'),atualizado_por uuid NOT NULL,atualizado_em timestamptz NOT NULL DEFAULT now());
ALTER TABLE bigmais_exp.pendencias_contatos_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bigmais_exp.pendencias_contatos_v1 FROM PUBLIC,anon,authenticated;
DO $key$ BEGIN
 IF EXISTS(SELECT 1 FROM vault.secrets WHERE name='pendencias_recuperacao_v1') THEN RAISE EXCEPTION 'Chave já existe'; END IF;
 PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'pendencias_recuperacao_v1','Chave exclusiva de recuperação de links em produção');
END $key$;
CREATE FUNCTION bigmais_exp.pendencias_exigir_gestao_v1()
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM bigmais_exp.cargo_exigir_sessao_v1();
  IF NOT EXISTS (
    SELECT 1 FROM bigmais_exp.acessos_auth_exp a
    WHERE a.auth_id=auth.uid() AND a.ativo
      AND 'consultar_pedidos_producao'=ANY(a.acoes)
      AND ((a.perfil='admin' AND a.tipo_acesso='admin')
        OR (a.perfil IN ('atendimento','financeiro') AND a.tipo_acesso='operacional'
          AND 'gerenciar_pendencias_producao'=ANY(a.acoes)))
  ) THEN RAISE EXCEPTION 'Gestão de pendências não autorizada' USING ERRCODE='42501'; END IF;
END $function$
;
REVOKE ALL ON FUNCTION bigmais_exp.pendencias_exigir_gestao_v1() FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION bigmais_exp.pendencias_loja_autorizada_v1(p_loja_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM bigmais_exp.lojas l
    JOIN bigmais_exp.acessos_auth_exp a ON a.auth_id=auth.uid() AND a.ativo
    WHERE l.id=p_loja_id AND 'consultar_pedidos_producao'=ANY(a.acoes)
      AND ((a.perfil='admin' AND a.tipo_acesso='admin')
        OR (a.perfil IN ('atendimento','financeiro') AND a.tipo_acesso='operacional'
          AND 'gerenciar_pendencias_producao'=ANY(a.acoes)
          AND (l.id=a.loja_id OR l.id=ANY(a.lojas_adicionais))))
  );
$function$
;
REVOKE ALL ON FUNCTION bigmais_exp.pendencias_loja_autorizada_v1(p_loja_id text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION bigmais_exp.pendencias_chave_v1()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='pendencias_recuperacao_v1';
$function$
;
REVOKE ALL ON FUNCTION bigmais_exp.pendencias_chave_v1() FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION bigmais_exp.pendencias_candidatos_v1(p_pedido bigint)
 RETURNS TABLE(item_id bigint, qtd numeric, sugestao_sku text, designacao_id bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT i.id,
    least(i.qtd_original,round(di.quantidade-di.quantidade_separada,3)),
    nullif(btrim(di.sugestao_sku),''),di.designacao_id
  FROM bigmais_exp.pedidos p
  JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id
  JOIN bigmais_exp.producao_designacao_itens di ON di.item_id=i.id AND di.ativo AND NOT di.origem_superada
  JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id
  WHERE p.id=p_pedido AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL
    AND p.status_origem=ANY(bigmais_exp.producao_status_elegiveis_v1())
    AND d.situacao NOT IN ('CANCELADA','CANCELADO')
    AND d.canal_inicio IS DISTINCT FROM 'ACOUGUE'
    AND d.loja_id=p.loja_id
    AND di.concluido_em IS NOT NULL AND di.quantidade_separada>=0
    AND di.quantidade>di.quantidade_separada AND i.qtd_original>0
    AND upper(btrim(coalesce(i.unidade,'')))=upper(btrim(coalesce(di.unidade,'')))
    -- Uma pequena diferença de peso não equivale automaticamente à ruptura.
    AND (di.quantidade_separada=0 OR upper(btrim(di.unidade)) IN ('UN','UNIDADE','UNIDADES')
      OR lower(coalesce(di.motivo_divergencia,'')) LIKE '%indispon%')
    AND least(i.qtd_original,round(di.quantidade-di.quantidade_separada,3))>0
    AND NOT EXISTS (
      SELECT 1 FROM bigmais_exp.pendencias_v1 h
      CROSS JOIN LATERAL jsonb_array_elements(h.itens) x
      WHERE h.pedido_pk=p.id AND x->>'id'=i.id::text
        AND (h.estado IN ('respondido','processado') OR (h.estado='aguardando' AND h.expira_em>now()))
    );
$function$
;
REVOKE ALL ON FUNCTION bigmais_exp.pendencias_candidatos_v1(p_pedido bigint) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.bigmais_pendencias_staff_v1(p_acao text, p_pedido bigint, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE p bigmais_exp.pedidos%ROWTYPE; i bigmais_exp.pedidos_itens%ROWTYPE; c bigmais_exp.produtos%ROWTYPE;
  r bigmais_exp.pendencias_v1%ROWTYPE; x jsonb; itens jsonb:='[]'; sug jsonb; qtd numeric; preco numeric;
  alternativas jsonb; alt jsonb; q_sug numeric; preco_sug numeric; codigo text; prazo integer; sku_sug text; alvo uuid; n integer;
BEGIN
  PERFORM bigmais_exp.pendencias_exigir_gestao_v1();
  SELECT * INTO p FROM bigmais_exp.pedidos WHERE id=p_pedido AND arquivado_em IS NULL AND arquivo_id IS NULL;
  IF NOT FOUND OR NOT bigmais_exp.pendencias_loja_autorizada_v1(p.loja_id) THEN
    RAISE EXCEPTION 'Pedido não autorizado' USING ERRCODE='42501';
  END IF;
  IF p_acao='contatos' THEN
    RETURN jsonb_build_object('telefone_cliente',(SELECT nullif(btrim(c.dados->>'telefone'),'') FROM bigmais_exp.pedidos_clientes_posvenda_v1 c WHERE c.pedido_pk=p.id AND c.importacao_id=p.ultima_importacao_id),
      'telefone_setor',(SELECT telefone FROM bigmais_exp.pendencias_contatos_v1 WHERE loja_id=p.loja_id),
      'pode_configurar',EXISTS(SELECT 1 FROM bigmais_exp.acessos_auth_exp a WHERE a.auth_id=auth.uid() AND a.ativo AND a.perfil='admin' AND a.tipo_acesso='admin'));
  ELSIF p_acao='configurar_setor' THEN
    IF NOT EXISTS(SELECT 1 FROM bigmais_exp.acessos_auth_exp a WHERE a.auth_id=auth.uid() AND a.ativo AND a.perfil='admin' AND a.tipo_acesso='admin') THEN RAISE EXCEPTION 'Configuração restrita ao Admin' USING ERRCODE='42501'; END IF;
    IF coalesce(p_dados->>'telefone','') !~ '^55[1-9][0-9]{9,10}$' THEN RAISE EXCEPTION 'Telefone inválido; informe DDD e número brasileiro'; END IF;
    INSERT INTO bigmais_exp.pendencias_contatos_v1(loja_id,telefone,atualizado_por)
      VALUES(p.loja_id,p_dados->>'telefone',auth.uid()) ON CONFLICT(loja_id) DO UPDATE SET telefone=excluded.telefone,atualizado_por=excluded.atualizado_por,atualizado_em=clock_timestamp();
    RETURN jsonb_build_object('ok',true);
  ELSIF p_acao='recuperar' THEN
    IF upper(coalesce(p.status_origem,''))='CANCELADO' THEN RAISE EXCEPTION 'Pedido cancelado'; END IF;
    alvo:=(p_dados->>'id')::uuid;
    SELECT * INTO r FROM bigmais_exp.pendencias_v1 WHERE id=alvo AND pedido_pk=p.id AND loja=p.loja_id AND estado='aguardando' AND expira_em>clock_timestamp() FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Link não está vigente'; END IF;
    IF r.codigo_cifrado IS NULL THEN
      IF p_dados->>'renovar_legado' IS DISTINCT FROM 'true' THEN RETURN jsonb_build_object('estado','legado'); END IF;
      codigo:=replace(gen_random_uuid()::text,'-','');
      UPDATE bigmais_exp.pendencias_v1 SET token_hash=encode(sha256(convert_to(codigo,'UTF8')),'hex'),codigo_cifrado=extensions.pgp_sym_encrypt(codigo,bigmais_exp.pendencias_chave_v1()) WHERE id=r.id;
    ELSE
      codigo:=extensions.pgp_sym_decrypt(r.codigo_cifrado,bigmais_exp.pendencias_chave_v1());
      IF encode(sha256(convert_to(codigo,'UTF8')),'hex')<>r.token_hash THEN RAISE EXCEPTION 'Código inconsistente'; END IF;
    END IF;
    RETURN jsonb_build_object('codigo',codigo,'id',r.id,'expira_em',r.expira_em);
  ELSIF p_acao='consulta' THEN
    RETURN jsonb_build_object('pedido',p.pedido_id,'loja',coalesce((SELECT 'Loja '||l.numero||' - '||l.nome FROM bigmais_exp.lojas l WHERE l.id=p.loja_id),p.loja_id),'status',p.status_origem,'data',p.data_prevista,'preferencia',p.opcao_troca,
      'itens',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a.id::text,'sku',a.sku,'descricao',a.descricao,'unidade',a.unidade,'qtd',a.qtd_original,'preco',a.preco_venda) ORDER BY a.descricao,a.id) FROM bigmais_exp.pedidos_itens a WHERE a.pedido_pk=p.id AND a.qtd_original>0),'[]'::jsonb),
      'historico',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',t.id,'estado',CASE WHEN t.estado='aguardando' AND t.expira_em<=now() THEN 'expirado' ELSE t.estado END,'criado_em',t.criado_em,'expira_em',t.expira_em,'itens',t.itens,'escolhas',t.escolhas,'respondido_em',t.respondido_em,'recuperavel',t.codigo_cifrado IS NOT NULL) ORDER BY t.criado_em DESC) FROM (SELECT * FROM bigmais_exp.pendencias_v1 WHERE pedido_pk=p.id ORDER BY criado_em DESC LIMIT 20) t),'[]'::jsonb));
  ELSIF p_acao='sku' THEN
    IF length(COALESCE(p_dados->>'sku','')) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'SKU inválido'; END IF;
    SELECT count(*) INTO n FROM bigmais_exp.produtos WHERE sku=p_dados->>'sku';
    IF n<>1 THEN RAISE EXCEPTION 'SKU ausente ou ambíguo no catálogo'; END IF;
    SELECT * INTO c FROM bigmais_exp.produtos WHERE sku=p_dados->>'sku';
    RETURN jsonb_build_object('sku',c.sku,'descricao',c.descricao,'unidade',c.unidade);
  ELSIF p_acao='skus' THEN
    IF jsonb_typeof(p_dados->'skus') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Lista inválida'; END IF;
    IF jsonb_array_length(p_dados->'skus') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Limite de 100 SKUs'; END IF;
    RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('sku',t.sku,'descricao',t.descricao,'unidade',t.unidade))
      FROM (SELECT cat.sku,min(cat.descricao) descricao,min(cat.unidade) unidade FROM bigmais_exp.produtos cat
        WHERE cat.sku IN (SELECT value FROM jsonb_array_elements_text(p_dados->'skus'))
        GROUP BY cat.sku HAVING count(*)=1) t),'[]'::jsonb);
  ELSIF p_acao='criar' THEN
    IF upper(coalesce(p.status_origem,''))='CANCELADO' THEN RAISE EXCEPTION 'Pedido cancelado'; END IF;
    IF jsonb_typeof(p_dados->'itens') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Selecione itens'; END IF;
    IF jsonb_array_length(p_dados->'itens') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Selecione de 1 a 100 itens'; END IF;
    prazo:=(p_dados->>'minutos')::integer;
    IF prazo IS NULL OR prazo NOT BETWEEN 5 AND 1440 THEN RAISE EXCEPTION 'Prazo inválido'; END IF;
    FOR x IN SELECT value FROM jsonb_array_elements(p_dados->'itens') LOOP
      SELECT * INTO i FROM bigmais_exp.pedidos_itens WHERE pedido_pk=p.id AND id=(x->>'id')::bigint AND qtd_original>0;
      IF NOT FOUND OR EXISTS (SELECT 1 FROM jsonb_array_elements(itens) e WHERE e->>'id'=i.id::text) THEN RAISE EXCEPTION 'Item inválido ou repetido'; END IF;
      qtd:=(x->>'qtd')::numeric; preco:=(x->>'preco')::numeric;
      IF qtd IS NULL OR qtd<=0 OR qtd>i.qtd_original OR qtd<>round(qtd,3) OR preco IS NULL OR preco<0 OR preco>100000 OR preco<>round(preco,2) THEN RAISE EXCEPTION 'Confira quantidade e preço original'; END IF;
      IF upper(coalesce(i.unidade,'')) IN ('UN','UNIDADE','UNIDADES') AND qtd<>trunc(qtd) THEN RAISE EXCEPTION 'Quantidade por unidade deve ser inteira'; END IF;
      alternativas:='[]'::jsonb;
      IF x ? 'sugestoes' THEN
        IF jsonb_typeof(x->'sugestoes') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Alternativas inválidas'; END IF;
        IF jsonb_array_length(x->'sugestoes')>10 THEN RAISE EXCEPTION 'Máximo de dez alternativas por item'; END IF;
      END IF;
      FOR alt IN SELECT value FROM jsonb_array_elements(CASE WHEN x ? 'sugestoes' THEN x->'sugestoes'
        WHEN nullif(trim(x->>'sku_sug'),'') IS NOT NULL THEN jsonb_build_array(jsonb_build_object('sku',x->>'sku_sug','qtd',x->>'qtd_sug','preco',x->>'preco_sug')) ELSE '[]'::jsonb END) LOOP
        sku_sug:=nullif(trim(alt->>'sku'),'');
        SELECT count(*) INTO n FROM bigmais_exp.produtos WHERE sku=sku_sug;
        IF n<>1 OR sku_sug=i.sku OR EXISTS(SELECT 1 FROM jsonb_array_elements(alternativas) a WHERE a->>'sku'=sku_sug) THEN RAISE EXCEPTION 'Sugestão inválida, repetida ou ambígua'; END IF;
        SELECT * INTO c FROM bigmais_exp.produtos WHERE sku=sku_sug;
        q_sug:=(alt->>'qtd')::numeric; preco_sug:=(alt->>'preco')::numeric;
        IF q_sug IS NULL OR q_sug<=0 OR q_sug>10000 OR q_sug<>round(q_sug,3) OR preco_sug IS NULL OR preco_sug<0 OR preco_sug>100000 OR preco_sug<>round(preco_sug,2) THEN RAISE EXCEPTION 'Confira quantidade e preço da sugestão'; END IF;
        IF upper(coalesce(c.unidade,'')) IN ('UN','UNIDADE','UNIDADES') AND q_sug<>trunc(q_sug) THEN RAISE EXCEPTION 'Quantidade da sugestão deve ser inteira'; END IF;
        alternativas:=alternativas||jsonb_build_array(jsonb_build_object('sku',c.sku,'descricao',c.descricao,'unidade',c.unidade,'qtd',q_sug,'preco',preco_sug));
      END LOOP;
      sug:=alternativas->0;
      itens:=itens||jsonb_build_array(jsonb_build_object('id',i.id::text,'sku',i.sku,'descricao',i.descricao,'unidade',i.unidade,'qtd',qtd,'preco',preco,'sugestao',sug,'sugestoes',alternativas));
    END LOOP;
    PERFORM pg_advisory_xact_lock(84321,hashtext(p.id::text));
    UPDATE bigmais_exp.pendencias_v1 SET estado='cancelado',encerrado_em=now(),encerrado_por=auth.uid()
      WHERE pedido_pk=p.id AND estado='aguardando' AND expira_em<=now();
    IF EXISTS (SELECT 1 FROM bigmais_exp.pendencias_v1 WHERE pedido_pk=p.id AND estado='aguardando') THEN RAISE EXCEPTION 'Já existe um link aguardando resposta. Cancele-o antes de emitir outro.'; END IF;
    IF EXISTS (SELECT 1 FROM bigmais_exp.pendencias_v1 WHERE pedido_pk=p.id AND estado='respondido') THEN RAISE EXCEPTION 'Confira as respostas anteriores antes de emitir outro link.'; END IF;
    codigo:=replace(gen_random_uuid()::text,'-','');
    INSERT INTO bigmais_exp.pendencias_v1(pedido_pk,loja,pedido,token_hash,itens,criado_por,expira_em,codigo_cifrado)
      VALUES(p.id,p.loja_id,p.pedido_id,encode(sha256(convert_to(codigo,'UTF8')),'hex'),itens,auth.uid(),now()+make_interval(mins=>prazo),extensions.pgp_sym_encrypt(codigo,bigmais_exp.pendencias_chave_v1())) RETURNING * INTO r;
    RETURN jsonb_build_object('codigo',codigo,'id',r.id,'expira_em',r.expira_em);
  ELSIF p_acao IN ('cancelar','processar') THEN
    alvo:=(p_dados->>'id')::uuid;
    UPDATE bigmais_exp.pendencias_v1 SET estado=CASE p_acao WHEN 'cancelar' THEN 'cancelado' ELSE 'processado' END,codigo_cifrado=NULL,encerrado_em=now(),encerrado_por=auth.uid()
      WHERE id=alvo AND pedido_pk=p.id AND estado=CASE p_acao WHEN 'cancelar' THEN 'aguardando' ELSE 'respondido' END;
    IF NOT FOUND THEN RAISE EXCEPTION 'Estado alterado; atualize a consulta'; END IF;
    RETURN jsonb_build_object('ok',true);
  END IF;
  RAISE EXCEPTION 'Operação inválida';
END $function$
;
REVOKE ALL ON FUNCTION public.bigmais_pendencias_staff_v1(p_acao text, p_pedido bigint, p_dados jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bigmais_pendencias_staff_v1(p_acao text, p_pedido bigint, p_dados jsonb) TO authenticated;

CREATE FUNCTION public.bigmais_pendencias_cliente_v1(p_acao text, p_codigo text, p_escolhas jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r bigmais_exp.pendencias_v1%ROWTYPE; i jsonb; escolha text; v_termo text; v_item text; v_dep text; v_sku text; v_result jsonb;
BEGIN
  IF p_codigo IS NULL OR p_codigo !~ '^[0-9a-f]{32}$' OR p_acao IS NULL OR p_acao NOT IN ('consulta','responder','buscar_produtos') THEN RETURN jsonb_build_object('estado','indisponivel'); END IF;
  IF p_acao='responder' THEN
    SELECT * INTO r FROM bigmais_exp.pendencias_v1 WHERE token_hash=encode(sha256(convert_to(p_codigo,'UTF8')),'hex') FOR UPDATE;
  ELSE
    SELECT * INTO r FROM bigmais_exp.pendencias_v1 WHERE token_hash=encode(sha256(convert_to(p_codigo,'UTF8')),'hex');
  END IF;
  IF NOT FOUND OR r.estado='cancelado' OR r.expira_em<=now() THEN RETURN jsonb_build_object('estado','indisponivel'); END IF;
  -- Um link não autoriza operar sobre pedido cancelado, arquivado ou transferido.
  IF NOT EXISTS (
    SELECT 1 FROM bigmais_exp.pedidos p
    WHERE p.id=r.pedido_pk AND p.loja_id=r.loja
      AND p.arquivado_em IS NULL AND p.arquivo_id IS NULL
      AND upper(coalesce(p.status_origem,''))<>'CANCELADO'
  ) THEN RETURN jsonb_build_object('estado','indisponivel'); END IF;
  IF r.estado IN ('respondido','processado') THEN
    IF p_acao='responder' AND p_escolhas IS DISTINCT FROM r.escolhas THEN
      RETURN jsonb_build_object('estado','ja_respondido','respondido_em',r.respondido_em,'pedido',r.pedido,'telefone_setor',(SELECT telefone FROM bigmais_exp.pendencias_contatos_v1 WHERE loja_id=r.loja));
    END IF;
    RETURN jsonb_build_object('estado','respondido','respondido_em',r.respondido_em,'pedido',r.pedido,'telefone_setor',(SELECT telefone FROM bigmais_exp.pendencias_contatos_v1 WHERE loja_id=r.loja));
  END IF;
  IF p_acao='buscar_produtos' THEN
    -- O token vigente só autoriza consulta de descrição no departamento do item pendente.
    IF r.estado<>'aguardando' OR jsonb_typeof(p_escolhas) IS DISTINCT FROM 'object' THEN RETURN jsonb_build_object('estado','indisponivel'); END IF;
    v_termo:=btrim(coalesce(p_escolhas->>'termo','')); v_item:=p_escolhas->>'item_id';
    IF length(v_termo) NOT BETWEEN 3 AND 80 OR v_termo !~ '[[:alnum:]]{3}' OR v_item IS NULL
      THEN RETURN jsonb_build_object('estado','busca_invalida'); END IF;
    IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r.itens) j WHERE j->>'id'=v_item)
      THEN RETURN jsonb_build_object('estado','indisponivel'); END IF;
    SELECT b.departamento,b.sku INTO v_dep,v_sku FROM bigmais_exp.pedidos_itens b
      WHERE b.pedido_pk=r.pedido_pk AND b.id::text=v_item;
    IF NOT FOUND OR nullif(btrim(v_dep),'') IS NULL THEN RETURN jsonb_build_object('estado','ok','produtos','[]'::jsonb); END IF;
    SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.descricao,q.sku),'[]'::jsonb) INTO v_result
    FROM (
      SELECT c.sku,left(min(c.descricao),200) descricao,min(c.unidade) unidade
      FROM bigmais_exp.produtos c
      WHERE c.departamento=v_dep AND c.sku<>v_sku AND c.sku IS NOT NULL
        AND c.descricao IS NOT NULL AND btrim(c.descricao)<>''
        AND (c.sku=v_termo OR strpos(lower(c.descricao),lower(v_termo))>0)
      GROUP BY c.sku HAVING count(*)=1
      ORDER BY min(c.descricao),c.sku LIMIT 8
    ) q;
    RETURN jsonb_build_object('estado','ok','produtos',v_result);
  END IF;
  IF p_acao='consulta' THEN RETURN jsonb_build_object('estado','aguardando','pedido',r.pedido,'expira_em',r.expira_em,'agora_servidor',clock_timestamp(),'itens',r.itens); END IF;
  IF jsonb_typeof(p_escolhas) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Escolhas inválidas'; END IF;
  IF p_escolhas ? '_observacoes' THEN
    IF jsonb_typeof(p_escolhas->'_observacoes') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Observações inválidas'; END IF;
    IF EXISTS(SELECT 1 FROM jsonb_each(p_escolhas->'_observacoes') o
      WHERE jsonb_typeof(o.value)<>'string' OR length(btrim(o.value #>> '{}')) NOT BETWEEN 1 AND 240
      OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r.itens) j WHERE j->>'id'=o.key))
    THEN RAISE EXCEPTION 'Observações inválidas'; END IF;
  END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(p_escolhas-'_observacoes'))<>jsonb_array_length(r.itens) THEN RAISE EXCEPTION 'Responda todos os itens'; END IF;
  FOR i IN SELECT value FROM jsonb_array_elements(r.itens) LOOP
    escolha:=p_escolhas->>(i->>'id');
    IF jsonb_typeof(p_escolhas->(i->>'id')) IS DISTINCT FROM 'string' OR escolha IS NULL THEN RAISE EXCEPTION 'Escolha inválida'; END IF;
    IF escolha='retirar' THEN NULL;
    ELSIF escolha='aceitar' AND i->'sugestao' IS NOT NULL AND i->'sugestao'<>'null'::jsonb THEN NULL;
    ELSIF left(escolha,12)='alternativa:' AND EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(i->'sugestoes','[]'::jsonb)) a WHERE a->>'sku'=substring(escolha from 13)) THEN NULL;
    ELSIF left(escolha,6)='outro:' AND length(btrim(substring(escolha from 7))) BETWEEN 3 AND 240 THEN NULL;
    ELSE RAISE EXCEPTION 'Escolha inválida'; END IF;
  END LOOP;
  UPDATE bigmais_exp.pendencias_v1 SET estado='respondido',escolhas=p_escolhas,respondido_em=now(),codigo_cifrado=NULL WHERE id=r.id;
  RETURN jsonb_build_object('estado','respondido','pedido',r.pedido,'telefone_setor',(SELECT telefone FROM bigmais_exp.pendencias_contatos_v1 WHERE loja_id=r.loja));
END $function$
;
REVOKE ALL ON FUNCTION public.bigmais_pendencias_cliente_v1(p_acao text, p_codigo text, p_escolhas jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bigmais_pendencias_cliente_v1(p_acao text, p_codigo text, p_escolhas jsonb) TO authenticated,anon;

CREATE FUNCTION public.bigmais_pendencias_central_v1(p_acao text, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_dia date; v_loja text; v_estado text; v_pagina integer; v_busca text;
  v_pedido bigint; v_item bigint; v_original bigmais_exp.pedidos_itens%ROWTYPE; v_result jsonb;
  v_termo text; v_grupo text;
BEGIN
  PERFORM bigmais_exp.pendencias_exigir_gestao_v1();
  IF jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Filtros inválidos'; END IF;

  IF p_acao IN ('contatos_setor','salvar_contato_setor') THEN
    IF NOT EXISTS(SELECT 1 FROM bigmais_exp.acessos_auth_exp a WHERE a.auth_id=auth.uid() AND a.ativo AND a.perfil='admin' AND a.tipo_acesso='admin')
      THEN RAISE EXCEPTION 'Configuração restrita ao Admin' USING ERRCODE='42501'; END IF;
    IF p_acao='contatos_setor' THEN
      SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'rotulo','Loja '||l.numero||' - '||l.nome,'telefone',c.telefone) ORDER BY l.numero,l.nome),'[]'::jsonb)
      INTO v_result FROM bigmais_exp.lojas l LEFT JOIN bigmais_exp.pendencias_contatos_v1 c ON c.loja_id=l.id
      WHERE bigmais_exp.pendencias_loja_autorizada_v1(l.id);
      RETURN v_result;
    END IF;
    v_loja:=p_dados->>'loja';
    IF v_loja IS NULL OR NOT bigmais_exp.pendencias_loja_autorizada_v1(v_loja) THEN RAISE EXCEPTION 'Loja não autorizada' USING ERRCODE='42501'; END IF;
    IF coalesce(p_dados->>'telefone','') !~ '^55[1-9][0-9]{9,10}$' THEN RAISE EXCEPTION 'Informe DDD e número brasileiro válido'; END IF;
    INSERT INTO bigmais_exp.pendencias_contatos_v1(loja_id,telefone,atualizado_por)
      VALUES(v_loja,p_dados->>'telefone',auth.uid()) ON CONFLICT(loja_id) DO UPDATE SET telefone=excluded.telefone,atualizado_por=excluded.atualizado_por,atualizado_em=clock_timestamp();
    RETURN jsonb_build_object('ok',true);
  ELSIF p_acao='fila' THEN
    v_dia:=coalesce(nullif(p_dados->>'dia','')::date,(now() AT TIME ZONE 'America/Sao_Paulo')::date);
    v_loja:=nullif(btrim(p_dados->>'loja'),'');
    v_estado:=coalesce(nullif(p_dados->>'estado',''),'todos');
    v_pagina:=coalesce((p_dados->>'pagina')::integer,0);
    IF v_pagina NOT BETWEEN 0 AND 1000 OR v_estado NOT IN ('todos','a_tratar','aguardando','respondido','processado','expirado','cancelado') OR length(coalesce(v_loja,''))>150
      THEN RAISE EXCEPTION 'Filtros inválidos'; END IF;
    WITH base AS MATERIALIZED (
      SELECT p.id,p.pedido_id,p.loja_id,p.data_prevista,p.status_origem,
        coalesce((SELECT 'Loja '||l.numero||' - '||l.nome FROM bigmais_exp.lojas l WHERE l.id=p.loja_id),p.loja_id) loja_rotulo
      FROM bigmais_exp.pedidos p
      WHERE p.data_prevista=v_dia AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL
        AND (v_loja IS NULL OR p.loja_id=v_loja)
        AND bigmais_exp.pendencias_loja_autorizada_v1(p.loja_id)
    ), situacoes AS MATERIALIZED (
      SELECT b.id::text pedido_pk,b.pedido_id pedido,b.loja_id,b.loja_rotulo loja,b.data_prevista dia,b.status_origem status,
        CASE
          WHEN h.estado IN ('aguardando','respondido') THEN h.estado
          WHEN c.n>0 THEN 'a_tratar'
          ELSE h.estado
        END estado,
        CASE WHEN h.estado IN ('aguardando','respondido') THEN h.n WHEN c.n>0 THEN c.n ELSE h.n END itens,
        c.n candidatos,h.expira_em,h.criado_em,h.escolhas
      FROM base b
      LEFT JOIN LATERAL (
        SELECT CASE WHEN t.estado='aguardando' AND t.expira_em<=now() THEN 'expirado'
          WHEN t.estado='aguardando' AND upper(coalesce(b.status_origem,''))='CANCELADO' THEN 'cancelado'
          ELSE t.estado END estado,
          jsonb_array_length(t.itens) n,t.expira_em,t.criado_em,t.escolhas
        FROM bigmais_exp.pendencias_v1 t WHERE t.pedido_pk=b.id
        ORDER BY CASE WHEN t.estado='aguardando' AND t.expira_em>now() THEN 0 WHEN t.estado='respondido' THEN 1 ELSE 2 END,
          t.criado_em DESC,t.id DESC LIMIT 1
      ) h ON true
      LEFT JOIN LATERAL (SELECT count(*)::integer n FROM bigmais_exp.pendencias_candidatos_v1(b.id)) c ON true
      WHERE h.estado IS NOT NULL OR c.n>0
    ), filtradas AS MATERIALIZED (
      SELECT *,CASE estado WHEN 'respondido' THEN 0 WHEN 'a_tratar' THEN 1 WHEN 'aguardando' THEN 2 WHEN 'expirado' THEN 3 ELSE 4 END prioridade
      FROM situacoes WHERE v_estado='todos' OR estado=v_estado
    ), pagina AS (
      SELECT * FROM filtradas ORDER BY prioridade,criado_em DESC NULLS LAST,pedido_pk DESC LIMIT 30 OFFSET v_pagina*30
    )
    SELECT jsonb_build_object('dia',v_dia,'pagina',v_pagina,'total',(SELECT count(*) FROM filtradas),
      'contagens',coalesce((SELECT jsonb_object_agg(estado,n) FROM (SELECT estado,count(*) n FROM situacoes GROUP BY estado) x),'{}'::jsonb),
      'registros',coalesce((SELECT jsonb_agg((to_jsonb(x)-'prioridade'-'escolhas')||jsonb_build_object('respostas',coalesce((
       SELECT jsonb_build_object('aceitos',count(*) FILTER(WHERE e.value='aceitar' OR left(e.value,12)='alternativa:'),
         'retirar',count(*) FILTER(WHERE e.value='retirar'),'outros',count(*) FILTER(WHERE left(e.value,6)='outro:'))
       FROM jsonb_each_text(coalesce(x.escolhas,'{}'::jsonb)) e WHERE e.key<>'_observacoes'
     ),'{}'::jsonb)) ORDER BY prioridade,criado_em DESC NULLS LAST,pedido_pk DESC) FROM pagina x),'[]'::jsonb))
    INTO v_result;
    RETURN v_result;
  ELSIF p_acao='buscar' THEN
    v_busca:=btrim(coalesce(p_dados->>'pedido',''));
    IF length(v_busca) NOT BETWEEN 1 AND 40 OR v_busca !~ '^[0-9A-Za-z._-]+$' THEN RAISE EXCEPTION 'Informe o número exato do pedido'; END IF;
    SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.dia DESC,x.loja),'[]'::jsonb) INTO v_result
    FROM (
      SELECT p.id::text pedido_pk,p.pedido_id pedido,p.loja_id,coalesce((SELECT 'Loja '||l.numero||' - '||l.nome FROM bigmais_exp.lojas l WHERE l.id=p.loja_id),p.loja_id) loja,p.data_prevista dia,p.status_origem status
      FROM bigmais_exp.pedidos p WHERE p.pedido_id=v_busca AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL
        AND bigmais_exp.pendencias_loja_autorizada_v1(p.loja_id)
      ORDER BY p.data_prevista DESC,p.loja_id LIMIT 30
    ) x;
    RETURN v_result;
  ELSIF p_acao IN ('preparar','sugestoes') THEN
    IF coalesce(p_dados->>'pedido_pk','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Pedido inválido'; END IF;
    v_pedido:=(p_dados->>'pedido_pk')::bigint;
    IF NOT EXISTS (SELECT 1 FROM bigmais_exp.pedidos p WHERE p.id=v_pedido AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL
      AND bigmais_exp.pendencias_loja_autorizada_v1(p.loja_id))
      THEN RAISE EXCEPTION 'Pedido não autorizado' USING ERRCODE='42501'; END IF;
    IF p_acao='preparar' THEN
      v_result:=public.bigmais_pendencias_staff_v1('consulta',v_pedido,'{}');
      RETURN v_result||jsonb_build_object('candidatos',coalesce((
        SELECT jsonb_agg(jsonb_build_object('id',c.item_id::text,'qtd',c.qtd,'sugestao_sku',c.sugestao_sku,'designacao_id',c.designacao_id::text))
        FROM bigmais_exp.pendencias_candidatos_v1(v_pedido) c
      ),'[]'::jsonb));
    END IF;
    IF coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Item inválido'; END IF;
    v_item:=(p_dados->>'item_id')::bigint;
    SELECT * INTO v_original FROM bigmais_exp.pedidos_itens WHERE id=v_item AND pedido_pk=v_pedido AND qtd_original>0;
    IF NOT FOUND THEN RAISE EXCEPTION 'Item não autorizado' USING ERRCODE='42501'; END IF;
    v_termo:=nullif(btrim(p_dados->>'termo'),'');
    IF v_termo IS NOT NULL AND length(v_termo) NOT BETWEEN 3 AND 80 THEN RAISE EXCEPTION 'Busque por 3 a 80 caracteres'; END IF;
    SELECT e.grupo INTO v_grupo FROM bigmais_exp.composicao_equivalencias_v1 e
    WHERE e.tipo='SKU' AND e.chave=v_original.sku AND e.ativo LIMIT 1;
    IF v_termo IS NULL THEN
      SELECT lower(w) INTO v_termo FROM regexp_split_to_table(coalesce(v_original.descricao,''),'[^[:alnum:]]+') WITH ORDINALITY t(w,n)
      WHERE length(w)>=3 AND lower(w) NOT IN ('com','sem','para','tipo','unidade','produto') ORDER BY n LIMIT 1;
    END IF;
    -- Sugestões são candidatos de catálogo, nunca evidência de estoque ou preço atual.
    WITH candidatos AS (
      SELECT c.sku,c.descricao,c.unidade,c.departamento,
        CASE WHEN v_grupo IS NOT NULL AND e.grupo=v_grupo THEN 'equivalencia' ELSE 'catalogo' END origem,
        CASE WHEN c.sku=v_termo OR c.ean=v_termo THEN 0
          WHEN v_grupo IS NOT NULL AND e.grupo=v_grupo THEN 1
          WHEN c.departamento=v_original.departamento AND c.unidade=v_original.unidade THEN 2 ELSE 3 END prioridade
      FROM bigmais_exp.produtos c
      LEFT JOIN bigmais_exp.composicao_equivalencias_v1 e ON e.tipo='SKU' AND e.chave=c.sku AND e.ativo
      WHERE c.sku IS NOT NULL AND c.sku<>v_original.sku
        AND (c.sku=v_termo OR c.ean=v_termo
          OR (v_grupo IS NOT NULL AND e.grupo=v_grupo)
          OR (v_termo IS NOT NULL AND strpos(lower(coalesce(c.descricao,'')),lower(v_termo))>0
            AND (p_dados->>'termo' IS NOT NULL OR c.departamento=v_original.departamento)))
        AND (SELECT count(*) FROM bigmais_exp.produtos z WHERE z.sku=c.sku)=1
      ORDER BY prioridade,c.descricao,c.sku LIMIT 12
    )
    SELECT coalesce(jsonb_agg(to_jsonb(x)-'prioridade' ORDER BY prioridade,descricao,sku),'[]'::jsonb) INTO v_result FROM candidatos x;
    RETURN v_result;
  END IF;
  RAISE EXCEPTION 'Operação inválida';
END $function$
;
REVOKE ALL ON FUNCTION public.bigmais_pendencias_central_v1(p_acao text, p_dados jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bigmais_pendencias_central_v1(p_acao text, p_dados jsonb) TO authenticated;

CREATE FUNCTION public.bigmais_pendencias_conferencia_v1(p_acao text, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '10s'
AS $function$
DECLARE a bigmais_exp.acessos_auth_exp%ROWTYPE; v_dia date; v_loja text; v_pagina integer; v_pedido text; v_pk bigint; v_result jsonb;
BEGIN
 PERFORM bigmais_exp.cargo_exigir_sessao_v1();
 SELECT * INTO a FROM bigmais_exp.acessos_auth_exp WHERE auth_id=auth.uid() AND ativo;
 IF NOT FOUND OR NOT ((a.perfil='admin' AND a.tipo_acesso='admin') OR
  (a.tipo_acesso='operacional' AND a.perfil IN ('atendimento','financeiro') AND 'consultar_designacoes_producao'=ANY(a.acoes) AND 'conferir_retiradas_producao'=ANY(a.acoes))) THEN RAISE EXCEPTION 'Conferência não autorizada' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Filtros inválidos'; END IF;
 IF p_acao='fila' THEN
  v_dia:=coalesce(nullif(p_dados->>'dia','')::date,(now() AT TIME ZONE 'America/Sao_Paulo')::date);
  v_loja:=nullif(p_dados->>'loja','');v_pedido:=nullif(btrim(p_dados->>'pedido'),'');v_pagina:=coalesce((p_dados->>'pagina')::integer,0);
  IF v_pagina NOT BETWEEN 0 AND 1000 OR (v_pedido IS NOT NULL AND v_pedido !~ '^[0-9]{1,20}$') THEN RAISE EXCEPTION 'Filtros inválidos'; END IF;
  WITH base AS MATERIALIZED (
   SELECT p.id::text pedido_pk,p.pedido_id pedido,'Loja '||l.numero||' - '||l.nome loja,p.data_prevista dia,h.estado,h.respondido_em,jsonb_array_length(h.itens) itens
   FROM bigmais_exp.pedidos p JOIN bigmais_exp.lojas l ON l.id=p.loja_id
   JOIN LATERAL(SELECT t.estado,t.respondido_em,t.itens FROM bigmais_exp.pendencias_v1 t WHERE t.pedido_pk=p.id AND t.loja=p.loja_id AND t.estado IN ('respondido','processado') ORDER BY (t.estado='respondido') DESC,t.respondido_em DESC NULLS LAST,t.id DESC LIMIT 1) h ON true
   WHERE p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND upper(coalesce(p.status_origem,''))<>'CANCELADO'
    AND (CASE WHEN v_pedido IS NULL THEN p.data_prevista=v_dia ELSE p.pedido_id=v_pedido END)
    AND (v_loja IS NULL OR p.loja_id=v_loja)
    AND (a.perfil='admin' OR p.loja_id=a.loja_id OR p.loja_id=ANY(a.lojas_adicionais))
  ), pag AS (SELECT * FROM base ORDER BY (estado='respondido') DESC,respondido_em DESC NULLS LAST,pedido_pk DESC LIMIT 30 OFFSET v_pagina*30)
  SELECT jsonb_build_object('total',(SELECT count(*) FROM base),'registros',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY (estado='respondido') DESC,respondido_em DESC NULLS LAST,pedido_pk DESC) FROM pag x),'[]'::jsonb)) INTO v_result;
  RETURN v_result;
 ELSIF p_acao='detalhe' THEN
  IF coalesce(p_dados->>'pedido_pk','') !~ '^[1-9][0-9]{0,17}$' THEN RAISE EXCEPTION 'Pedido inválido'; END IF;
  v_pk:=(p_dados->>'pedido_pk')::bigint;
  SELECT jsonb_build_object('pedido',p.pedido_id,'loja','Loja '||l.numero||' - '||l.nome,'historico',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY (h.estado='respondido') DESC,h.respondido_em DESC NULLS LAST,h.id DESC) FROM (
   SELECT t.id,t.estado,t.itens,t.escolhas,t.respondido_em,t.expira_em FROM bigmais_exp.pendencias_v1 t WHERE t.pedido_pk=p.id AND t.loja=p.loja_id AND t.estado IN ('respondido','processado') ORDER BY (t.estado='respondido') DESC,t.respondido_em DESC NULLS LAST,t.id DESC LIMIT 20
  ) h),'[]'::jsonb))
  INTO v_result FROM bigmais_exp.pedidos p JOIN bigmais_exp.lojas l ON l.id=p.loja_id
  WHERE p.id=v_pk AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND upper(coalesce(p.status_origem,''))<>'CANCELADO' AND (a.perfil='admin' OR p.loja_id=a.loja_id OR p.loja_id=ANY(a.lojas_adicionais));
  IF v_result IS NULL THEN RAISE EXCEPTION 'Pedido não autorizado' USING ERRCODE='42501'; END IF;
  RETURN v_result;
 END IF;
 RAISE EXCEPTION 'Operação inválida';
END $function$
;
REVOKE ALL ON FUNCTION public.bigmais_pendencias_conferencia_v1(p_acao text, p_dados jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bigmais_pendencias_conferencia_v1(p_acao text, p_dados jsonb) TO authenticated;

CREATE FUNCTION bigmais_consulta_privada.consultar_pendencias_v1(p_pedido text, p_origem text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
DECLARE janela_atual timestamptz:=date_trunc('minute',clock_timestamp()); v_n integer; v_ids bigint[]; v_r bigmais_exp.pendencias_v1%ROWTYPE; v_itens jsonb; v_hoje date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 IF p_pedido IS NULL OR p_pedido !~ '^[0-9]{4,20}$' OR p_origem IS NULL OR p_origem !~ '^[a-f0-9]{64}$' THEN RETURN jsonb_build_object('erro','entrada'); END IF;
 DELETE FROM bigmais_consulta_privada.separacao_limites_v1 WHERE janela<janela_atual-interval '10 minutes';
 INSERT INTO bigmais_consulta_privada.separacao_limites_v1 AS l(chave,janela) VALUES('pendencias:global',janela_atual)
 ON CONFLICT(chave,janela) DO UPDATE SET tentativas=least(l.tentativas+1,121) RETURNING tentativas INTO v_n;
 IF v_n>120 THEN RETURN jsonb_build_object('erro','limite'); END IF;
 INSERT INTO bigmais_consulta_privada.separacao_limites_v1 AS l(chave,janela) VALUES('pendencias:'||p_origem,janela_atual)
 ON CONFLICT(chave,janela) DO UPDATE SET tentativas=least(l.tentativas+1,21) RETURNING tentativas INTO v_n;
 IF v_n>20 THEN RETURN jsonb_build_object('erro','limite'); END IF;
 -- Número exato e inequívoco. Janela operacional: hoje/amanhã ou solicitação recente (24h).
 SELECT array_agg(p.id) INTO v_ids FROM bigmais_exp.pedidos p
 WHERE p.pedido_id=p_pedido AND p.arquivado_em IS NULL AND p.arquivo_id IS NULL AND coalesce(p.status_origem,'') NOT ILIKE 'CANCEL%'
 AND (coalesce(p.data_prevista,p.data_pedido) BETWEEN v_hoje AND v_hoje+1
      OR EXISTS(SELECT 1 FROM bigmais_exp.pendencias_v1 t WHERE t.pedido_pk=p.id AND t.loja=p.loja_id AND greatest(t.criado_em,t.respondido_em)>=now()-interval '24 hours'));
 IF coalesce(cardinality(v_ids),0)<>1 THEN RETURN jsonb_build_object('erro','nao_encontrado'); END IF;
 SELECT t.* INTO v_r FROM bigmais_exp.pendencias_v1 t JOIN bigmais_exp.pedidos p ON p.id=t.pedido_pk AND p.loja_id=t.loja
 WHERE t.pedido_pk=v_ids[1] ORDER BY t.criado_em DESC,t.id DESC LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('erro','nao_encontrado'); END IF;
 IF v_r.estado NOT IN ('respondido','processado') THEN
  RETURN jsonb_build_object('pedido',p_pedido,'estado',CASE WHEN v_r.estado='aguardando' AND v_r.expira_em>now() THEN 'aguardando' ELSE 'sem_resposta' END,'itens','[]'::jsonb);
 END IF;
 -- Projeção explícita. Nunca retornar escolhas cruas, observações, preços, quantidades,
 -- telefone, nome, token ou conteúdo livre da solicitação de outra opção.
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'sku',left(i->>'sku',40),'descricao',left(i->>'descricao',240),
   'estado',CASE WHEN a.sug IS NOT NULL THEN 'aceito' WHEN e.escolha='retirar' THEN 'recusado' WHEN left(e.escolha,6)='outro:' THEN 'outra_opcao' ELSE 'sem_resposta' END,
   'substituto',CASE WHEN a.sug IS NULL THEN NULL ELSE jsonb_build_object('sku',left(a.sug->>'sku',40),'descricao',left(a.sug->>'descricao',240)) END
 ) ORDER BY ord),'[]'::jsonb) INTO v_itens
 FROM jsonb_array_elements(v_r.itens) WITH ORDINALITY j(i,ord)
 CROSS JOIN LATERAL (SELECT v_r.escolhas->>(i->>'id') escolha) e
 LEFT JOIN LATERAL (
  SELECT x.sug FROM jsonb_array_elements(CASE WHEN jsonb_typeof(i->'sugestoes')='array' THEN i->'sugestoes' WHEN jsonb_typeof(i->'sugestao')='object' THEN jsonb_build_array(i->'sugestao') ELSE '[]'::jsonb END) WITH ORDINALITY x(sug,seq)
  WHERE (e.escolha='aceitar' AND x.seq=1) OR e.escolha='alternativa:'||(x.sug->>'sku') ORDER BY x.seq LIMIT 1
 ) a ON true;
 RETURN jsonb_build_object('pedido',p_pedido,'estado','respondido','itens',v_itens);
END $function$
;
REVOKE ALL ON FUNCTION bigmais_consulta_privada.consultar_pendencias_v1(p_pedido text, p_origem text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION bigmais_consulta_privada.consultar_pendencias_v1(p_pedido text, p_origem text) TO service_role;

CREATE FUNCTION public.bigmais_consultar_pendencias_v1(p_pedido text, p_origem text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ SELECT bigmais_consulta_privada.consultar_pendencias_v1(p_pedido,p_origem); $function$
;
REVOKE ALL ON FUNCTION public.bigmais_consultar_pendencias_v1(p_pedido text, p_origem text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bigmais_consultar_pendencias_v1(p_pedido text, p_origem text) TO service_role;

CREATE OR REPLACE FUNCTION bigmais_exp.acoes_perfil_base_exp(p_perfil text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 SELECT CASE p_perfil
 WHEN 'admin' THEN ARRAY['consultar_produtos','cadastrar_produtos','editar_produtos','excluir_produtos','gerenciar_departamentos','gerenciar_cestas','imprimir_cestas']::text[] || ARRAY['consultar','criar_dev_trc','editar_dev_trc','criar_estorno','encaminhar_financeiro','concluir_estorno','consultar_entregas','criar_entregas','editar_entregas','excluir_entregas','fechar_competencias','gerenciar_usuarios']::text[] || ARRAY['consultar_lojas','cadastrar_lojas','editar_lojas','consultar_entregadores','cadastrar_entregadores','editar_entregadores','inativar_entregadores','alterar_tarifas']::text[] || ARRAY['concluir_dev_trc','cancelar_solicitacoes','reabrir_solicitacoes','cancelar_estorno_financeiro','emitir_relatorios']::text[] || ARRAY['consultar_usuarios','cadastrar_usuarios','editar_usuarios','inativar_usuarios','redefinir_senhas','gerenciar_perfis']::text[] || ARRAY['consultar_separacao_producao','consultar_designacoes_producao','emitir_mapas_producao','consultar_relatorios_producao','consultar_pedidos_producao','gerenciar_designacoes_producao','conferir_retiradas_producao','importar_pedidos_producao','gerenciar_pendencias_producao']::text[]
 || ARRAY['cadastrar_colaboradores','consultar_advertencias','consultar_agenda','consultar_atestados','consultar_auditoria_colaboradores','consultar_colaboradores','consultar_ferias_folgas','consultar_jornadas','consultar_registros_funcionais','editar_colaboradores','gerenciar_eventos','gerenciar_ferias_folgas','gerenciar_jornadas','gerenciar_registros_funcionais','inativar_vinculo_colaborador','registrar_advertencias','registrar_atestados','vincular_colaboradores']::text[]
 || ARRAY['consultar_dashboard','consultar_dashboard_comercial','consultar_dashboard_produtos','consultar_dashboard_produtividade','consultar_dashboard_entregas','consultar_dashboard_conciliacao','consultar_dashboard_composicoes','consultar_dashboard_acompanhamento','gerenciar_dashboard_grupos']::text[]
 WHEN 'atendimento' THEN ARRAY['consultar_produtos','imprimir_cestas']::text[] || ARRAY['consultar','criar_dev_trc','editar_dev_trc','criar_estorno','consultar_entregas','criar_entregas','editar_entregas','excluir_entregas']::text[]
 WHEN 'financeiro' THEN ARRAY['consultar','encaminhar_financeiro','concluir_estorno']::text[]
 ELSE NULL::text[] END;
$function$
;
CREATE OR REPLACE FUNCTION public.bigmais_exp_contexto_acesso()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_acesso bigmais_exp.acessos_auth_exp%ROWTYPE;
BEGIN
 SELECT a.* INTO v_acesso FROM bigmais_exp.acessos_auth_exp a WHERE a.auth_id=auth.uid() AND a.ativo AND a.tipo_acesso IN ('operacional','admin');
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso administrativo indisponivel'; END IF;
 RETURN jsonb_build_object('dashboard_catalogo','v1','producao_catalogo','completo-v2','pendencias_catalogo','v1','colaboradores_catalogo','unificado-v1','nome',(select u.nome from bigmais_exp.usuarios u where u.usuario_id=v_acesso.usuario_id),'perfil',v_acesso.perfil,'acoes',CASE WHEN v_acesso.perfil='admin' AND v_acesso.tipo_acesso='admin' THEN ARRAY(SELECT DISTINCT x FROM unnest(coalesce(v_acesso.acoes,ARRAY[]::text[]) || ARRAY(SELECT codigo FROM bigmais_exp.catalogo_permissoes_exp WHERE modulo='Dashboard' AND estado='existente')) x ORDER BY x) ELSE v_acesso.acoes END,'escopo_global',NOT EXISTS(SELECT 1 FROM bigmais_exp.lojas l WHERE NOT bigmais_exp.loja_no_escopo_exp(v_acesso.perfil,v_acesso.loja_id,v_acesso.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)),'lojas',
 (SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'rotulo','Loja '||l.numero||' - '||l.nome) ORDER BY l.numero,l.id),'[]'::jsonb) FROM bigmais_exp.lojas l WHERE bigmais_exp.loja_no_escopo_exp(v_acesso.perfil,v_acesso.loja_id,v_acesso.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)));
END $function$
;
INSERT INTO bigmais_exp.catalogo_permissoes_exp(codigo,modulo,descricao,escopo,estado,dependencias,sensivel) VALUES('gerenciar_pendencias_producao','Producao','Gerenciar pendências de pedidos','loja','existente',ARRAY['consultar_pedidos_producao'],false);
UPDATE bigmais_exp.acessos_auth_exp SET acoes=array_append(acoes,'gerenciar_pendencias_producao') WHERE perfil='admin' AND tipo_acesso='admin' AND NOT ('gerenciar_pendencias_producao'=ANY(acoes));
-- Ensaio sem persistir pedidos, contatos, códigos ou respostas.
DO $test$
DECLARE u uuid; sess uuid; v_p bigint; v_loja text; v_num text; v_i bigint; v_sku text; v_qtd numeric; v_un text; v_alt text; r jsonb; rr jsonb; v_code text; v_id uuid; negado boolean;
BEGIN
 IF has_table_privilege('authenticated','bigmais_exp.pendencias_v1','SELECT') OR has_table_privilege('anon','bigmais_exp.pendencias_v1','SELECT') OR has_function_privilege('authenticated','bigmais_exp.pendencias_chave_v1()','EXECUTE') OR has_function_privilege('anon','public.bigmais_pendencias_staff_v1(text,bigint,jsonb)','EXECUTE') OR has_function_privilege('anon','public.bigmais_consultar_pendencias_v1(text,text)','EXECUTE') THEN RAISE EXCEPTION 'Exposição de dados'; END IF;
 BEGIN
 SELECT a.auth_id,s.id INTO STRICT u,sess FROM bigmais_exp.acessos_auth_exp a JOIN auth.sessions s ON s.user_id=a.auth_id WHERE a.ativo AND a.perfil='admin' AND a.tipo_acesso='admin' AND 'consultar_pedidos_producao'=ANY(a.acoes) AND (s.not_after IS NULL OR s.not_after>now()) ORDER BY s.created_at DESC LIMIT 1;
 PERFORM set_config('request.jwt.claim.sub',u::text,true);PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',sess,'role','authenticated')::text,true);
 SELECT p.id,p.loja_id,p.pedido_id,i.id,i.sku,i.qtd_original,i.unidade INTO STRICT v_p,v_loja,v_num,v_i,v_sku,v_qtd,v_un
 FROM bigmais_exp.pedidos p JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id
 WHERE p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND coalesce(p.status_origem,'') NOT ILIKE 'CANCEL%' AND p.pedido_id ~ '^[0-9]{4,20}$' AND i.qtd_original>=1
 AND (SELECT count(*) FROM bigmais_exp.pedidos q WHERE q.pedido_id=p.pedido_id AND q.arquivo_id IS NULL AND q.arquivado_em IS NULL)=1 ORDER BY p.id DESC LIMIT 1;
 SELECT c.sku INTO STRICT v_alt FROM bigmais_exp.produtos c WHERE c.sku IS NOT NULL AND c.sku<>v_sku AND c.descricao IS NOT NULL GROUP BY c.sku HAVING count(*)=1 LIMIT 1;
 IF public.bigmais_exp_contexto_acesso()->>'pendencias_catalogo'<>'v1' THEN RAISE EXCEPTION 'Catálogo indisponível'; END IF;
 r:=public.bigmais_pendencias_central_v1('contatos_setor','{}');IF jsonb_array_length(r)<1 THEN RAISE EXCEPTION 'Lojas indisponíveis';END IF;
 r:=public.bigmais_pendencias_central_v1('salvar_contato_setor',jsonb_build_object('loja',v_loja,'telefone','5533000000000'));IF r->>'ok'<>'true' THEN RAISE EXCEPTION 'Configuração falhou';END IF;
 r:=public.bigmais_pendencias_central_v1('preparar',jsonb_build_object('pedido_pk',v_p::text));IF NOT r ? 'itens' THEN RAISE EXCEPTION 'Preparo falhou';END IF;
 r:=public.bigmais_pendencias_staff_v1('criar',v_p,jsonb_build_object('minutos',20,'itens',jsonb_build_array(jsonb_build_object('id',v_i::text,'qtd',1,'preco',10,'sugestoes',jsonb_build_array(jsonb_build_object('sku',v_alt,'qtd',1,'preco',11))))));
 v_code:=r->>'codigo';v_id:=(r->>'id')::uuid;
 rr:=public.bigmais_pendencias_staff_v1('recuperar',v_p,jsonb_build_object('id',v_id));
 IF rr->>'codigo' IS DISTINCT FROM v_code OR rr->>'expira_em' IS DISTINCT FROM r->>'expira_em' THEN RAISE EXCEPTION 'Recuperação falhou';END IF;
 rr:=public.bigmais_pendencias_cliente_v1('consulta',v_code,'{}');IF rr->>'estado'<>'aguardando' OR rr->>'agora_servidor' IS NULL THEN RAISE EXCEPTION 'Consulta cliente falhou';END IF;
 rr:=public.bigmais_pendencias_cliente_v1('responder',v_code,jsonb_build_object(v_i::text,'alternativa:'||v_alt,'_observacoes',jsonb_build_object(v_i::text,'NOTA_TESTE')));
 IF rr->>'estado'<>'respondido' OR rr->>'telefone_setor'<>'5533000000000' THEN RAISE EXCEPTION 'Resposta falhou';END IF;
 rr:=public.bigmais_consultar_pendencias_v1(v_num,repeat('a',64));IF rr->>'estado'<>'respondido' OR rr->'itens'->0->>'estado'<>'aceito' OR rr->'itens'->0->'substituto'->>'sku' IS DISTINCT FROM v_alt OR rr::text LIKE '%NOTA_TESTE%' OR rr::text LIKE '%preco%' THEN RAISE EXCEPTION 'Consulta pública inválida';END IF;
 rr:=public.bigmais_pendencias_conferencia_v1('detalhe',jsonb_build_object('pedido_pk',v_p::text));IF jsonb_array_length(rr->'historico')<>1 OR rr::text LIKE '%'||v_code||'%' THEN RAISE EXCEPTION 'Conferência inválida';END IF;
 RAISE EXCEPTION USING ERRCODE='PZ011',MESSAGE='Reverter ensaio';
 EXCEPTION WHEN SQLSTATE 'PZ011' THEN NULL; END;
 IF EXISTS(SELECT 1 FROM bigmais_exp.pendencias_v1) OR EXISTS(SELECT 1 FROM bigmais_exp.pendencias_contatos_v1) THEN RAISE EXCEPTION 'Ensaio persistiu';END IF;
END $test$;
