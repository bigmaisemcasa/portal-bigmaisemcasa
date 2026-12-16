-- Fase 6C.1: cálculo conservador do saldo de complemento, somente leitura.
-- Não cria designação, não relaxa os índices existentes, não altera o envio anterior.
-- A criação futura deve recalcular sob trava e validar a mesma conferência.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE FUNCTION bigmais_exp.producao_previa_complemento_v740(p_designacao bigint,p_item bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO '' AS $$
DECLARE s bigmais_exp.producao_designacao_snapshot_v1%ROWTYPE;
 d bigmais_exp.producao_designacoes%ROWTYPE; di bigmais_exp.producao_designacao_itens%ROWTYPE;
 p bigmais_exp.pedidos%ROWTYPE; i bigmais_exp.pedidos_itens%ROWTYPE;
 base jsonb; alvo numeric; fisico numeric; saldo numeric; conf text;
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
 IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens x WHERE x.item_id=p_item AND x.designacao_id<>p_designacao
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
 saldo:=i.qtd_origem-fisico;
 IF fisico<0 OR (s.unidade='UN' AND (i.qtd_origem<>trunc(i.qtd_origem) OR fisico<>trunc(fisico)))
 THEN RETURN base||jsonb_build_object('motivo','CONFERENCIA_ESPECIFICA');END IF;
 -- Uma falta anterior, por si só, não justifica novo envio.
 IF i.qtd_origem<=alvo OR saldo<=0 THEN RETURN base||jsonb_build_object('motivo','SEM_SALDO');END IF;
 conf:=md5(jsonb_build_array(s.designacao_id,s.item_id,s.capturado_em,s.origem,s.quantidade,s.unidade,
  d.finalizado_em,di.revisao_execucao,di.quantidade_separada,di.registro_encerramento,
  p.ultima_importacao_id,p.status_origem,p.data_prevista,p.rota,p.modalidade,i.qtd_origem,i.sku,i.ean,i.observacao)::text);
 RETURN base||jsonb_build_object('disponivel',true,'motivo',NULL,'quantidade_original',s.quantidade,
  'quantidade_atual',i.qtd_origem,'quantidade_registrada',fisico,'quantidade_complementar',saldo,
  'unidade',s.unidade,'conferencia',conf,'pedido_id',s.pedido_id);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_previa_complemento_v740(bigint,bigint) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
