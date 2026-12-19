import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../supabase/producao/candidata-consulta-operacional-v3.sql', import.meta.url), 'utf8');
test('a candidata usa função v3 distinta e preserva o corpo da v2 original', () => {
  assert.match(sql,/bigmais_exp_producao_consulta_operacional_v3\(p_auth_id uuid, p_session_id uuid, p_area text, p_periodo text\)/);
  assert.match(sql,/pg_get_functiondef\(to_regprocedure\('public\.bigmais_exp_producao_consulta_v2\(uuid,uuid,text\)'\)\)/);
  assert.match(sql,/md5\(original\)<>/);
  assert.match(sql,/IF p_area IS NULL OR p_area NOT IN \('departamentos','mapas'\)/);
  assert.match(sql,/p_periodo IS NULL OR p_periodo NOT IN \('hoje','amanha'\)/);
  assert.doesNotMatch(sql.replace(/^--.*$/gm,''),/DROP FUNCTION|ALTER FUNCTION|TRUNCATE|DELETE FROM|UPDATE bigmais_exp|INSERT INTO bigmais_exp/i);
});
test('a consulta de hoje e amanhã é exata, com proteção de designações inacabadas',()=>{
  assert.match(sql,/p\.data_prevista = \(\(now\(\) AT TIME ZONE 'America\/Sao_Paulo'\)::date/);
  assert.match(sql,/CASE WHEN p_periodo='amanha' THEN 1 ELSE 0 END/);
  assert.match(sql,/JOIN bigmais_exp\.producao_designacoes antiga ON antiga\.id=dx\.designacao_id/);
  assert.match(sql,/antiga\.finalizado_em IS NULL/);
  assert.match(sql,/antiga\.situacao IS DISTINCT FROM 'CANCELADA'/);
  assert.match(sql,/dx\.ativo/);
});
test('RPC SECURITY DEFINER não é disponibilizada a leitores ou clientes diretamente',()=>{
  assert.match(sql,/REVOKE ALL ON FUNCTION public\.bigmais_exp_producao_consulta_operacional_v3\(uuid,uuid,text,text\)\s+FROM PUBLIC, anon, authenticated/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.bigmais_exp_producao_consulta_operacional_v3\(uuid,uuid,text,text\)\s+TO service_role/);
});
test('a v3 é acessada somente no endpoint de leitura restrita, sem romper o histórico',()=>{
  const edge = readFileSync(new URL('../supabase/functions/bigmais-producao/handler.mjs', import.meta.url),'utf8');
  const ui = readFileSync(new URL('../producao/departamentos-ui.mjs',import.meta.url),'utf8');
  const portal = readFileSync(new URL('../global/js/portal-supabase.js',import.meta.url),'utf8');
  assert.match(edge,/consulta_operacional_v3/);
  assert.match(edge,/bigmais_exp_producao_consulta_operacional_v3/);
  assert.match(edge,/Object\.keys\(d\)\.some\(k=>!\['op','area','periodo'\]\.includes\(k\)\)/);
  assert.match(edge,/!\['departamentos','mapas'\]\.includes\(d\.area\)/);
  assert.match(edge,/!\['hoje','amanha'\]\.includes\(d\.periodo\)/);
  assert.match(portal,/consultaV3Delegada = delegado && \['departamentos','mapas'\]\.includes\(modo\)/);
  assert.match(portal,/op: 'consulta_area_v2', area: modo/);
  assert.match(ui,/consultaOperacionalV3 = false/);
  assert.match(ui,/if \(consultaOperacionalV3 && mudou\) return false/);
});
