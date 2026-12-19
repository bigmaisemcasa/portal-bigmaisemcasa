-- Consulta Admin operacional v4 em modo SOMBRA. Nao conectar frontend nem Edge antes da homologacao.
-- Gera nova funcao lendo apenas a secao de listagem da v1 com hash exato,
-- preservando integralmente diagnostico, colaboradores, habilitacoes e designacoes.
-- Nunca altera a funcao antiga nem os registros existentes.
DO $criar_v4$
DECLARE
  original text;
  bloco text;
  comando text;
  inicio integer;
  fim integer;
  primeiro_antigo text := $predicado_pre$p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date
                          AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1
     OR EXISTS(
       SELECT 1 FROM bigmais_exp.producao_designacao_itens dx
       WHERE dx.item_id=i.id AND dx.ativo
     )$predicado_pre$;
  primeiro_novo text := $predicado_pos$p.data_prevista = ((now() AT TIME ZONE 'America/Sao_Paulo')::date
                          + CASE WHEN p_periodo='amanha' THEN 1 ELSE 0 END)
     OR EXISTS(
       SELECT 1 FROM bigmais_exp.producao_designacao_itens dx
       JOIN bigmais_exp.producao_designacoes hist ON hist.id=dx.designacao_id
       WHERE dx.item_id=i.id AND dx.ativo
         AND hist.finalizado_em IS NULL
         AND hist.situacao IS DISTINCT FROM 'CANCELADA'
     )$predicado_pos$;
  segundo_antigo text := $outer_pre$p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date AND (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1 OR di.item_id IS NOT NULL$outer_pre$;
  segundo_novo text := $outer_pos$p.data_prevista = ((now() AT TIME ZONE 'America/Sao_Paulo')::date + CASE WHEN p_periodo='amanha' THEN 1 ELSE 0 END) OR (di.item_id IS NOT NULL AND d.finalizado_em IS NULL AND d.situacao IS DISTINCT FROM 'CANCELADA')$outer_pos$;
BEGIN
  SELECT pg_get_functiondef(to_regprocedure('public.bigmais_exp_producao_departamentos_v1(uuid,uuid,text,jsonb)')) INTO original;
  IF original IS NULL OR md5(original)<>'3af3fed9510eee0bbbe51445e852d862' THEN
    RAISE EXCEPTION 'A consulta administrativa v1 mudou; revisar a candidata antes de executar.';
  END IF;
  inicio := strpos(original, '  WITH itens_relevantes AS MATERIALIZED (');
  fim := strpos(original, '  RETURN v_result;');
  IF inicio=0 OR fim<=inicio OR length(original)<40000 THEN
    RAISE EXCEPTION 'Bloco de listagem administrativa nao localizado.';
  END IF;
  bloco := substring(original FROM inicio FOR fim-inicio+length('  RETURN v_result;'));
  IF length(bloco)<30000 OR strpos(bloco,'p_operacao')>0 OR strpos(bloco,'p_dados')>0
    OR bloco ~* '\m(INSERT|UPDATE|DELETE|TRUNCATE|DROP|CREATE)\M'
    OR length(bloco)-length(replace(bloco,primeiro_antigo,''))<>length(primeiro_antigo)
    OR length(bloco)-length(replace(bloco,segundo_antigo,''))<>length(segundo_antigo)
  THEN RAISE EXCEPTION 'Predicados ou conteudo inesperados no bloco somente leitura.'; END IF;
  bloco := replace(replace(bloco,primeiro_antigo,primeiro_novo),segundo_antigo,segundo_novo);
  comando := $cabecalho$
CREATE OR REPLACE FUNCTION public.bigmais_exp_producao_admin_operacional_v4(
  p_auth_id uuid, p_session_id uuid, p_periodo text
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
SET statement_timeout TO '55s'
AS $administrativa_v4$
DECLARE v_rev bigint; v_result jsonb;
BEGIN
 IF NOT EXISTS(
   SELECT 1 FROM bigmais_exp.acessos_auth_exp a JOIN auth.sessions s ON s.user_id=a.auth_id
   WHERE a.auth_id=p_auth_id AND s.id=p_session_id
     AND (s.not_after IS NULL OR s.not_after>clock_timestamp())
     AND a.ativo AND a.perfil='admin' AND 'gerenciar_usuarios'=ANY(a.acoes)
 ) THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Acesso nao autorizado'; END IF;
 IF p_periodo IS NULL OR p_periodo NOT IN ('hoje','amanha')
 THEN RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Periodo operacional invalido'; END IF;
 IF NOT bigmais_exp.producao_piloto_real_ativo()
 THEN RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='Operacao oficial nao habilitada'; END IF;
 -- Conserva o bloqueio de transacao e a revisao de importacao da v1.
 PERFORM pg_advisory_xact_lock(6192026,2);
 SELECT coalesce(max(id),0) INTO v_rev FROM bigmais_exp.importacoes_pedidos WHERE status='CONCLUIDA';
$cabecalho$ || E'\n' || bloco || E'\n' || $rodape$
END
$administrativa_v4$;
$rodape$;
  EXECUTE comando;
END $criar_v4$;

-- A funcao SECURITY DEFINER so deve ser executada pelo backend com contexto autenticado.
REVOKE ALL ON FUNCTION public.bigmais_exp_producao_admin_operacional_v4(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_producao_admin_operacional_v4(uuid,uuid,text) TO service_role;
