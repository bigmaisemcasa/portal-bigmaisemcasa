\set ON_ERROR_STOP on
-- Fase 6B: consulta real, schema e autorização sintéticos, após fase 6A.
ALTER TABLE bigmais_exp.acessos_auth_exp ADD COLUMN tipo_acesso text DEFAULT 'admin',ADD COLUMN loja_id text DEFAULT '9',ADD COLUMN lojas_adicionais text[] DEFAULT ARRAY['9'];
ALTER TABLE bigmais_exp.producao_designacao_itens ADD COLUMN alvo_conferido numeric,ADD COLUMN revisao_conferida text;
CREATE OR REPLACE FUNCTION public.bigmais_exp_producao_consulta_v2(p_auth_id uuid, p_session_id uuid, p_area text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '55s'
AS $function$
DECLARE v_acesso bigmais_exp.acessos_auth_exp%ROWTYPE; v_result jsonb; v_rev bigint; v_acao text; v_raiz boolean; v_lojas text[];
BEGIN
 v_acao:=CASE p_area WHEN 'departamentos' THEN 'consultar_separacao_producao' WHEN 'designacoes' THEN 'consultar_designacoes_producao' WHEN 'mapas' THEN 'emitir_mapas_producao' WHEN 'relatorio' THEN 'consultar_relatorios_producao' ELSE NULL END;
 SELECT a.* INTO v_acesso FROM bigmais_exp.acessos_auth_exp a JOIN auth.sessions s ON s.user_id=a.auth_id
 WHERE a.auth_id=p_auth_id AND s.id=p_session_id AND (s.not_after IS NULL OR s.not_after>now()) AND a.ativo;
 IF NOT FOUND OR v_acao IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Consulta não autorizada'; END IF;
 IF NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação oficial não habilitada';END IF;
 v_raiz:=v_acesso.perfil='admin' AND v_acesso.tipo_acesso='admin' AND 'gerenciar_usuarios'=ANY(v_acesso.acoes);
 IF NOT v_raiz AND NOT (v_acesso.tipo_acesso='operacional' AND v_acesso.perfil IN ('atendimento','financeiro') AND NOT ('gerenciar_usuarios'=ANY(v_acesso.acoes)) AND v_acao=ANY(v_acesso.acoes)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Consulta não autorizada'; END IF;
 SELECT coalesce(array_agg(l.id),ARRAY[]::text[]) INTO v_lojas FROM bigmais_exp.lojas l WHERE bigmais_exp.loja_no_escopo_exp(v_acesso.perfil,v_acesso.loja_id,v_acesso.lojas_adicionais,'Loja '||l.numero||' - '||l.nome);
 SELECT coalesce(max(id),0) INTO v_rev FROM bigmais_exp.importacoes_pedidos WHERE status='CONCLUIDA';
  WITH base AS (
   SELECT i.id::text item_id,p.loja_id,'Loja '||l.numero||' - '||l.nome loja,p.pedido_id,p.pedido_erp,p.data_prevista,p.status_origem,p.modalidade,CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END rota,p.turno,
   i.sku,i.ean,i.descricao,i.departamento,coalesce(di.grupo_origem,bigmais_exp.producao_grupo_item_v1(p.loja_id,i.departamento,i.sku,di.designacao_id)) grupo_separacao,i.unidade,i.qtd_original,i.qtd_origem,i.item_incluido,i.item_ajustado,i.item_cortado,i.observacao,
   di.designacao_id::text designacao_id,d.canal_inicio canal_inicio,d.modo_separacao modo_separacao,d.separador_auth_id::text separador_id,a.nome separador,di.quantidade quantidade_designada,di.unidade unidade_designada,di.iniciado_em,di.concluido_em,di.quantidade_separada,di.motivo_divergencia,di.sugestao_sku,di.sugestao_ean,di.sugestao_descricao,d.finalizado_em,d.iniciado_coletor_em,di.revisao_execucao,(di.concluido_por=d.separador_auth_id) concluido_pelo_separador,
   di.origem_superada,di.complemento_de::text complemento_de,di.saldo_anterior,di.alvo_origem,(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0)) saldo_separado_acumulado,md5(jsonb_build_array(to_jsonb(i)-ARRAY['atualizado_em','preco_venda','valor_original','valor_origem','desconto'],p.status_origem,p.loja_id,p.rota,p.modalidade,p.data_prevista)::text) revisao_conferencia,
   di.retirado_acumulado,di.alvo_conferido,di.revisao_conferida,di.historico_retiradas,jsonb_array_length(di.historico_conciliacoes) conciliacoes_fisicas,di.registro_encerramento,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0))>0) OR (di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.complemento_de IS NULL AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1))) THEN 'CONFERIR' WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND (p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.complemento_de IS NULL AND d.situacao='RASCUNHO' THEN 'LIBERAR' WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN 'CONFERIR' ELSE NULL END acao_retirada,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0))>0) OR (di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.complemento_de IS NULL AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1))) THEN (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0)) WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN greatest(0,(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0))-(CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)) WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND (p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.complemento_de IS NULL AND d.situacao='RASCUNHO' THEN 0 ELSE NULL END quantidade_retirar,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0))>0) OR (di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.complemento_de IS NULL AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1))) THEN 0::numeric WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL OR di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND (p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.complemento_de IS NULL AND d.situacao='RASCUNHO' THEN (CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END) ELSE NULL END alvo_retirada,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0
   AND i.qtd_origem>coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade) AND i.qtd_origem>(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0))
   AND di.sugestao_sku IS NULL AND (i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade')
   AND a.ativo IS TRUE AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)
   THEN i.qtd_origem-(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0)) ELSE NULL END quantidade_complementar,
   CASE WHEN d.finalizado_em IS NOT NULL AND di.item_id IS NOT NULL AND (d.situacao='RASCUNHO' OR (d.situacao='CANCELADA' AND d.motivo_encerramento_admin IS NOT NULL AND di.concluido_em IS NOT NULL)) THEN
     coalesce(di.registro_encerramento->>'situacao_separacao',CASE WHEN di.concluido_em IS NULL OR di.quantidade_separada IS NULL THEN 'NAO_ELEGIVEL' WHEN di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END)
   WHEN di.origem_superada AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN CASE WHEN (di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade)) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
   WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND di.complemento_de IS NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (d.finalizado_em IS NOT NULL OR (a.ativo IS TRUE AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome))) AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND i.item_cortado IS NOT TRUE AND i.item_ajustado IS TRUE AND i.qtd_origem>0 AND di.quantidade_separada=i.qtd_origem AND di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL) THEN 'SEPARADO'
   WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND di.complemento_de IS NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (d.finalizado_em IS NOT NULL OR (a.ativo IS TRUE AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome))) AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.quantidade_separada=0 AND ((i.item_cortado IS TRUE AND i.qtd_origem=0) OR (i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku))) THEN 'DIVERGENCIA'
   WHEN di.item_id IS NOT NULL AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL AND di.revisao_conferida=md5(jsonb_build_array(to_jsonb(i)-ARRAY['atualizado_em','preco_venda','valor_original','valor_origem','desconto'],p.status_origem,p.loja_id,p.rota,p.modalidade,p.data_prevista)::text) AND di.revisao_origem=md5((to_jsonb(i)-'atualizado_em')::text) THEN CASE WHEN (di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade)) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
   WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL) OR (di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1 AND NOT EXISTS (SELECT 1 FROM bigmais_exp.pedidos_itens sub JOIN bigmais_exp.producao_designacao_itens si ON si.item_id=sub.id AND si.ativo WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND si.concluido_em IS NULL))) AND di.complemento_de IS NULL AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE')) THEN 'DIVERGENCIA'
   WHEN di.item_id IS NOT NULL AND di.alvo_conferido IS NOT NULL AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)<>di.alvo_conferido THEN 'REVISAR'
   WHEN di.item_id IS NOT NULL AND (di.revisao_origem<>md5((to_jsonb(i)-'atualizado_em')::text) OR (d.finalizado_em IS NULL AND (a.ativo IS NOT TRUE OR NOT bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome))) OR d.loja_id<>p.loja_id OR (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END) IS DISTINCT FROM i.departamento OR (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END OR (p.status_origem NOT IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND NOT (di.concluido_em IS NOT NULL AND p.status_origem IN ('EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE'))) OR p.arquivo_id IS NOT NULL) THEN 'REVISAR'
   WHEN di.concluido_em IS NOT NULL THEN CASE WHEN (di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade)) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
   WHEN di.iniciado_em IS NOT NULL THEN 'EM_SEPARACAO'
   WHEN di.item_id IS NOT NULL THEN 'DESIGNADO'
   WHEN di.item_id IS NULL AND i.item_incluido IS TRUE AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') THEN 'SEPARADO'
   WHEN p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.qtd_origem>0 AND i.item_cortado IS NOT TRUE AND i.departamento IS NOT NULL AND btrim(i.departamento)<>'' AND (p.modalidade='RETIRADA' OR nullif(btrim(p.rota),'') IS NOT NULL) THEN 'PENDENTE'
   ELSE 'NAO_ELEGIVEL' END situacao_separacao
   FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk JOIN bigmais_exp.lojas l ON l.id=p.loja_id JOIN bigmais_exp.importacoes_pedidos imp ON imp.id=p.ultima_importacao_id AND imp.status='CONCLUIDA'
   LEFT JOIN bigmais_exp.producao_designacao_itens di ON di.item_id=i.id AND di.ativo LEFT JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 a ON a.auth_id=d.separador_auth_id
   WHERE p.arquivo_id IS NULL AND (NOT bigmais_exp.producao_piloto_real_ativo() OR p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1 AND (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1) AND (bigmais_exp.producao_piloto_real_ativo() AND bigmais_exp.producao_lote_piloto_v1(imp.resumo,p.loja_id))
  AND bigmais_exp.loja_no_escopo_exp(v_acesso.perfil,v_acesso.loja_id,v_acesso.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)
  AND (d.id IS NULL OR d.loja_id=p.loja_id)
  )
  SELECT jsonb_build_object('modo','DEPARTAMENTOS','homologacao',true,'status_elegiveis',bigmais_exp.producao_status_elegiveis_v1(),'revisao',v_rev::text,
    'itens',(SELECT coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.loja_id,b.departamento,b.rota,b.pedido_id,b.sku),'[]') FROM base b),
    'colaboradores',CASE WHEN p_area='departamentos' AND (v_raiz OR ARRAY['consultar_separacao_producao','consultar_designacoes_producao','gerenciar_designacoes_producao']::text[] <@ v_acesso.acoes) THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.auth_id::text,'nome',a.nome,'lojas',(SELECT coalesce(jsonb_agg(l.id ORDER BY l.id),'[]') FROM bigmais_exp.lojas l WHERE l.id=ANY(a.lojas_adicionais) AND l.id=ANY(v_lojas))) ORDER BY a.nome,a.auth_id),'[]') FROM bigmais_exp.producao_identidades_separacao_v1 a WHERE a.ativo AND a.nome IS NOT NULL AND a.lojas_adicionais && v_lojas) ELSE '[]'::jsonb END,
    'habilitacoes','[]'::jsonb,
    'designacoes',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id::text,'loja_id',d.loja_id,'canal_inicio',d.canal_inicio,'departamento',d.departamento,'rota',d.rota_retirada,'modo_separacao',d.modo_separacao,'separador',a.nome,'situacao',d.situacao,'criado_em',d.criado_em,'motivo_encerramento_admin',d.motivo_encerramento_admin,'finalizado_em',d.finalizado_em,'separador_id',d.separador_auth_id::text,'loja_nome','Loja '||ld.numero||' - '||ld.nome,'previsoes',(SELECT coalesce(jsonb_agg(DISTINCT p.data_prevista),'[]'::jsonb) FROM bigmais_exp.producao_designacao_itens di JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk WHERE di.designacao_id=d.id AND p.loja_id=d.loja_id AND p.data_prevista IS NOT NULL),'pedidos_total',(SELECT count(DISTINCT p.id) FROM bigmais_exp.producao_designacao_itens di JOIN bigmais_exp.pedidos_itens i ON i.id=di.item_id JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk WHERE di.designacao_id=d.id AND p.loja_id=d.loja_id),'itens',(SELECT count(*) FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=d.id AND (di.ativo OR d.situacao='CANCELADA')),'retiradas',(SELECT count(*) FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=d.id AND jsonb_array_length(di.historico_retiradas)>0)) ORDER BY d.id DESC),'[]') FROM bigmais_exp.producao_designacoes d LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 a ON a.auth_id=d.separador_auth_id JOIN bigmais_exp.lojas ld ON ld.id=d.loja_id WHERE (bigmais_exp.producao_piloto_real_ativo() AND bigmais_exp.producao_designacao_piloto_v1(d.id)) AND bigmais_exp.loja_no_escopo_exp(v_acesso.perfil,v_acesso.loja_id,v_acesso.lojas_adicionais,'Loja '||ld.numero||' - '||ld.nome)))

 INTO v_result;
 -- Projeção por área. A resposta antiga integral permanece na RPC v1 para o administrador.
 -- Não expor histórico de outros usuários, IDs de habilitação nem chaves de requisição a leitores.
 v_result:=jsonb_build_object('modo','DEPARTAMENTOS','homologacao',true,'status_elegiveis',bigmais_exp.producao_status_elegiveis_v1(),'area',p_area,'revisao',v_rev::text,
 'itens',(SELECT coalesce(jsonb_agg(
 CASE WHEN p_area='mapas' THEN (SELECT jsonb_object_agg(k.key,k.value) FROM jsonb_each(j) k WHERE k.key=ANY(ARRAY['item_id','loja_id','loja','pedido_id','data_prevista','status_origem','modalidade','rota','turno','sku','ean','descricao','departamento','grupo_separacao','unidade','qtd_origem','item_cortado','observacao','separador','separador_id','situacao_separacao','origem_superada','complemento_de','quantidade_designada']))
 ELSE j-ARRAY['historico_retiradas','revisao_conferida']
 - CASE WHEN p_area='designacoes' AND (v_raiz OR ARRAY['consultar_separacao_producao','consultar_designacoes_producao','gerenciar_designacoes_producao']::text[] <@ v_acesso.acoes) THEN ARRAY[]::text[] ELSE ARRAY['quantidade_complementar'] END
 - CASE WHEN p_area='designacoes' AND (v_raiz OR ARRAY['consultar_designacoes_producao','conferir_retiradas_producao']::text[] <@ v_acesso.acoes) THEN ARRAY[]::text[] ELSE ARRAY['acao_retirada','quantidade_retirar','alvo_retirada'] END
 - CASE WHEN p_area='designacoes' AND (v_raiz OR ARRAY['consultar_separacao_producao','consultar_designacoes_producao','gerenciar_designacoes_producao']::text[] <@ v_acesso.acoes OR ARRAY['consultar_designacoes_producao','conferir_retiradas_producao']::text[] <@ v_acesso.acoes) THEN ARRAY[]::text[] ELSE ARRAY['revisao_conferencia'] END END ORDER BY ord),'[]')
 FROM jsonb_array_elements(v_result->'itens') WITH ORDINALITY e(j,ord)
 WHERE j->>'loja_id'=ANY(v_lojas)
 AND (p_area<>'mapas' OR j->>'situacao_separacao' IN ('PENDENTE','DESIGNADO','EM_SEPARACAO'))
 AND (p_area NOT IN ('designacoes','relatorio') OR j->>'designacao_id' IS NOT NULL)),
 'designacoes',CASE WHEN p_area='designacoes' THEN v_result->'designacoes' ELSE '[]'::jsonb END,
 'colaboradores',CASE WHEN p_area='departamentos' AND (v_raiz OR ARRAY['consultar_separacao_producao','consultar_designacoes_producao','gerenciar_designacoes_producao']::text[] <@ v_acesso.acoes) THEN
 (SELECT coalesce(jsonb_agg(jsonb_build_object('id',j->>'id','nome',j->>'nome','lojas',(SELECT coalesce(jsonb_agg(x),'[]') FROM jsonb_array_elements_text(j->'lojas') x WHERE x=ANY(v_lojas)))),'[]') FROM jsonb_array_elements(v_result->'colaboradores') j WHERE EXISTS(SELECT 1 FROM jsonb_array_elements_text(j->'lojas') x WHERE x=ANY(v_lojas))) ELSE '[]'::jsonb END,
 'habilitacoes','[]'::jsonb);
 RETURN v_result;
END $function$;

REVOKE ALL ON FUNCTION public.bigmais_exp_producao_consulta_v2(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_producao_consulta_v2(uuid,uuid,text) TO service_role;
-- Dependências do RPC administrativo integral, exclusivas da fixture.
ALTER TABLE bigmais_exp.producao_identidades_separacao_v1 ADD COLUMN elegivel boolean DEFAULT true;
ALTER TABLE bigmais_exp.producao_coletores_monitor_v1 ADD COLUMN revisao text,ADD COLUMN ultima_falha text;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE OR REPLACE FUNCTION public.bigmais_exp_producao_departamentos_v1(p_auth_id uuid, p_session_id uuid, p_operacao text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '55s'
AS $function$
DECLARE v_rev bigint;v_result jsonb;v_ids bigint[];v_chave uuid;v_sep uuid;v_id bigint;v_d bigmais_exp.producao_designacoes%ROWTYPE;v_item jsonb;v_q numeric;v_motivo text;v_item_id bigint;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM bigmais_exp.acessos_auth_exp a JOIN auth.sessions s ON s.user_id=a.auth_id WHERE a.auth_id=p_auth_id AND s.id=p_session_id AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) AND a.ativo AND a.perfil='admin' AND 'gerenciar_usuarios'=ANY(a.acoes)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso não autorizado';END IF;
 IF jsonb_typeof(p_dados) IS DISTINCT FROM 'object' OR octet_length(p_dados::text)>60000 THEN RAISE EXCEPTION 'Requisição inválida';END IF;
 IF NOT bigmais_exp.producao_piloto_real_ativo() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Operação oficial não habilitada';END IF;
 IF bigmais_exp.producao_piloto_real_ativo() AND p_operacao IN ('designar','cancelar','complementar','conferir_retirada') THEN RETURN public.bigmais_exp_producao_mutacao_v2(p_auth_id,p_session_id,p_operacao,p_dados);END IF;
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT coalesce(max(id),0) INTO v_rev FROM bigmais_exp.importacoes_pedidos WHERE status='CONCLUIDA';
 IF p_operacao='habilitar_separador' THEN
  IF (p_dados-ARRAY['auth_id','habilitado'])<>'{}' OR coalesce(p_dados->>'auth_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Administrador principal: consulta integral preserva habilitações e diagnóstico.
 r:=public.bigmais_exp_producao_departamentos_v1(uid,sess,'listar','{"gestao_independente":true}');
 IF r->>'modo' IS DISTINCT FROM 'DEPARTAMENTOS' OR jsonb_typeof(r->'habilitacoes') IS DISTINCT FROM 'array' OR jsonb_typeof(r->'diagnostico') IS DISTINCT FROM 'object' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'descricao'='Original da gestão') THEN RAISE EXCEPTION 'Consulta integral administrativa não preservada';END IF;
 r:=public.bigmais_exp_producao_departamentos_v1(uid,sess,'listar','{}');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção independente indevida no modo comercial administrativo';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;

 OR jsonb_typeof(p_dados->'habilitado') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Habilitação inválida';END IF;
  v_sep:=(p_dados->>'auth_id')::uuid;
  IF NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 a WHERE a.auth_id=v_sep AND (CASE WHEN (p_dados->>'habilitado')::boolean THEN a.elegivel ELSE a.habilitado END)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Colaborador indisponível para esta alteração';END IF;
  INSERT INTO bigmais_exp.producao_habilitacoes_separador_v1(auth_id,habilitado,alterado_por,alterado_em,historico)
  VALUES(v_sep,(p_dados->>'habilitado')::boolean,p_auth_id,clock_timestamp(),jsonb_build_array(jsonb_build_object('por',p_auth_id,'em',clock_timestamp(),'habilitado',(p_dados->>'habilitado')::boolean)))
  ON CONFLICT(auth_id) DO UPDATE SET habilitado=excluded.habilitado,alterado_por=excluded.alterado_por,alterado_em=excluded.alterado_em,historico=bigmais_exp.producao_habilitacoes_separador_v1.historico||excluded.historico
  WHERE bigmais_exp.producao_habilitacoes_separador_v1.habilitado IS DISTINCT FROM excluded.habilitado;
  RETURN jsonb_build_object('modo','HABILITACAO','homologacao',true,'auth_id',v_sep::text,'habilitado',(p_dados->>'habilitado')::boolean);
 ELSIF p_operacao='listar' THEN
  IF p_dados<>'{}'::jsonb THEN RAISE EXCEPTION 'Campos inesperados';END IF;
  WITH base AS (
   SELECT i.id::text item_id,p.loja_id,'Loja '||l.numero||' - '||l.nome loja,p.pedido_id,p.pedido_erp,p.data_prevista,p.status_origem,p.modalidade,CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END rota,p.turno,
   i.sku,i.ean,i.descricao,i.departamento,coalesce(di.grupo_origem,bigmais_exp.producao_grupo_item_v1(p.loja_id,i.departamento,i.sku,di.designacao_id)) grupo_separacao,i.unidade,i.qtd_original,i.qtd_origem,i.item_incluido,i.item_ajustado,i.item_cortado,i.observacao,
   di.designacao_id::text designacao_id,d.canal_inicio canal_inicio,d.modo_separacao modo_separacao,d.separador_auth_id::text separador_id,a.nome separador,di.quantidade quantidade_designada,di.unidade unidade_designada,di.iniciado_em,di.concluido_em,di.quantidade_separada,di.motivo_divergencia,di.sugestao_sku,di.sugestao_ean,di.sugestao_descricao,d.finalizado_em,d.iniciado_coletor_em,di.revisao_execucao,(di.concluido_por=d.separador_auth_id) concluido_pelo_separador,
   di.origem_superada,di.complemento_de::text complemento_de,di.saldo_anterior,di.alvo_origem,(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0)) saldo_separado_acumulado,md5(jsonb_build_array(to_jsonb(i)-ARRAY['atualizado_em','preco_venda','valor_original','valor_origem','desconto'],p.status_origem,p.loja_id,p.rota,p.modalidade,p.data_prevista)::text) revisao_conferencia,
   di.retirado_acumulado,di.alvo_conferido,di.revisao_conferida,di.historico_retiradas,jsonb_array_length(di.historico_conciliacoes) conciliacoes_fisicas,di.registro_encerramento,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0))>0) OR (di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.complemento_de IS NULL AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1))) THEN 'CONFERIR' WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND (p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.complemento_de IS NULL AND d.situacao='RASCUNHO' THEN 'LIBERAR' WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN 'CONFERIR' ELSE NULL END acao_retirada,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0))>0) OR (di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.complemento_de IS NULL AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1))) THEN (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0)) WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN greatest(0,(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0))-(CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)) WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND (p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.complemento_de IS NULL AND d.situacao='RASCUNHO' THEN 0 ELSE NULL END quantidade_retirar,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL AND (coalesce(di.saldo_anterior,0)+di.quantidade_separada-coalesce(di.retirado_acumulado,0))>0) OR (di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.complemento_de IS NULL AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1))) THEN 0::numeric WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL OR di.item_id IS NOT NULL AND NOT di.origem_superada AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND ((p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.qtd_origem<coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade))) AND di.sugestao_sku IS NULL AND ((CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)=0 OR i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade') AND (p.status_origem='CANCELADO' OR (p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (i.item_cortado IS TRUE OR i.qtd_origem<=0))) AND d.iniciado_coletor_em IS NULL AND d.finalizado_em IS NULL AND di.iniciado_em IS NULL AND di.concluido_em IS NULL AND di.complemento_de IS NULL AND d.situacao='RASCUNHO' THEN (CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END) ELSE NULL END alvo_retirada,
   CASE WHEN d.finalizado_em IS NOT NULL THEN NULL WHEN di.item_id IS NOT NULL AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL AND d.loja_id=p.loja_id AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0
   AND i.qtd_origem>coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade) AND i.qtd_origem>(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0))
   AND di.sugestao_sku IS NULL AND (i.unidade='UN' OR coalesce(i.observacao,'') !~* '^[[:space:]]*[0-9]+[[:space:]]+unidade')
   AND a.ativo IS TRUE AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)
   THEN i.qtd_origem-(coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0)) ELSE NULL END quantidade_complementar,
   CASE WHEN d.finalizado_em IS NOT NULL AND di.item_id IS NOT NULL AND (d.situacao='RASCUNHO' OR (d.situacao='CANCELADA' AND d.motivo_encerramento_admin IS NOT NULL AND di.concluido_em IS NOT NULL)) THEN
     coalesce(di.registro_encerramento->>'situacao_separacao',CASE WHEN di.concluido_em IS NULL OR di.quantidade_separada IS NULL THEN 'NAO_ELEGIVEL' WHEN di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END)
   WHEN di.origem_superada AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL THEN CASE WHEN (di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade)) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
   WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND di.complemento_de IS NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (d.finalizado_em IS NOT NULL OR (a.ativo IS TRUE AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome))) AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND i.item_cortado IS NOT TRUE AND i.item_ajustado IS TRUE AND i.qtd_origem>0 AND di.quantidade_separada=i.qtd_origem AND di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL) THEN 'SEPARADO'
   WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND di.complemento_de IS NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (d.finalizado_em IS NOT NULL OR (a.ativo IS TRUE AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome))) AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND di.quantidade_separada=0 AND ((i.item_cortado IS TRUE AND i.qtd_origem=0) OR (i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku))) THEN 'DIVERGENCIA'
   WHEN di.item_id IS NOT NULL AND d.finalizado_em IS NOT NULL AND di.concluido_em IS NOT NULL AND di.revisao_conferida=md5(jsonb_build_array(to_jsonb(i)-ARRAY['atualizado_em','preco_venda','valor_original','valor_origem','desconto'],p.status_origem,p.loja_id,p.rota,p.modalidade,p.data_prevista)::text) AND di.revisao_origem=md5((to_jsonb(i)-'atualizado_em')::text) THEN CASE WHEN (di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade)) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
   WHEN (di.item_id IS NOT NULL AND di.ativo AND NOT di.origem_superada AND d.finalizado_em IS NOT NULL AND d.situacao='RASCUNHO' AND di.concluido_em IS NOT NULL AND di.quantidade_separada IS NOT NULL AND d.loja_id=p.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END)=i.departamento AND di.unidade=i.unidade AND (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END AND i.item_cortado IS TRUE AND i.qtd_origem=0 AND di.quantidade_separada=0 AND coalesce(di.saldo_anterior,0)=0 AND coalesce(di.retirado_acumulado,0)=0 AND ((di.sugestao_sku IS NULL AND di.sugestao_ean IS NULL AND di.sugestao_descricao IS NULL) OR (di.sugestao_sku IS NOT NULL AND di.sugestao_sku<>i.sku AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1 AND NOT EXISTS (SELECT 1 FROM bigmais_exp.pedidos_itens sub JOIN bigmais_exp.producao_designacao_itens si ON si.item_id=sub.id AND si.ativo WHERE sub.pedido_pk=i.pedido_pk AND sub.sku=di.sugestao_sku AND si.concluido_em IS NULL))) AND di.complemento_de IS NULL AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE')) THEN 'DIVERGENCIA'
   WHEN di.item_id IS NOT NULL AND di.alvo_conferido IS NOT NULL AND p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND (CASE WHEN p.status_origem='CANCELADO' OR i.item_cortado IS TRUE OR i.qtd_origem<=0 THEN 0::numeric ELSE i.qtd_origem END)<>di.alvo_conferido THEN 'REVISAR'
   WHEN di.item_id IS NOT NULL AND (di.revisao_origem<>md5((to_jsonb(i)-'atualizado_em')::text) OR (d.finalizado_em IS NULL AND (a.ativo IS NOT TRUE OR NOT bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome))) OR d.loja_id<>p.loja_id OR (CASE WHEN d.modo_separacao='PEDIDO' THEN di.departamento_origem ELSE d.departamento END) IS DISTINCT FROM i.departamento OR (CASE WHEN d.modo_separacao='PEDIDO' THEN di.rota_origem ELSE d.rota_retirada END) IS DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END OR (p.status_origem NOT IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND NOT (di.concluido_em IS NOT NULL AND p.status_origem IN ('EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE'))) OR p.arquivo_id IS NOT NULL) THEN 'REVISAR'
   WHEN di.concluido_em IS NOT NULL THEN CASE WHEN (di.quantidade_separada=di.quantidade OR (di.unidade='KG' AND di.quantidade_separada>di.quantidade)) THEN 'SEPARADO' ELSE 'DIVERGENCIA' END
   WHEN di.iniciado_em IS NOT NULL THEN 'EM_SEPARACAO'
   WHEN di.item_id IS NOT NULL THEN 'DESIGNADO'
   WHEN di.item_id IS NULL AND i.item_incluido IS TRUE AND i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL AND p.status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA','ENTREGUE') THEN 'SEPARADO'
   WHEN p.status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1())) AND i.qtd_origem>0 AND i.item_cortado IS NOT TRUE AND i.departamento IS NOT NULL AND btrim(i.departamento)<>'' AND (p.modalidade='RETIRADA' OR nullif(btrim(p.rota),'') IS NOT NULL) THEN 'PENDENTE'
   ELSE 'NAO_ELEGIVEL' END situacao_separacao
   FROM bigmais_exp.pedidos_itens i JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk JOIN bigmais_exp.lojas l ON l.id=p.loja_id JOIN bigmais_exp.importacoes_pedidos imp ON imp.id=p.ultima_importacao_id AND imp.status='CONCLUIDA'
   LEFT JOIN bigmais_exp.producao_designacao_itens di ON di.item_id=i.id AND di.ativo LEFT JOIN bigmais_exp.producao_designacoes d ON d.id=di.designacao_id LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 a ON a.auth_id=d.separador_auth_id
   WHERE p.arquivo_id IS NULL AND (NOT bigmais_exp.producao_piloto_real_ativo() OR p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1 AND (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1) AND (bigmais_exp.producao_piloto_real_ativo() AND bigmais_exp.producao_lote_piloto_v1(imp.resumo,p.loja_id))
  )
  SELECT jsonb_build_object('modo','DEPARTAMENTOS','homologacao',true,'status_elegiveis',bigmais_exp.producao_status_elegiveis_v1(),'revisao',v_rev::text,
    'itens',(SELECT coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.loja_id,b.departamento,b.rota,b.pedido_id,b.sku),'[]') FROM base b),
    'colaboradores',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.auth_id::text,'nome',a.nome,'lojas',(SELECT coalesce(jsonb_agg(l.id ORDER BY l.id),'[]') FROM bigmais_exp.lojas l WHERE bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome))) ORDER BY a.nome,a.auth_id),'[]') FROM bigmais_exp.producao_identidades_separacao_v1 a WHERE a.ativo AND a.nome IS NOT NULL),
    'habilitacoes',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.auth_id::text,'nome',coalesce(a.nome,'Cadastro indisponível'),'lojas',(SELECT coalesce(jsonb_agg('Loja '||l.numero||' - '||l.nome ORDER BY l.numero),'[]') FROM bigmais_exp.lojas l WHERE l.id=ANY(a.lojas_adicionais)),'elegivel',a.elegivel,'habilitado',a.habilitado,'ativo',a.ativo) ORDER BY a.nome,a.auth_id),'[]') FROM bigmais_exp.producao_identidades_separacao_v1 a WHERE a.elegivel OR a.habilitado),
    'designacoes',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id::text,'loja_id',d.loja_id,'canal_inicio',d.canal_inicio,'departamento',d.departamento,'rota',d.rota_retirada,'modo_separacao',d.modo_separacao,'separador',a.nome,'situacao',d.situacao,'criado_em',d.criado_em,'itens',(SELECT count(*) FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=d.id AND (di.ativo OR d.situacao='CANCELADA')),'retiradas',(SELECT count(*) FROM bigmais_exp.producao_designacao_itens di WHERE di.designacao_id=d.id AND jsonb_array_length(di.historico_retiradas)>0)) ORDER BY d.id DESC),'[]') FROM bigmais_exp.producao_designacoes d LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 a ON a.auth_id=d.separador_auth_id WHERE bigmais_exp.producao_piloto_real_ativo() AND bigmais_exp.producao_designacao_piloto_v1(d.id)))
  INTO v_result;
  IF bigmais_exp.producao_piloto_real_ativo() THEN
    v_result := v_result || jsonb_build_object('diagnostico',(WITH pedidos_diag AS MATERIALIZED (
 SELECT p.id,p.loja_id,p.data_prevista,p.status_origem,p.modalidade,p.rota,p.ultima_importacao_id,imp.concluido_em
 FROM bigmais_exp.pedidos p JOIN bigmais_exp.importacoes_pedidos imp ON imp.id=p.ultima_importacao_id AND imp.status='CONCLUIDA'
 JOIN bigmais_exp.lojas l ON l.id=p.loja_id
 JOIN bigmais_exp.acessos_auth_exp aa ON aa.auth_id=p_auth_id AND aa.ativo
 WHERE p.arquivo_id IS NULL AND bigmais_exp.producao_lote_piloto_v1(imp.resumo,p.loja_id)
 AND bigmais_exp.loja_no_escopo_exp(aa.perfil,aa.loja_id,aa.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)
), janela AS MATERIALIZED (
 SELECT * FROM pedidos_diag WHERE data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date-1 AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1
), elegiveis AS MATERIALIZED (
 SELECT * FROM janela WHERE status_origem IN (SELECT unnest(bigmais_exp.producao_status_elegiveis_v1()))
)
SELECT jsonb_build_object(
 'ultima_importacao',(SELECT jsonb_build_object('lote',ultima_importacao_id::text,'concluido_em',concluido_em) FROM pedidos_diag ORDER BY ultima_importacao_id DESC LIMIT 1),
 'janela_pedidos',(SELECT count(*) FROM janela),
 'janela_itens',(SELECT count(*) FROM janela p JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id),
 'anteriores',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.loja_id,t.status),'[]'::jsonb) FROM (SELECT loja_id,status_origem status,count(*) pedidos,min(data_prevista) mais_antigo FROM pedidos_diag WHERE data_prevista<(now() AT TIME ZONE 'America/Sao_Paulo')::date-1 AND status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA') GROUP BY loja_id,status_origem) t),
 'sem_rota',(SELECT count(*) FROM elegiveis WHERE modalidade='ENTREGA' AND nullif(btrim(rota),'') IS NULL),
 'sem_previsao',(SELECT count(*) FROM pedidos_diag WHERE data_prevista IS NULL AND status_origem IN ('PAGAMENTO AUTORIZADO','EM SEPARACAO','AGUARDANDO LIBERACAO','EM FATURAMENTO','PRONTO PARA ENTREGA','DISPONIVEL PARA RETIRADA')),
 'itens_sem_departamento',(SELECT count(*) FROM elegiveis p JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id WHERE i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND nullif(btrim(i.departamento),'') IS NULL),
 'itens_sem_catalogo',(SELECT count(*) FROM elegiveis p JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id WHERE i.item_cortado IS NOT TRUE AND i.qtd_origem>0 AND i.produto_id IS NULL),
 'itens_un_fracionaria',(SELECT count(*) FROM elegiveis p JOIN bigmais_exp.pedidos_itens i ON i.pedido_pk=p.id WHERE i.item_cortado IS NOT TRUE AND i.unidade='UN' AND i.qtd_origem<>trunc(i.qtd_origem))
)));
    -- Estatísticas agregadas de operações permitidas; nunca devolver texto SQL.
    BEGIN
      v_result := jsonb_set(v_result, '{diagnostico,monitoramento_servidor}',
        (WITH medidas AS (
          SELECT substring(s.query FROM '(bigmais_exp_producao_(?:departamentos_v1|consulta_v2|coletor_v1|homologar_v2|painel_v2|mutacao_v2|historico_v2))') operacao,
            s.calls,s.total_exec_time,s.max_exec_time
          FROM extensions.pg_stat_statements s
          WHERE s.dbid=(SELECT oid FROM pg_catalog.pg_database WHERE datname=current_database())
            AND s.userid=(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='service_role')
            AND s.toplevel AND s.query ILIKE '%bigmais_exp_producao_%'
        ), agrupado AS (
          SELECT operacao,sum(calls) chamadas,
            round((sum(total_exec_time)/nullif(sum(calls),0))::numeric,2) media_ms,
            round(max(max_exec_time)::numeric,2) max_ms
          FROM medidas WHERE operacao IS NOT NULL AND calls>0 GROUP BY operacao
        )
        SELECT jsonb_build_object('desde',(SELECT stats_reset FROM extensions.pg_stat_statements_info),
          'operacoes',(SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.operacao),'[]'::jsonb) FROM agrupado a))),
        true);
    EXCEPTION WHEN undefined_table OR undefined_column OR insufficient_privilege THEN
      -- A indisponibilidade do diagnóstico não impede separar pedidos.
      NULL;
    END;
    v_result := jsonb_set(v_result,'{diagnostico,coletores}',
     (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.ultima_comunicacao DESC),'[]'::jsonb)
      FROM (SELECT * FROM (
       SELECT DISTINCT ON (equipamento) equipamento::text,revisao,pendentes,ultima_comunicacao,ultima_falha
       FROM bigmais_exp.producao_coletores_monitor_v1
       WHERE ultima_comunicacao >= clock_timestamp()-interval '24 hours'
       ORDER BY equipamento,ultima_comunicacao DESC
      ) u ORDER BY ultima_comunicacao DESC LIMIT 100) t),true);
  END IF;
  RETURN v_result;
 ELSIF p_operacao='designar' THEN
  IF (p_dados-ARRAY['revisao','chave','separador','loja','rota','departamento','itens'])<>'{}' OR jsonb_typeof(p_dados->'itens') IS DISTINCT FROM 'array' OR jsonb_array_length(p_dados->'itens') NOT BETWEEN 1 AND 1000 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_dados->'itens') x WHERE jsonb_typeof(x)<>'string' OR x#>>'{}' !~ '^[1-9][0-9]{0,17}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
) THEN RAISE EXCEPTION 'Seleção inválida';END IF;
  v_chave:=(p_dados->>'chave')::uuid;v_sep:=(p_dados->>'separador')::uuid;
  IF p_dados->>'revisao' IS DISTINCT FROM v_rev::text AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacoes WHERE chave_requisicao=v_chave) THEN RAISE EXCEPTION 'Importação alterada. Atualize a lista';END IF;
  SELECT array_agg((x#>>'{}')::bigint) INTO v_ids FROM jsonb_array_elements(p_dados->'itens') x;
  RETURN bigmais_exp.producao_designar_rascunho_v1(p_auth_id,p_session_id,v_sep,p_dados->>'loja',p_dados->>'rota',p_dados->>'departamento',v_ids,v_chave)||jsonb_build_object('modo','DESIGNACAO','homologacao',true);
 ELSIF p_operacao='conferir_retirada' THEN
  IF (p_dados-ARRAY['designacao_id','item_id','revisao','conferencia','chave','quantidade','motivo'])<>'{}' OR coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
 OR coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
 OR coalesce(p_dados->>'conferencia','') !~ '^[a-f0-9]{32}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
 OR coalesce(p_dados->>'chave','') !~ '^[a-fA-F0-9-]{36}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
 OR jsonb_typeof(p_dados->'quantidade') IS DISTINCT FROM 'string' OR coalesce(p_dados->>'quantidade','') !~ '^[0-9]{1,11}([.][0-9]{1,3})?
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
 OR jsonb_typeof(p_dados->'motivo') IS DISTINCT FROM 'string' OR length(btrim(p_dados->>'motivo')) NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Conferência inválida';END IF;
  v_id:=(p_dados->>'designacao_id')::bigint;v_item_id:=(p_dados->>'item_id')::bigint;v_chave:=(p_dados->>'chave')::uuid;v_q:=(p_dados->>'quantidade')::numeric;v_motivo:=btrim(p_dados->>'motivo');
  IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens di CROSS JOIN LATERAL jsonb_array_elements(di.historico_retiradas) h WHERE di.designacao_id=v_id AND di.item_id=v_item_id AND h->>'chave'=v_chave::text AND h->>'por'=p_auth_id::text AND h->>'conferencia'=p_dados->>'conferencia' AND (h->>'retirada')::numeric=v_q AND h->>'motivo'=v_motivo) THEN
   RETURN jsonb_build_object('modo','RETIRADA','homologacao',true,'id',v_id::text,'reenvio',true);
  END IF;
  IF p_dados->>'revisao' IS DISTINCT FROM v_rev::text THEN RAISE EXCEPTION 'Importação alterada. Atualize a lista';END IF;
  v_result:=public.bigmais_exp_producao_departamentos_v1(p_auth_id,p_session_id,'listar','{}');
  SELECT x INTO v_item FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'item_id'=v_item_id::text;
  IF v_item IS NULL OR v_item->>'situacao_separacao'<>'REVISAR' OR v_item->>'revisao_conferencia' IS DISTINCT FROM p_dados->>'conferencia' OR v_item->>'acao_retirada' IS NULL THEN RAISE EXCEPTION 'Item indisponível para conferência';END IF;
  IF v_q>(v_item->>'saldo_separado_acumulado')::numeric OR (v_item->>'unidade_designada'='UN' AND (v_q<>trunc(v_q) OR v_q<>(v_item->>'quantidade_retirar')::numeric)) OR ((v_item->>'alvo_retirada')::numeric=0 AND v_q<>(v_item->>'saldo_separado_acumulado')::numeric) OR ((v_item->>'quantidade_retirar')::numeric=0 AND v_q<>0) THEN RAISE EXCEPTION 'Confira a quantidade retirada';END IF;
  -- As baixas originais nunca são editadas. O movimento físico é registrado separadamente.
  UPDATE bigmais_exp.producao_designacao_itens di SET
   retirado_acumulado=di.retirado_acumulado+v_q,alvo_conferido=(v_item->>'alvo_retirada')::numeric,revisao_conferida=p_dados->>'conferencia',
   revisao_origem=md5((to_jsonb(i)-'atualizado_em')::text),
   ativo=CASE WHEN v_item->>'acao_retirada'='LIBERAR' THEN false ELSE di.ativo END,
   historico_retiradas=di.historico_retiradas||jsonb_build_array(jsonb_build_object('chave',v_chave,'por',p_auth_id,'em',clock_timestamp(),'conferencia',p_dados->>'conferencia','acao',v_item->>'acao_retirada','motivo',v_motivo,'anterior',coalesce(di.alvo_conferido,di.alvo_origem,di.quantidade),'atual',(v_item->>'alvo_retirada')::numeric,'retirada',v_q,'saldo_antes',(v_item->>'saldo_separado_acumulado')::numeric,'saldo_depois',(v_item->>'saldo_separado_acumulado')::numeric-v_q))
   FROM bigmais_exp.pedidos_itens i WHERE di.designacao_id=v_id AND di.item_id=v_item_id AND di.ativo AND NOT di.origem_superada AND i.id=di.item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Conferência não registrada';END IF;
  IF v_item->>'acao_retirada'='LIBERAR' AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND ativo) THEN UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA' WHERE id=v_id AND iniciado_coletor_em IS NULL AND finalizado_em IS NULL;END IF;
  RETURN jsonb_build_object('modo','RETIRADA','homologacao',true,'id',v_id::text,'retirada',v_q,'reenvio',false);
 ELSIF p_operacao='complementar' THEN
  IF (p_dados-ARRAY['designacao_id','item_id','revisao','conferencia','chave'])<>'{}' OR coalesce(p_dados->>'designacao_id','') !~ '^[1-9][0-9]{0,17}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
 OR coalesce(p_dados->>'item_id','') !~ '^[1-9][0-9]{0,17}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
 OR coalesce(p_dados->>'conferencia','') !~ '^[a-f0-9]{32}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
 OR coalesce(p_dados->>'chave','') !~ '^[a-fA-F0-9-]{36}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
 THEN RAISE EXCEPTION 'Revisão inválida';END IF;
  v_id:=(p_dados->>'designacao_id')::bigint;v_item_id:=(p_dados->>'item_id')::bigint;v_chave:=(p_dados->>'chave')::uuid;
  SELECT * INTO v_d FROM bigmais_exp.producao_designacoes WHERE chave_requisicao=v_chave;
  IF FOUND THEN
   IF v_d.criado_por<>p_auth_id OR NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_d.id AND item_id=v_item_id AND complemento_de=v_id) THEN RAISE EXCEPTION 'Chave em conflito';END IF;
   RETURN jsonb_build_object('modo','COMPLEMENTO','homologacao',true,'id',v_d.id::text,'reenvio',true);
  END IF;
  IF p_dados->>'revisao' IS DISTINCT FROM v_rev::text THEN RAISE EXCEPTION 'Importação alterada. Atualize a lista';END IF;
  v_result:=public.bigmais_exp_producao_departamentos_v1(p_auth_id,p_session_id,'listar','{}');
  SELECT x INTO v_item FROM jsonb_array_elements(v_result->'itens') x WHERE x->>'designacao_id'=v_id::text AND x->>'item_id'=v_item_id::text;
  IF v_item IS NULL OR v_item->>'situacao_separacao'<>'REVISAR' OR v_item->>'revisao_conferencia' IS DISTINCT FROM p_dados->>'conferencia' OR v_item->>'quantidade_complementar' IS NULL THEN RAISE EXCEPTION 'Item indisponível para complemento. Atualize a consulta';END IF;
  v_q:=(v_item->>'quantidade_complementar')::numeric;
  IF v_q<=0 THEN RAISE EXCEPTION 'Saldo inválido';END IF;
  UPDATE bigmais_exp.producao_designacao_itens SET origem_superada=true WHERE designacao_id=v_id AND item_id=v_item_id AND ativo AND NOT origem_superada AND concluido_em IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Revisão já tratada';END IF;
  INSERT INTO bigmais_exp.producao_designacoes(chave_requisicao,separador_auth_id,criado_por,loja_id,rota_retirada,departamento,modo_separacao)
  SELECT v_chave,separador_auth_id,p_auth_id,loja_id,rota_retirada,departamento,modo_separacao FROM bigmais_exp.producao_designacoes WHERE id=v_id AND finalizado_em IS NOT NULL AND situacao='RASCUNHO'
  RETURNING id INTO v_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Designação anterior não finalizada';END IF;
  INSERT INTO bigmais_exp.producao_designacao_itens(designacao_id,item_id,quantidade,unidade,revisao_origem,complemento_de,saldo_anterior,alvo_origem)
  SELECT v_id,i.id,v_q,i.unidade,md5((to_jsonb(i)-'atualizado_em')::text),(p_dados->>'designacao_id')::bigint,(v_item->>'saldo_separado_acumulado')::numeric,i.qtd_origem FROM bigmais_exp.pedidos_itens i WHERE i.id=v_item_id;
  RETURN jsonb_build_object('modo','COMPLEMENTO','homologacao',true,'id',v_id::text,'quantidade',v_q,'reenvio',false);
 ELSIF p_operacao IN ('iniciar','concluir') THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='A execução deve ser realizada exclusivamente pelo coletor';
 ELSIF p_operacao='cancelar' THEN
  IF (p_dados-ARRAY['id'])<>'{}' OR coalesce(p_dados->>'id','') !~ '^[1-9][0-9]{0,17}
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
 THEN RAISE EXCEPTION 'Designação inválida';END IF;
  v_id:=(p_dados->>'id')::bigint;
  SELECT * INTO v_d FROM bigmais_exp.producao_designacoes WHERE id=v_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Designação indisponível';END IF;
  IF v_d.situacao='RASCUNHO' THEN
   IF EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND complemento_de IS NOT NULL) THEN RAISE EXCEPTION 'Complemento exige revisão específica; não pode ser cancelado por esta operação';END IF;
   IF v_d.iniciado_coletor_em IS NOT NULL OR EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens WHERE designacao_id=v_id AND iniciado_em IS NOT NULL) THEN RAISE EXCEPTION 'Designação com execução iniciada não pode ser cancelada';END IF;
   UPDATE bigmais_exp.producao_designacao_itens SET ativo=false WHERE designacao_id=v_id AND ativo;
   UPDATE bigmais_exp.producao_designacoes SET situacao='CANCELADA' WHERE id=v_id;
  END IF;
  RETURN jsonb_build_object('modo','CANCELAMENTO','homologacao',true,'id',v_id::text,'situacao','CANCELADA');
 ELSE RAISE EXCEPTION 'Operação inválida';END IF;
END $function$;
REVOKE ALL ON FUNCTION public.bigmais_exp_producao_departamentos_v1(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_producao_departamentos_v1(uuid,uuid,text,jsonb) TO service_role;
\ir ../../supabase/producao/designacoes-independentes-gestao-fase6b-v740.sql
INSERT INTO bigmais_exp.pedidos(id,loja_id,pedido_id,data_prevista,modalidade,rota,status_origem,ultima_importacao_id) VALUES
 (23,'9','2023',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 13','EM SEPARACAO',100),
 (24,'9','2024',(now() AT TIME ZONE 'America/Sao_Paulo')::date,'ENTREGA','ROTA 07','EM SEPARACAO',100);
INSERT INTO bigmais_exp.pedidos_itens(id,pedido_pk,sku,ean,descricao,departamento,qtd_origem,unidade)
 VALUES(130,23,'130','1300','Original da gestão','MERCEARIA',2,'UN'),(131,24,'131','1310','Pedido retirado','MERCEARIA',1,'UN');
DO $$
DECLARE uid uuid:='00000000-0000-4000-8000-000000000001';sess uuid:='00000000-0000-4000-8000-000000000002';did bigint; r jsonb; j jsonb; h jsonb; dia date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date; antes jsonb;
BEGIN
 r:=bigmais_exp.producao_designar_pedidos_v1(uid,sess,uid,'9','ROTAS DIVERSAS','POR PEDIDO',ARRAY[130,131]::bigint[],'00000000-0000-4000-8000-000000000130');did:=(r->>'id')::bigint;
 SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) INTO antes FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did;
 UPDATE bigmais_exp.pedidos SET rota='ROTA 99',data_prevista=dia+10,status_origem='ENTREGUE' WHERE id=23;
 UPDATE bigmais_exp.pedidos_itens SET descricao='Comercial',qtd_origem=0,item_cortado=true WHERE id=130;
 UPDATE bigmais_exp.pedidos SET status_origem='CANCELADO' WHERE id=24;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130';
 IF j->>'descricao' IS DISTINCT FROM 'Original da gestão' OR j->>'rota' IS DISTINCT FROM 'ROTA 13' OR j->>'data_prevista' IS DISTINCT FROM dia::text OR j->>'situacao_separacao' IS DISTINCT FROM 'DESIGNADO' OR (j->>'quantidade_designada')::numeric IS DISTINCT FROM 2 OR j->>'status_origem' IS DISTINCT FROM 'EM SEPARACAO' OR NOT (j->'alertas_origem' ? 'PRODUTO_CORTADO') THEN RAISE EXCEPTION 'Projeção original incorreta: %',j;END IF;
 SELECT x INTO h FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text;
 IF h->>'snapshot_versao' IS DISTINCT FROM '1' OR (h->>'itens')::int<>2 OR (h->>'pedidos_total')::int<>2 OR h->'previsoes' IS DISTINCT FROM jsonb_build_array(dia::text) THEN RAISE EXCEPTION 'Cabeçalho incorreto: %',h;END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text)<>2 OR (SELECT count(*) FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'=did::text)<>1 THEN RAISE EXCEPTION 'Duplicação ou omissão';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'designacoes') x WHERE x->>'id'='34' AND NOT (x ? 'snapshot_versao')) THEN RAISE EXCEPTION 'Cabeçalho legado omitido';END IF;
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_cancelado' IS DISTINCT FROM 'true' OR j->>'pedido_retirado' IS DISTINCT FROM 'false' OR j->>'pedido_pk' IS DISTINCT FROM '24' THEN RAISE EXCEPTION 'Cancelamento não identificado';END IF;
 PERFORM public.bigmais_exp_producao_mutacao_v2(uid,sess,'cancelar',jsonb_build_object('id',did::text,'interrupcao','retirar_pedido','pedido_pk','24','confirmacao',true,'motivo','Cancelado'));
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 SELECT x INTO j FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='131';
 IF j->>'pedido_retirado' IS DISTINCT FROM 'true' OR j->>'situacao_separacao' IS DISTINCT FROM 'CANCELADA' THEN RAISE EXCEPTION 'Retirada não aparece na gestão';END IF;
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'abrir',jsonb_build_object('designacao_id',did::text),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'baixar',jsonb_build_object('designacao_id',did::text,'item_id','130','quantidade','2','motivo','','sugestao',''),'COLETOR');
 PERFORM public.bigmais_exp_acougue_v1(uid,sess,'finalizar',jsonb_build_object('designacao_id',did::text),'COLETOR');
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x->>'designacao_id'=did::text AND x->>'item_id'='130' AND x->>'situacao_separacao'='SEPARADO' AND x->>'finalizado_em' IS NOT NULL) THEN RAISE EXCEPTION 'Histórico concluído omitido';END IF;
 IF antes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY item_id) FROM bigmais_exp.producao_designacao_snapshot_v1 s WHERE designacao_id=did) THEN RAISE EXCEPTION 'Envio alterado';END IF;
 -- Não injetar dados selados na área comercial nem nos mapas.
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'departamentos');
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(r->'itens') x WHERE x ? 'snapshot_versao') THEN RAISE EXCEPTION 'Projeção administrativa vazou na área comercial';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='8' WHERE auth_id=uid;
 r:=public.bigmais_exp_producao_consulta_v2(uid,sess,'designacoes');
 IF jsonb_array_length(r->'itens')<>0 OR jsonb_array_length(r->'designacoes')<>0 THEN RAISE EXCEPTION 'Escopo de loja não respeitado';END IF;
 UPDATE bigmais_exp.acessos_auth_exp SET loja_id='9' WHERE auth_id=uid;
 BEGIN
  PERFORM public.bigmais_exp_producao_consulta_v2(uid,'00000000-0000-4000-8000-000000000099','designacoes');
  RAISE EXCEPTION 'Sessão inválida aceita';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','bigmais_exp.producao_gestao_envios_v740(text[],jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL incorreta';END IF;
 RAISE NOTICE 'OK: consulta real, gestão, envio original, retirada, histórico, escopo, legado';
END $$;
