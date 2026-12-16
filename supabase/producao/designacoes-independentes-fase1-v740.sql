-- 7.4.0 / fase 1: captura da origem na criação da linha da designação.
-- CANDIDATA: não aplicar na produção antes da homologação e autorização de publicação.
-- Sem backfill automático: o pedido atual não prova o conteúdo histórico do envio.
-- Não altera os contratos existentes, nem muda a execução do coletor nesta fase.
BEGIN;
SET LOCAL lock_timeout = '3s';
CREATE TABLE bigmais_exp.producao_designacao_snapshot_v1 (
  designacao_id bigint NOT NULL,
  item_id bigint NOT NULL,
  capturado_em timestamptz NOT NULL DEFAULT clock_timestamp(),
  transacao_envio bigint NOT NULL DEFAULT txid_current(),
  versao smallint NOT NULL DEFAULT 1 CHECK (versao=1),
  procedencia text NOT NULL DEFAULT 'ENVIO' CHECK (procedencia='ENVIO'),
  pedido_pk bigint NOT NULL,
  pedido_id text NOT NULL,
  loja_id text NOT NULL,
  quantidade numeric NOT NULL CHECK (quantidade>0),
  unidade text NOT NULL CHECK (unidade IN ('KG','UN')),
  origem jsonb NOT NULL CHECK (jsonb_typeof(origem)='object'),
  PRIMARY KEY (designacao_id,item_id),
  FOREIGN KEY (designacao_id,item_id)
    REFERENCES bigmais_exp.producao_designacao_itens(designacao_id,item_id) ON DELETE RESTRICT
);
ALTER TABLE bigmais_exp.producao_designacao_snapshot_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bigmais_exp.producao_designacao_snapshot_v1 FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX producao_designacao_snapshot_pedido_v1 ON bigmais_exp.producao_designacao_snapshot_v1(pedido_pk,loja_id);

CREATE FUNCTION bigmais_exp.producao_capturar_snapshot_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE n int;
BEGIN
  INSERT INTO bigmais_exp.producao_designacao_snapshot_v1
    (designacao_id,item_id,pedido_pk,pedido_id,loja_id,quantidade,unidade,origem)
  SELECT NEW.designacao_id,NEW.item_id,p.id,p.pedido_id,d.loja_id,NEW.quantidade,NEW.unidade,
    jsonb_build_object(
      'loja',l.numero||' - '||l.nome,'pedido_id',p.pedido_id,
      'pedido_pk',p.id,'data_prevista',p.data_prevista,'modalidade',p.modalidade,
      'rota',CASE WHEN p.modalidade='RETIRADA' THEN 'RETIRADA' ELSE p.rota END,
      'turno',p.turno,'hora_prevista_inicio',p.hora_prevista_inicio,
      'hora_prevista_fim',p.hora_prevista_fim,'status_origem_no_envio',p.status_origem,
      'sku',i.sku,'ean',i.ean,'descricao',i.descricao,'departamento',i.departamento,
      'observacao',i.observacao,'qtd_origem_no_envio',i.qtd_origem,
      'preco_venda_no_envio',i.preco_venda,'opcao_troca',p.opcao_troca,
      'qtd_original_no_envio',to_jsonb(i)->'qtd_original','valor_origem_no_envio',to_jsonb(i)->'valor_origem',
      'item_ajustado_no_envio',to_jsonb(i)->'item_ajustado',
      'grupo_origem',CASE WHEN d.modo_separacao='PEDIDO' THEN NEW.grupo_origem ELSE g.grupo END,
      'separador_auth_id',d.separador_auth_id,
      'separador',u.nome,'modo_separacao',d.modo_separacao,'enviado_em',d.criado_em,
      'revisao_origem',NEW.revisao_origem,'complemento_de',NEW.complemento_de,
      'saldo_anterior',NEW.saldo_anterior,'alvo_origem',NEW.alvo_origem)
  FROM bigmais_exp.producao_designacoes d
  JOIN bigmais_exp.pedidos_itens i ON i.id=NEW.item_id
  JOIN bigmais_exp.pedidos p ON p.id=i.pedido_pk AND p.loja_id=d.loja_id
  JOIN bigmais_exp.lojas l ON l.id=d.loja_id
  LEFT JOIN bigmais_exp.producao_identidades_separacao_v1 u ON u.auth_id=d.separador_auth_id
  LEFT JOIN bigmais_exp.producao_designacoes_grupos_v1 g ON g.designacao_id=d.id
  WHERE d.id=NEW.designacao_id AND NEW.unidade=i.unidade
    AND jsonb_typeof(CASE WHEN d.modo_separacao='PEDIDO' THEN NEW.grupo_origem ELSE g.grupo END)='object';
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>1 THEN RAISE EXCEPTION 'Não foi possível capturar a origem da designação'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_capturar_snapshot_v1() FROM PUBLIC,anon,authenticated,service_role;
-- AFTER INSERT: lê o grupo e os atributos fixados pelos triggers anteriores.
CREATE TRIGGER producao_capturar_snapshot_v1 AFTER INSERT ON bigmais_exp.producao_designacao_itens
  FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_capturar_snapshot_v1();

CREATE FUNCTION bigmais_exp.producao_proteger_snapshot_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
  RAISE EXCEPTION 'Snapshot de envio imutável; alterações devem ter registro operacional separado';
END $$;
REVOKE ALL ON FUNCTION bigmais_exp.producao_proteger_snapshot_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER producao_proteger_snapshot_v1 BEFORE UPDATE OR DELETE ON bigmais_exp.producao_designacao_snapshot_v1
  FOR EACH ROW EXECUTE FUNCTION bigmais_exp.producao_proteger_snapshot_v1();
COMMIT;
