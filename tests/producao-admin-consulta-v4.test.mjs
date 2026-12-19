import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const candidato = ler('supabase/producao/candidata-consulta-admin-operacional-v4.sql');

test('v4 administrativa preserva a v1: candidata com hash protegido e nova assinatura',()=>{
  assert.match(candidato,/md5\(original\)<>'3af3fed9510eee0bbbe51445e852d862'/);
  assert.match(candidato,/pg_get_functiondef\(to_regprocedure\('public\.bigmais_exp_producao_departamentos_v1\(uuid,uuid,text,jsonb\)'\)\)/);
  assert.match(candidato,/CREATE OR REPLACE FUNCTION public\.bigmais_exp_producao_admin_operacional_v4/);
  assert.match(candidato,/IF p_periodo IS NULL OR p_periodo NOT IN \('hoje','amanha'\)/);
  assert.ok(candidato.includes('IF NOT EXISTS('));
  assert.ok(candidato.includes("a.perfil='admin'"));
  assert.match(candidato,/gerenciar_usuarios/);
  assert.match(candidato,/pg_advisory_xact_lock\(6192026,2\)/);
  assert.match(candidato,/bloco := substring\(original/);
});

test('filtro v4 exige dia especifico, mas conserva designacoes nao finalizadas',()=>{
  assert.match(candidato,/p\.data_prevista = \(\(now\(\) AT TIME ZONE 'America\/Sao_Paulo'\)::date/);
  assert.match(candidato,/p_periodo='amanha'/);
  assert.match(candidato,/hist\.finalizado_em IS NULL/);
  assert.match(candidato,/hist\.situacao IS DISTINCT FROM 'CANCELADA'/);
  assert.match(candidato,/d\.finalizado_em IS NULL AND d\.situacao IS DISTINCT FROM 'CANCELADA'/);
  assert.match(candidato,/\b'diagnostico'|diagnostico/);
});

test('v4 nao inclui rotas de mutacao, preserva seguranca do RPC e a UI atual',()=>{
  assert.match(candidato,/bloco ~\* '\\m\(INSERT\|UPDATE\|DELETE\|TRUNCATE\|DROP\|CREATE\)\\M'/);
  assert.match(candidato,/REVOKE ALL ON FUNCTION public\.bigmais_exp_producao_admin_operacional_v4\(uuid,uuid,text\) FROM PUBLIC, anon, authenticated/);
  assert.match(candidato,/GRANT EXECUTE ON FUNCTION public\.bigmais_exp_producao_admin_operacional_v4\(uuid,uuid,text\) TO service_role/);
  assert.doesNotMatch(ler('supabase/functions/bigmais-producao/handler.mjs'),/bigmais_exp_producao_admin_operacional_v4/);
  assert.doesNotMatch(ler('global/js/portal-supabase.js'),/bigmais_exp_producao_admin_operacional_v4/);
  const rollback=ler('supabase/producao/reverter-consulta-admin-operacional-v4.sql').replace(/^--.*$/gm,'');
  assert.match(rollback,/DROP FUNCTION IF EXISTS public\.bigmais_exp_producao_admin_operacional_v4/);
  assert.doesNotMatch(rollback,/producao_departamentos_v1|producao_consulta_v2/);
});

test('homologacao v4 valida metadados, sessao Admin e bloqueio de perfil delegado',()=>{
  const sql=ler('supabase/producao/testar-consulta-admin-operacional-v4.sql');
  for(const campo of ['designacoes','habilitacoes','colaboradores','status_elegiveis','diagnostico','revisao'])
    assert.ok(sql.includes(campo),campo);
  assert.match(sql,/Perfil operacional recebeu acesso administrativo/);
  assert.match(sql,/Aceitou sessao invalida/);
  assert.match(sql,/has_function_privilege\('anon'/);
  assert.match(sql,/has_function_privilege\('authenticated'/);
  assert.match(sql,/jsonb_array_elements\(novo->'itens'\)/);
});
