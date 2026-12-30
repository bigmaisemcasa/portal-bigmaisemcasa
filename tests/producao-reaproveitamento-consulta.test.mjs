import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { podeReaproveitarConsultaProducao } from '../producao/departamentos-ui.mjs';
const ler = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');
const base = { confirmada: true, atual: true, ocupado: false, encerrado: false,
  aba: 'departamentos', abaSolicitada: 'departamentos', diaConsulta: '2026-12-30', hoje: '2026-12-30' };

test('mesma aba operacional e mesmo dia reaproveitam resposta confirmada', () => {
  assert.equal(podeReaproveitarConsultaProducao(base), true);
  assert.equal(podeReaproveitarConsultaProducao({ ...base, aba: 'mapas', abaSolicitada: 'mapas' }), true);
});
test('não reaproveita resposta de outra área, de histórico ou de outro dia', () => {
  for (const campos of [
    { abaSolicitada: 'mapas' }, { abaSolicitada: 'designacoes' },
    { aba: 'relatorio', abaSolicitada: 'relatorio' },
    { hoje: '2026-12-31' }, { diaConsulta: null },
  ]) assert.equal(podeReaproveitarConsultaProducao({ ...base, ...campos }), false);
});
test('sessão expirada, consulta com erro e operação em curso não reutilizam dados', () => {
  for (const campos of [
    { atual: false }, { confirmada: false }, { ocupado: true }, { encerrado: true },
  ]) assert.equal(podeReaproveitarConsultaProducao({ ...base, ...campos }), false);
});
test('reaproveitamento está limitado ao clique na aba e atualização explícita permanece', () => {
  const portal = ler('global/js/portal-supabase.js'), ui = ler('producao/departamentos-ui.mjs');
  assert.match(portal, /producaoAbasPermitidas\(\)\.includes\(m\)\s*&&\s*previaProducaoFecharV1\?\.podeReaproveitarAba\?\.\(m\)\) return;/);
  assert.match(portal, /abrirPreviaProducaoV1\(m\);/);
  assert.match(ui, /bot\('Atualizar dados', \(\) => carregar\(\)\)/);
  assert.match(ui, /if \(chave === anterior && dados && diaConsulta === dataPrevisaoHoje\(\)\) return;/);
  assert.match(ui, /if \(consultaOperacionalV3 && diaSolicitado !== dataPrevisaoHoje\(\)\)/);
  assert.match(ui, /if \(consultaOperacionalV3 && mudou\) return false/);
  assert.match(ui, /request\('departamentos', consultaOperacionalV3 \? \{ periodo: periodoSelecionado \} : \{\}, g\)/);
});
