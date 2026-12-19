import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizarMedicaoConsultaProducao } from '../producao/departamentos-ui.mjs';

const codigo = readFileSync(new URL('../global/js/portal-supabase.js', import.meta.url), 'utf8');
const interfaceProducao = readFileSync(new URL('../producao/departamentos-ui.mjs', import.meta.url), 'utf8');

test('medição mantém somente rota, período, itens e tempos, sem dados comerciais', () => {
  const r = normalizarMedicaoConsultaProducao({
    rota: 'admin-v4', periodo: 'hoje', itens: 17.3, redeMs: 120.7,
    totalMs: 153.8, em: 1797710000000, pedido: '123456',
    cpf: '00000000000', loja: '9', token: 'secreto'
  });
  assert.deepEqual(r, {
    rota: 'admin-v4', periodo: 'hoje', itens: 17, respostaMs: 121,
    preparacaoMs: 33, totalMs: 154, em: 1797710000000
  });
  assert.equal(JSON.stringify(r).includes('123456'), false);
  assert.equal(JSON.stringify(r).includes('secreto'), false);
});

test('medição rejeita rotas inventadas e números inválidos', () => {
  const r = normalizarMedicaoConsultaProducao({
    rota: 'loja-9-cliente-X', periodo: '2026-12-19', itens: -10,
    redeMs: 500, totalMs: 20, em: NaN
  });
  assert.equal(r.rota, 'legado');
  assert.equal(r.periodo, 'historico');
  assert.equal(r.itens, 0);
  assert.equal(r.respostaMs, 500);
  assert.equal(r.preparacaoMs, 0);
  assert.equal(r.totalMs, 500);
  assert.ok(Number.isFinite(r.em));
});

test('rotas instrumentadas diferenciam v3, v4 e fallback sem outra consulta SQL', () => {
  assert.match(codigo, /rotaUltimaConsulta = 'admin-v4'/);
  assert.match(codigo, /rotaUltimaConsulta = 'admin-v1-fallback'/);
  assert.match(codigo, /rotaUltimaConsulta = consultaV3Delegada \? 'delegado-v3' : 'delegado-v2'/);
  assert.match(codigo, /obterRotaConsulta: \(\) => rotaUltimaConsulta/);
  assert.match(codigo, /\{op:'departamentos',dados:\{\}\},signal/);
  assert.match(interfaceProducao, /normalizarMedicaoConsultaProducao\(\{/);
  assert.match(interfaceProducao, /if \(historicoDesempenho\.length > 8\) historicoDesempenho\.shift\(\)/);
  assert.match(interfaceProducao, /renderDiagnostico\(\)/);
});

test('métricas são locais, geradas somente após consulta confirmada', () => {
  assert.match(interfaceProducao, /consultaConfirmada = true;/);
  assert.match(interfaceProducao, /if \(consultaConfirmada && dados && tempoRespostaMs !== null\)/);
  assert.match(interfaceProducao, /Sem dados pessoais e sem envio de métricas\./);
  assert.doesNotMatch(interfaceProducao, /localStorage\.setItem\(['"]metricas/);
});
