-- Fase 4A: projeção privada para o coletor convencional.
-- Não altera RPCs existentes; gravações independentes serão integradas na fase 4B.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE FUNCTION bigmais_exp.producao_coletor_envios_v740(p_ator uuid,p_sessao uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO '' AS $$
DECLARE linhas jsonb;
BEGIN
 IF NOT bigmais_exp.producao_piloto_real_ativo() OR NOT EXISTS(
  SELECT 1 FROM bigmais_exp.producao_identidades_separacao_v1 a JOIN auth.sessions se ON se.user_id=a.auth_id
  WHERE a.auth_id=p_ator AND a.ativo AND se.id=p_sessao AND (se.not_after IS NULL OR se.not_after>clock_timestamp())
 ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Acesso não autorizado';END IF;
 SELECT coalesce(jsonb_agg(
  (j.estado-ARRAY['sugestoes','aguardando_cliente','bloqueio_origem']) ||
  jsonb_build_object(
   'loja','Loja '||(s.origem->>'loja'),
   'modo_separacao',s.origem->>'modo_separacao',
   'separador_id',d.separador_auth_id::text,'separador',s.origem->>'separador',
   'status_origem',s.origem->>'status_origem_no_envio',
   'opcao_troca',s.origem->>'opcao_troca',
   'hora_prevista_inicio',s.origem->>'hora_prevista_inicio','hora_prevista_fim',s.origem->>'hora_prevista_fim',
   'unidade',s.unidade,'qtd_original',(s.origem->>'qtd_original_no_envio')::numeric,
   'valor_origem',(s.origem->>'valor_origem_no_envio')::numeric,
   'item_cortado',false,'item_incluido',false,'item_ajustado',coalesce((s.origem->>'item_ajustado_no_envio')::boolean,false),
   'origem_superada',di.origem_superada,'complemento_de',di.complemento_de::text,
   'saldo_anterior',di.saldo_anterior,'alvo_origem',di.alvo_origem,
   'saldo_separado_acumulado',coalesce(di.saldo_anterior,0)+coalesce(di.quantidade_separada,0)-coalesce(di.retirado_acumulado,0),
   'retirado_acumulado',di.retirado_acumulado,
   'sugestao_sku',di.sugestao_sku,'sugestao_ean',di.sugestao_ean,'sugestao_descricao',di.sugestao_descricao,
   'concluido_pelo_separador',di.concluido_por=d.separador_auth_id,
   'piloto_real',true,'painel_preparo',bigmais_exp.producao_acougue_tipo_envio_v740(d.id),
   'registro_encerramento',di.registro_encerramento)
  ORDER BY s.loja_id,s.origem->>'departamento',s.origem->>'rota',s.pedido_id,s.origem->>'sku',s.item_id),'[]'::jsonb) INTO linhas
 FROM bigmais_exp.producao_designacao_snapshot_v1 s
 JOIN bigmais_exp.producao_designacoes d ON d.id=s.designacao_id
 JOIN bigmais_exp.producao_designacao_itens di ON di.designacao_id=s.designacao_id AND di.item_id=s.item_id
 JOIN bigmais_exp.producao_identidades_separacao_v1 a ON a.auth_id=d.separador_auth_id
 JOIN bigmais_exp.lojas l ON l.id=d.loja_id
 CROSS JOIN LATERAL (SELECT bigmais_exp.producao_acougue_estado_efetivo_v740(d.id,s.item_id) estado) j
 WHERE d.separador_auth_id=p_ator AND a.ativo AND d.situacao='RASCUNHO'
  AND d.canal_inicio IS DISTINCT FROM 'ACOUGUE'
  AND d.loja_id=ANY(a.lojas_adicionais)
  AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)
  AND NOT EXISTS(SELECT 1 FROM bigmais_exp.producao_designacao_itens z LEFT JOIN bigmais_exp.producao_designacao_snapshot_v1 ss USING(designacao_id,item_id)
   WHERE z.designacao_id=d.id AND (ss.item_id IS NULL OR ss.loja_id IS DISTINCT FROM d.loja_id));
 -- Inclui marcadores retirados para que a fila local consiga identificar conflitos.
 -- A interface só exibe os itens restantes; não omitir silenciosamente registros locais.
 RETURN jsonb_build_object('modo','DEPARTAMENTOS','homologacao',true,'itens',linhas);
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_coletor_envios_v740(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
