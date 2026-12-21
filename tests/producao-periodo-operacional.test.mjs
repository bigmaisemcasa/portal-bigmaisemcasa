import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { periodoPrevisaoProducao } from '../producao/departamentos-ui.mjs';

const ler = (caminho) => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('hoje é o período padrão, amanhã é explícito e há virada do mês', () => {
  assert.deepEqual(periodoPrevisaoProducao('2026-12-17'), {inicio:'2026-12-17',fim:'2026-12-17'});
  assert.deepEqual(periodoPrevisaoProducao('2026-12-17','amanha'), {inicio:'2026-12-18',fim:'2026-12-18'});
  assert.deepEqual(periodoPrevisaoProducao('2026-12-31','amanha'), {inicio:'2027-01-01',fim:'2027-01-01'});
  assert.deepEqual(periodoPrevisaoProducao('2026-12-17','ontem'), {inicio:'2026-12-16',fim:'2026-12-16'});
});

test('tela operacional não oferece ontem nem três dias fora do histórico', () => {
  const js = ler('producao/departamentos-ui.mjs');
  assert.match(js, /const historico = abaAtual === 'designacoes' \|\| abaAtual === 'relatorio'/);
  assert.match(js, /b\.hidden = !historico && \['ontem','todos'\]\.includes\(chave\)/);
  assert.match(js, /if \(!historico && !\['hoje','amanha'\]\.includes\(periodoSelecionado\)\) periodoSelecionado = 'hoje'/);
  assert.match(js, /periodoSelecionado = \['designacoes','relatorio'\]\.includes\(abaAtual\) \? 'todos' : 'hoje'/);
});

test('a janela no banco preserva envios anteriores e a lista integral de designações', () => {
  const sql = ler('supabase/producao/proposta-janela-hoje-amanha-v733.sql');
  assert.match(sql, /JOIN bigmais_exp\.producao_designacao_itens dx ON dx\.item_id=pi\.id/);
  assert.match(sql, /di\.item_id IS NOT NULL/);
  assert.match(sql, /WITH itens_relevantes AS MATERIALIZED/);
  assert.match(sql, /dx\.item_id=i\.id AND dx\.ativo/);
  assert.match(sql, /AND \(now\(\) AT TIME ZONE 'America\/Sao_Paulo'\)::date \+ 1/);
  assert.match(sql, /data_prevista BETWEEN \(now\(\) AT TIME ZONE 'America\/Sao_Paulo'\)::date/);
  assert.doesNotMatch(sql,/ALTER TABLE bigmais_exp\.pedidos|TRUNCATE|DELETE FROM|DROP TABLE/);
  assert.doesNotMatch(sql,/producao_coletor_v1/);
  assert.doesNotMatch(sql,/bigmais_exp_acougue_v1/);
});

test('manual atualizado está disponível pelo cabeçalho apenas com sessão ativa', () => {
  const html=ler('index.html'),portal=ler('global/js/portal-supabase.js');
  assert.match(html,/id="portalManualAjuda"/);
  assert.match(html,/docs\/MANUAL-DO-USUARIO\.pdf/);
  assert.match(html,/id="portalManualAjuda"[^>]+target="_blank"/);
  assert.equal((portal.match(/\$\('portalManualAjuda'\)\.hidden = false;/g)||[]).length,3);
  assert.equal((portal.match(/\$\('portalManualAjuda'\)\.hidden = true;/g)||[]).length,1);
  assert.match(ler('docs/MANUAL-DO-USUARIO.md'),/Ajuda \/ Manual/);
});
