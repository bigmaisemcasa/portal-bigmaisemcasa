-- Fase sombra v3 (aditiva): NÃO CONECTAR À INTERFACE ANTES DE TESTES POR LOJA/DIA.
-- RPC de consulta somente leitura; a função v2 permanece idêntica e plenamente disponível.
-- Extrai a implementação atual de v2 e altera exclusivamente o pré-filtro de itens,
-- sem duplicar 31kB de regras de autorização, projeção e privacidade no repositório.
-- Fixar hash do v2 impede que um hotfix futuro seja sobrescrito silenciosamente.
-- Base: 19/12/2026, md5 do pg_get_functiondef = ddab21e7951c278d10c62cdb2a15c736.
-- Instalar somente pelo fluxo de migrations após homologação transacional.
DO $criar_candidata$
DECLARE
  original text;
  compilado text;
  cabecalho_antigo constant text := $oldhead$CREATE OR REPLACE FUNCTION public.bigmais_exp_producao_consulta_v2(p_auth_id uuid, p_session_id uuid, p_area text)$oldhead$;
  cabecalho_novo constant text := $newhead$CREATE OR REPLACE FUNCTION public.bigmais_exp_producao_consulta_operacional_v3(p_auth_id uuid, p_session_id uuid, p_area text, p_periodo text)$newhead$;
  inicio_antigo constant text := $authold$BEGIN
 v_acao:=$authold$;
  inicio_novo constant text := $authnew$BEGIN
 IF p_area IS NULL OR p_area NOT IN ('departamentos','mapas')
    OR p_periodo IS NULL OR p_periodo NOT IN ('hoje','amanha') THEN
   RAISE EXCEPTION USING ERRCODE='22023', MESSAGE='Período ou área operacional inválida';
 END IF;
 v_acao:=$authnew$;
  filtro_antigo constant text := $oldfilter$     p.data_prevista BETWEEN (now() AT TIME ZONE 'America/Sao_Paulo')::date
                          AND (now() AT TIME ZONE 'America/Sao_Paulo')::date+1
     OR EXISTS(
       SELECT 1 FROM bigmais_exp.producao_designacao_itens dx
       WHERE dx.item_id=i.id AND dx.ativo
     )$oldfilter$;
  filtro_novo constant text := $newfilter$     p.data_prevista = ((now() AT TIME ZONE 'America/Sao_Paulo')::date
                          + CASE WHEN p_periodo='amanha' THEN 1 ELSE 0 END)
     OR EXISTS(
       SELECT 1 FROM bigmais_exp.producao_designacao_itens dx
       JOIN bigmais_exp.producao_designacoes antiga ON antiga.id=dx.designacao_id
       WHERE dx.item_id=i.id AND dx.ativo
         AND antiga.finalizado_em IS NULL
         AND antiga.situacao IS DISTINCT FROM 'CANCELADA'
     )$newfilter$;
BEGIN
  SELECT pg_get_functiondef(to_regprocedure('public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)'))
  INTO original;
  IF original IS NULL OR md5(original)<>'ddab21e7951c278d10c62cdb2a15c736' THEN
    RAISE EXCEPTION 'Consulta v2 divergente; não instalar a v3 sem reavaliar a versão ativa.';
  END IF;
  IF (length(original)-length(replace(original,cabecalho_antigo,'')))<>length(cabecalho_antigo)
     OR (length(original)-length(replace(original,inicio_antigo,'')))<>length(inicio_antigo)
     OR (length(original)-length(replace(original,filtro_antigo,'')))<>length(filtro_antigo)
  THEN RAISE EXCEPTION 'Âncoras v2 inesperadas; v3 não instalada.'; END IF;
  compilado:=replace(original,cabecalho_antigo,cabecalho_novo);
  compilado:=replace(compilado,inicio_antigo,inicio_novo);
  compilado:=replace(compilado,filtro_antigo,filtro_novo);
  EXECUTE compilado;
END $criar_candidata$;

-- Nunca liberar esta função SECURITY DEFINER a usuários finais ou anon.
REVOKE ALL ON FUNCTION public.bigmais_exp_producao_consulta_operacional_v3(uuid,uuid,text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bigmais_exp_producao_consulta_operacional_v3(uuid,uuid,text,text)
  TO service_role;

-- A v3 não é chamada por nenhuma Edge Function nesta etapa. Os endpoints atuais
-- e a RPC histórica continuam inalterados. Reversão: deixar de chamar v3; caso
-- necessário, DROP FUNCTION ...v3 somente após confirmar ausência de consumidores.
