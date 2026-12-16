-- Exceção restrita à confirmação de alternativa já autorizada e incorporada no pedido.
-- Preserva as autorizações de sessão, separador, canal, loja e a validação da decisão.
DO $patch$
DECLARE f text; antigo text; novo text;
BEGIN
 SELECT pg_get_functiondef('public.bigmais_exp_acougue_v1(uuid,uuid,text,jsonb,text)'::regprocedure) INTO f;
 antigo:=$a$AND i.revisao_origem=md5((to_jsonb(pi)-'atualizado_em')::text)) THEN RAISE EXCEPTION 'Origem alterada; consulte a gestão';END IF;$a$;
 novo:=$b$AND i.revisao_origem=md5((to_jsonb(pi)-'atualizado_em')::text))
 AND NOT (
   NOT gestor AND p_canal='ACOUGUE' AND p_operacao='resolver'
   AND i.concluido_em IS NOT NULL AND i.quantidade_separada=0 AND i.complemento_de IS NULL
   AND coalesce(i.saldo_anterior,0)=0 AND coalesce(i.retirado_acumulado,0)=0
   AND EXISTS (
    SELECT 1
    FROM bigmais_exp.pedidos_itens pi
    JOIN bigmais_exp.pedidos p ON p.id=pi.pedido_pk
    JOIN bigmais_exp.producao_acougue_sugestoes s ON s.designacao_id=did AND s.item_id=iid
    WHERE pi.id=iid AND p.loja_id=d.loja_id AND p.arquivo_id IS NULL AND p.arquivado_em IS NULL
     AND p.status_origem=ANY(bigmais_exp.producao_status_elegiveis_v1())
     AND p.data_prevista=(now() AT TIME ZONE 'America/Sao_Paulo')::date
     AND pi.departamento=CASE WHEN d.modo_separacao='PEDIDO' THEN i.departamento_origem ELSE d.departamento END
     AND pi.unidade=i.unidade
     AND (CASE WHEN d.modo_separacao='PEDIDO' THEN i.rota_origem ELSE d.rota_retirada END) IS NOT DISTINCT FROM CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END
     AND bigmais_exp.producao_painel_preparo_v1(d.id)
     AND pi.item_cortado IS TRUE AND pi.qtd_origem=0
     AND s.id::text=p_dados->>'sugestao_id' AND s.situacao='PENDENTE' AND s.decisao_cliente='APROVADA'
     AND s.quantidade_autorizada>0 AND s.sku<>pi.sku
     AND (SELECT count(*) FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=p.id AND sub.sku=s.sku AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND sub.qtd_origem>0)=1
     AND EXISTS(SELECT 1 FROM bigmais_exp.pedidos_itens sub WHERE sub.pedido_pk=p.id AND sub.sku=s.sku AND sub.ean=s.ean AND sub.departamento=pi.departamento AND sub.unidade=s.unidade AND sub.qtd_origem=s.quantidade_autorizada AND sub.item_incluido IS TRUE AND sub.item_cortado IS NOT TRUE AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z WHERE z.item_id=sub.id AND z.ativo))
     AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_acougue_sugestoes outra JOIN bigmais_exp.pedidos_itens ori ON ori.id=outra.item_id JOIN bigmais_exp.producao_designacoes od ON od.id=outra.designacao_id WHERE outra.id<>s.id AND ori.pedido_pk=p.id AND outra.sku=s.sku AND outra.decisao_cliente='APROVADA' AND outra.situacao IN ('PENDENTE','PREPARADO') AND od.situacao<>'CANCELADA')
   )
 ) THEN RAISE EXCEPTION 'Origem alterada; consulte a gestão';END IF;$b$;
 IF (length(f)-length(replace(f,antigo,'')))/length(antigo)<>1 THEN RAISE EXCEPTION 'Validação original divergente; migração interrompida';END IF;
 EXECUTE replace(f,antigo,novo);
END $patch$;
