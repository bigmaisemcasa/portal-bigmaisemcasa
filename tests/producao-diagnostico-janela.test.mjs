import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const arquivo = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('diagnóstico de janela contém somente consultas SELECT e preserva designações', () => {
  const sql = arquivo('supabase/producao/diagnostico-janelas-dia-v1.sql')
    .replace(/^--.*$/gm, '').trim();
  const comandos = sql.split(';').map(c => c.trim()).filter(Boolean);
  assert.equal(comandos.length, 2);
  for (const comando of comandos) {
    assert.match(comando, /^(?:WITH|SELECT)\b/i);
    assert.doesNotMatch(comando, /\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|DO)\b/i);
  }
  assert.match(sql, /America\/Sao_Paulo/);
  assert.match(sql, /producao_designacao_itens di/);
  assert.match(sql, /di\.ativo/);
  assert.match(sql, /itens_projetados_hoje_mais_designados/);
  assert.match(sql, /itens_projetados_amanha_mais_designados/);
});

test('plano reconhece que dados históricos não podem ser excluídos da visão de relatório', () => {
  const plano = arquivo('docs/PRODUCAO-OTIMIZACAO-JANELA.md');
  assert.match(plano, /913/);
  assert.match(plano, /896/);
  assert.match(plano, /RPC.*somente leitura/);
  assert.match(plano, /Designações\/Relatórios/);
  assert.match(plano, /interface ainda utiliza a v2\/v1/i);
  assert.match(plano, /v3 está instalada em modo sombra/i);
});
