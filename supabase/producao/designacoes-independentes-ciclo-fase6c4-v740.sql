-- Fase 6C.4: encerramento conferido da reserva consumida e complementos sucessivos.
-- CANDIDATA: somente baixa integral ou cancelamento sem execução física.
BEGIN;
SET LOCAL lock_timeout='3s';
-- A unicidade da reserva ativa por item continua obrigatória; a chave consumida
-- permanece única para sempre. Histórico legado mantém o índice anterior.
CREATE UNIQUE INDEX producao_um_complemento_legado_v740 ON bigmais_exp.producao_designacao_itens(complemento_de,item_id)
 WHERE complemento_de IS NOT NULL AND reserva_complemento_v740 IS NULL;
DROP INDEX bigmais_exp.producao_um_complemento_por_origem_idx;
DROP INDEX bigmais_exp.producao_um_item_complemento_v740;
CREATE OR REPLACE FUNCTION bigmais_exp.producao_previa_complemento_v740(p_designacao bigint,p_item bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO '' AS $$
DECLARE s bigmais_exp.producao_designacao_snapshot_v1%ROWTYPE;
 d bigmais_exp.producao_designacoes%ROWTYPE; di bigmais_exp.producao_designacao_itens%ROWTYPE;
 p bigmais_exp.pedidos%ROWTYPE; i bigmais_exp.pedidos_itens%ROWTYPE;
 base jsonb; alvo numeric; fisico numeric; saldo numeric; conf text; historico jsonb:='[]'; c record;
BEGIN
 base:=jsonb_build_object('modo','PREVIA_COMPLEMENTO','designacao_id',p_designacao::text,'item_id',p_item::text,
  'disponivel',false,'quantidade_complementar',NULL,'cria_designacao',false);
 SELECT * INTO s FROM bigmais_exp.producao_designacao_snapshot_v1 WHERE designacao_id=p_designacao AND item_id=p_item;
 IF NOT FOUND THEN RETURN base||jsonb_build_object('motivo','SEM_SNAPSHOT');END IF;
 SELECT * INTO STRICT d FROM bigmais_exp.producao_designacoes WHERE id=p_designacao;
 SELECT * INTO STRICT di FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=p_designacao AND item_id=p_item;
 IF d.situacao IS DISTINCT FROM 'RASCUNHO' OR d.finalizado_em IS NULL OR di.concluido_em IS NULL OR di.quantidade_separada IS NULL
  OR NOT di.ativo OR di.origem_superada OR di.registro_encerramento IS NULL OR bigmais_exp.producao_pedido_retirado_v740(p_designacao,p_item)
 THEN RETURN base||jsonb_build_object('motivo','ENVIO_NAO_ELEGIVEL');END IF;
 -- Não inferir saldo de uma cadeia, de baixa substituída ou de ajuste físico legado.
 IF di.complemento_de IS NOT NULL OR coalesce(di.saldo_anterior,0)<>0 OR coalesce(di.retirado_acumulado,0)<>0
  OR di.alvo_conferido IS NOT NULL OR di.sugestao_sku IS NOT NULL OR di.sugestao_ean IS NOT NULL OR di.sugestao_descricao IS NOT NULL
  OR EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes a WHERE a.designacao_id=p_designacao AND a.item_id=p_item)
 THEN RETURN base||jsonb_build_object('motivo','CONFERENCIA_ESPECIFICA');END IF;
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens x WHERE x.item_id=p_item AND x.designacao_id<>p_designacao AND x.reserva_complemento_v740 IS NULL
  AND (x.ativo OR x.iniciado_em IS NOT NULL OR x.concluido_em IS NOT NULL OR x.quantidade_separada IS NOT NULL))
 THEN RETURN base||jsonb_build_object('motivo','OUTRO_VINCULO');END IF;
 SELECT * INTO p FROM bigmais_exp.pedidos WHERE id=s.pedido_pk;
 SELECT * INTO i FROM bigmais_exp.pedidos_itens WHERE id=p_item;
 IF p.id IS NULL OR i.id IS NULL OR p.loja_id IS DISTINCT FROM s.loja_id OR d.loja_id IS DISTINCT FROM s.loja_id
  OR p.pedido_id IS DISTINCT FROM s.pedido_id OR i.pedido_pk IS DISTINCT FROM s.pedido_pk
  OR p.arquivo_id IS NOT NULL OR p.arquivado_em IS NOT NULL OR NOT coalesce(p.status_origem=ANY(bigmais_exp.producao_status_elegiveis_v1()),false)
  OR i.item_cortado IS TRUE OR i.item_incluido IS TRUE OR i.qtd_origem IS NULL OR i.qtd_origem<=0
 THEN RETURN base||jsonb_build_object('motivo','PEDIDO_NAO_ELEGIVEL');END IF;
 IF i.sku IS DISTINCT FROM s.origem->>'sku' OR i.ean IS DISTINCT FROM s.origem->>'ean'
  OR i.unidade IS DISTINCT FROM s.unidade OR i.departamento IS DISTINCT FROM s.origem->>'departamento'
  OR (CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END) IS DISTINCT FROM s.origem->>'rota'
  OR p.modalidade IS DISTINCT FROM s.origem->>'modalidade' OR i.observacao IS DISTINCT FROM s.origem->>'observacao'
  OR (s.unidade='KG' AND coalesce(i.observacao,'')~* '^[[:space:]]*[0-9]+[[:space:]]+unidade')
 THEN RETURN base||jsonb_build_object('motivo','CONFERENCIA_ESPECIFICA');END IF;
 alvo:=coalesce(di.alvo_origem,s.quantidade);
 fisico:=di.quantidade_separada;
 -- Somar somente resultados de complementos encerrados e conferidos.
 FOR c IN SELECT x.*,h.situacao AS situacao_envio,h.finalizado_em,r.liberado_em,r.designacao_origem,r.quantidade AS qtd_reserva,
    r.quantidade_registrada AS fisico_reserva,r.quantidade_atual AS alvo_reserva,ss.origem AS dados_envio,ss.pedido_pk,ss.loja_id
  FROM bigmais_exp.producao_designacao_itens x JOIN bigmais_exp.producao_designacoes h ON h.id=x.designacao_id
  JOIN bigmais_exp.producao_reservas_complemento_v740 r ON r.chave=x.reserva_complemento_v740
  JOIN bigmais_exp.producao_designacao_snapshot_v1 ss ON ss.designacao_id=x.designacao_id AND ss.item_id=x.item_id
  WHERE x.item_id=p_item AND x.reserva_complemento_v740 IS NOT NULL ORDER BY x.designacao_id
 LOOP
  IF c.designacao_origem IS DISTINCT FROM p_designacao OR c.complemento_de IS DISTINCT FROM p_designacao
   OR c.loja_id IS DISTINCT FROM s.loja_id OR c.pedido_pk IS DISTINCT FROM s.pedido_pk
   OR c.dados_envio->>'sku' IS DISTINCT FROM s.origem->>'sku' OR c.dados_envio->>'ean' IS DISTINCT FROM s.origem->>'ean'
   OR c.unidade IS DISTINCT FROM s.unidade OR c.dados_envio->>'observacao' IS DISTINCT FROM s.origem->>'observacao'
   OR c.liberado_em IS NULL OR c.finalizado_em IS NULL OR c.registro_encerramento IS NULL
   OR c.origem_superada OR c.sugestao_sku IS NOT NULL OR c.sugestao_ean IS NOT NULL OR c.sugestao_descricao IS NOT NULL
   OR c.alvo_conferido IS NOT NULL OR coalesce(c.retirado_acumulado,0)<>0
   OR bigmais_exp.producao_pedido_retirado_v740(c.designacao_id,p_item)
   OR EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes z WHERE z.designacao_id=c.designacao_id AND z.item_id=p_item)
   OR c.saldo_anterior IS DISTINCT FROM fisico OR c.fisico_reserva IS DISTINCT FROM fisico
   OR c.quantidade IS DISTINCT FROM c.qtd_reserva OR c.alvo_origem IS DISTINCT FROM c.alvo_reserva
  THEN RETURN base||jsonb_build_object('motivo','CONFERENCIA_ESPECIFICA');END IF;
  IF c.situacao_envio='CANCELADA' AND NOT c.ativo AND c.iniciado_em IS NULL AND c.concluido_em IS NULL AND c.quantidade_separada IS NULL THEN
   NULL; -- Sem execução: o saldo e o alvo anterior não mudam.
  ELSIF c.situacao_envio='RASCUNHO' AND c.ativo AND c.concluido_em IS NOT NULL AND c.quantidade_separada=c.quantidade THEN
   fisico:=fisico+c.quantidade_separada;alvo:=greatest(alvo,c.alvo_origem);
  ELSE RETURN base||jsonb_build_object('motivo','CONFERENCIA_ESPECIFICA');END IF;
  historico:=historico||jsonb_build_array(jsonb_build_array(c.designacao_id,c.finalizado_em,c.situacao_envio,c.revisao_execucao,c.quantidade_separada,c.reserva_complemento_v740,c.liberado_em,c.registro_encerramento));
 END LOOP;
 saldo:=i.qtd_origem-fisico;
 IF fisico<0 OR (s.unidade='UN' AND (i.qtd_origem<>trunc(i.qtd_origem) OR fisico<>trunc(fisico)))
 THEN RETURN base||jsonb_build_object('motivo','CONFERENCIA_ESPECIFICA');END IF;
 -- Uma falta anterior, por si só, não justifica novo envio.
 IF i.qtd_origem<=alvo OR saldo<=0 THEN RETURN base||jsonb_build_object('motivo','SEM_SALDO');END IF;
 conf:=md5(jsonb_build_array(s.designacao_id,s.item_id,s.capturado_em,s.origem,s.quantidade,s.unidade,
  d.finalizado_em,di.revisao_execucao,di.quantidade_separada,di.registro_encerramento,
  p.ultima_importacao_id,p.status_origem,p.data_prevista,p.rota,p.modalidade,i.qtd_origem,i.sku,i.ean,i.observacao,historico)::text);
 RETURN base||jsonb_build_object('disponivel',true,'motivo',NULL,'quantidade_original',s.quantidade,
  'quantidade_atual',i.qtd_origem,'quantidade_registrada',fisico,'quantidade_complementar',saldo,
  'unidade',s.unidade,'conferencia',conf,'pedido_id',s.pedido_id);
END $$;

-- Liberação da reserva consumida somente após conclusão integral ou cancelamento
-- sem execução do item, com histórico fixado e revisão física administrativa.
CREATE OR REPLACE FUNCTION bigmais_exp.producao_impedir_liberacao_consumida_v740()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.reserva_complemento_v740=OLD.chave) AND NOT EXISTS(
 SELECT 1 FROM bigmais_exp.producao_designacao_itens di JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id
 WHERE di.reserva_complemento_v740=OLD.chave AND di.registro_encerramento IS NOT NULL AND d.finalizado_em IS NOT NULL
 AND NOT bigmais_exp.producao_pedido_retirado_v740(d.id,di.item_id)
 AND NOT di.origem_superada AND di.alvo_conferido IS NULL AND coalesce(di.retirado_acumulado,0)=0
 AND di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL
 AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes z WHERE z.designacao_id=d.id AND z.item_id=di.item_id)
 AND ((d.situacao='CANCELADA' AND NOT di.ativo AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.quantidade_separada IS NULL)
 OR (d.situacao='RASCUNHO' AND di.ativo AND di.concluido_em IS NOT NULL AND di.quantidade_separada=di.quantidade))
 ) THEN RAISE EXCEPTION 'Reserva consumida exige encerramento físico inequívoco';END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION bigmais_exp.producao_conferir_complemento_encerrado_v740(p_ator uuid,p_sessao uuid,p_chave uuid,p_motivo text,p_confirmado boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE a bigmais_exp.acessos_auth_exp%ROWTYPE; r bigmais_exp.producao_reservas_complemento_v740%ROWTYPE;
 did bigint; d bigmais_exp.producao_designacoes%ROWTYPE;
BEGIN
 IF p_ator IS NULL OR p_chave IS NULL OR p_confirmado IS DISTINCT FROM true OR p_motivo IS NULL OR length(btrim(p_motivo)) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Confirme a conferência física, sincronização e justificativa';END IF;
 a:=bigmais_exp.producao_autorizar_escrita_v2(p_ator,p_sessao,'complementar');
 IF a.auth_id IS DISTINCT FROM p_ator OR NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação não autorizada';END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT * INTO r FROM bigmais_exp.producao_reservas_complemento_v740 WHERE chave=p_chave FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reserva indisponível';END IF;
 PERFORM bigmais_exp.producao_exigir_lojas_v2(a,ARRAY[r.loja_id]);
 SELECT designacao_id INTO did FROM bigmais_exp.producao_designacao_itens WHERE reserva_complemento_v740=p_chave;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reserva ainda não consumida';END IF;
 IF r.liberado_em IS NOT NULL THEN RETURN jsonb_build_object('modo','CONFERENCIA_COMPLEMENTO','id',did::text,'situacao','CONFERIDO','reenvio',true);END IF;
 SELECT * INTO STRICT d FROM bigmais_exp.producao_designacoes WHERE id=did FOR UPDATE;
 IF d.finalizado_em IS NULL THEN RAISE EXCEPTION 'Encerre o complemento antes de conferir';END IF;
 IF EXISTS(SELECT 1 FROM (SELECT DISTINCT ON (m.equipamento) m.pendentes FROM bigmais_exp.producao_coletores_monitor_v1 m JOIN auth.sessions se ON se.id=m.sessao_id WHERE se.user_id=d.separador_auth_id ORDER BY m.equipamento,m.ultima_comunicacao DESC NULLS FIRST) q WHERE q.pendentes IS DISTINCT FROM 0) THEN RAISE EXCEPTION 'Concilie a sincronização antes de conferir';END IF;
 -- O trigger verifica o encerramento inequívoco; nunca apagar o vínculo anterior.
 UPDATE bigmais_exp.producao_reservas_complemento_v740 SET liberado_em=clock_timestamp(),liberado_por=p_ator,motivo_liberacao=btrim(p_motivo) WHERE chave=p_chave;
 RETURN jsonb_build_object('modo','CONFERENCIA_COMPLEMENTO','id',did::text,'situacao','CONFERIDO','reenvio',false);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_conferir_complemento_encerrado_v740(uuid,uuid,uuid,text,boolean) FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE f text; antigo text; novo text; sig text;
BEGIN
 -- A liberação comum não pode substituir a conferência física de um complemento.
 SELECT pg_get_functiondef('bigmais_exp.producao_liberar_reserva_complemento_v740(uuid,uuid,uuid,text)'::regprocedure) INTO f;
 antigo:=$a$ IF r.liberado_em IS NOT NULL THEN RETURN jsonb_build_object('modo','RESERVA_COMPLEMENTO'$a$;
 novo:=$b$ IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.reserva_complemento_v740=r.chave) THEN RAISE EXCEPTION 'Reserva consumida; utilize a conferência de encerramento';END IF;
 IF r.liberado_em IS NOT NULL THEN RETURN jsonb_build_object('modo','RESERVA_COMPLEMENTO'$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato de liberação divergente';END IF;
 EXECUTE replace(f,antigo,novo);
 -- Reenvio de consumo após conferência retorna o id anterior, sem recriar.
 SELECT pg_get_functiondef('bigmais_exp.producao_consumir_reserva_v740(uuid,uuid,uuid,boolean)'::regprocedure) INTO f;
 antigo:=$a$IF NOT FOUND OR r.reservado_por IS DISTINCT FROM p_ator OR r.liberado_em IS NOT NULL THEN$a$;
 novo:=$b$IF NOT FOUND OR r.reservado_por IS DISTINCT FROM p_ator THEN$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato de consumo divergente';END IF;
 f:=replace(f,antigo,novo);
 antigo:=$a$ SELECT * INTO STRICT o FROM bigmais_exp.producao_designacoes WHERE id=r.designacao_origem FOR UPDATE;$a$;
 novo:=$b$ IF r.liberado_em IS NOT NULL THEN RAISE EXCEPTION 'Reserva indisponível';END IF;
 SELECT * INTO STRICT o FROM bigmais_exp.producao_designacoes WHERE id=r.designacao_origem FOR UPDATE;$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato de reenvio divergente';END IF;
 EXECUTE replace(f,antigo,novo);

 -- Cancelamento somente explícito e sem execução física, conservando histórico.
 SELECT pg_get_functiondef('bigmais_exp.producao_gestao_cancelar_v740(uuid,uuid,jsonb)'::regprocedure) INTO f;
 antigo:=$a$ IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=did AND di.complemento_de IS NOT NULL) THEN RAISE EXCEPTION 'Complemento exige revisão específica';END IF;$a$;
 novo:=$b$ IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=did AND di.complemento_de IS NOT NULL
 AND (di.reserva_complemento_v740 IS NULL OR operacao IS DISTINCT FROM 'cancelar_aberta' OR di.iniciado_em IS NOT NULL OR di.concluido_em IS NOT NULL OR di.quantidade_separada IS NOT NULL))
 THEN RAISE EXCEPTION 'Complemento exige revisão específica';END IF;$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato de cancelamento divergente';END IF;
 EXECUTE replace(f,antigo,novo);

 -- Uma única linha comercial: preferir o último complemento ativo, sem suprimir histórico na gestão.
 antigo:='AND (di.reserva_complemento_v740 IS NOT NULL OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens c WHERE c.item_id=di.item_id AND c.ativo AND c.reserva_complemento_v740 IS NOT NULL))';
 novo:='AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens c WHERE c.item_id=di.item_id AND c.ativo AND c.reserva_complemento_v740 IS NOT NULL AND (di.reserva_complemento_v740 IS NULL OR c.designacao_id>di.designacao_id))';
 FOREACH sig IN ARRAY ARRAY['bigmais_exp.producao_itens_internos_v2(bigmais_exp.acessos_auth_exp)','public.bigmais_exp_producao_coletor_v1(uuid,uuid,text,jsonb)','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','public.bigmais_exp_producao_departamentos_v1(uuid,uuid,text,jsonb)'] LOOP
  SELECT pg_get_functiondef(sig::regprocedure) INTO f;
  IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Contrato de consulta divergente: %',sig;END IF;
  EXECUTE replace(f,antigo,novo);
 END LOOP;
END $patch$;
COMMIT;
