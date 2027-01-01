import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarResumoHistoricoAcougue, intervaloConsultaAcougue, consultaAutomaticaAcougue } from '../producao/acougue-ui.mjs';

const ler = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');
function fixture() {
  let agora = Date.parse('2026-12-29T12:00:00Z'), ativo = true, falhar = false;
  const chamadas = [];
  const resumo = criarResumoHistoricoAcougue({
    atual: () => ativo,
    agora: () => agora,
    request: async (op, dados) => {
      chamadas.push([op, dados.data]);
      if (falhar) throw Error('Sem conexão');
      return { modo: 'HISTORICO_ACOUGUE', data: dados.data,
        eventos: [{ situacao: 'PREPARADO' }, { situacao: 'PARCIAL' }] };
    },
  });
  return { resumo, chamadas, avancar: ms => { agora += ms; },
    data: d => { agora = Date.parse(d); }, falhar: v => { falhar = v; },
    encerrar: () => { ativo = false; } };
}

test('fila a cada 20s consulta histórico informativo a cada três minutos', async () => {
  const f = fixture();
  for (let i = 0; i < 180; i++) {
    const r = await f.resumo.atualizar();
    assert.deepEqual(r.totais, { preparados: 1, faltas: 1, recusas: 0 });
    f.avancar(20000);
  }
  assert.equal(f.chamadas.length, 20);
});
test('atualização manual e mutação confirmada forçam histórico', async () => {
  const f = fixture();
  await f.resumo.atualizar();
  await f.resumo.atualizar(true);
  await f.resumo.atualizar(true);
  assert.equal(f.chamadas.length, 3);
});
test('falha não exibe totais como zero nem mantém totais desconfirmados', async () => {
  const f = fixture();
  await f.resumo.atualizar();
  f.falhar(true);
  assert.equal(await f.resumo.atualizar(true), null);
  assert.equal(f.resumo.obter(), null);
  await f.resumo.atualizar();
  assert.equal(f.chamadas.length, 2);
  f.falhar(false);
  f.avancar(180000);
  assert.ok(await f.resumo.atualizar());
});
test('virada de dia em Brasília invalida os números anteriores', async () => {
  const f = fixture();
  f.data('2026-12-30T02:59:50Z');
  await f.resumo.atualizar();
  f.avancar(20000);
  assert.equal(f.resumo.obter(), null);
  const r = await f.resumo.atualizar();
  assert.equal(r.dia, '2026-12-30');
  assert.deepEqual(f.chamadas.map(x => x[1]), ['2026-12-29', '2026-12-30']);
});
test('consultas simultâneas de histórico compartilham a mesma requisição', async () => {
  const f = fixture();
  const [a, b] = await Promise.all([f.resumo.atualizar(), f.resumo.atualizar(true)]);
  assert.deepEqual(a, b);
  assert.equal(f.chamadas.length, 1);
  f.encerrar();
  assert.equal(f.resumo.obter(), null);
  assert.equal(await f.resumo.atualizar(true), null);
});
test('resposta em trânsito não restaura dados após invalidação', async () => {
  let resolver;
  const c = criarResumoHistoricoAcougue({
    atual: () => true, request: () => new Promise(r => { resolver = r; })
  });
  const consulta = c.atualizar();
  await Promise.resolve();
  c.invalidar();
  resolver({ modo: 'HISTORICO_ACOUGUE', eventos: [] });
  assert.equal(await consulta, null);
  assert.equal(c.obter(), null);
});
test('tablet preserva consulta da fila e revalidação, separa o histórico e não altera o coletor comum', () => {
  const ui = ler('producao/acougue-ui.mjs'), app = ler('coletor/app.mjs');
  const offline = ler('coletor/offline.mjs');
  assert.match(ui, /setInterval\(consultarPeriodicamente,30000\)/);
  const lerFila = ui.slice(ui.indexOf('async function ler(){'), ui.indexOf('async function carregar('));
  assert.match(lerFila, /request\('coletor_listar'/);
  assert.match(lerFila, /request\('acougue_avulsas'/);
  assert.doesNotMatch(lerFila, /acougue_historico/);
  assert.match(ui, /String\(x.revisao_execucao\)!==String\(i.revisao_execucao\)/);
  assert.match(ui, /String\(x.revisao_conferencia\)!==String\(i.revisao_conferencia\)/);
  assert.match(ui, /await resumoDia.atualizar\(true\)/);
  assert.match(app, /somentePendencias: modoAcougue/);
  assert.match(offline, /somentePendencias = false/);
  assert.match(offline, /return vivo\(\) && \(!somentePendencias \|\| s.fila.length > 0\)/);
  assert.match(offline, /while \(deveSincronizar\(\)\)/);
  assert.match(offline, /if \(deveSincronizar\(\)\) agendar\(espera\)/);
  assert.match(offline, /reconciliar\(depois, e\) !== 'aplicado'/);
  assert.match(offline, /fila: s.fila.slice\(1\)/);
});

// Testa o ciclo real de criação e sincronização com adaptadores simulados.
// Não substitui a validação de IndexedDB e da reconciliação física em aparelho.
async function offlineSimulado({ somentePendencias, pendente = false, falhar = false, rede = true, jaAplicado = false }) {
  const timers = new Map(), listeners = new Map(), chamadas = [], gravacoes = [];
  let timerId = 0, aplicado = jaAplicado, liberado = false;
  const navegador = { locks: {}, onLine: rede };
  const entrada = { id: 'e1', op: 'coletor_baixar',
    dados: { designacao_id: 'd1', item_id: 'i1', quantidade: '1' } };
  const estado = { base: [], fila: pendente ? [entrada] : [], catalogo: {}, carregado: false };
  const fonte = ler('coletor/offline.mjs');
  const codigo = fonte.slice(fonte.indexOf('export async function criarOffline'))
    .replace('export async function', 'async function');
  const dependencias = {
    navigator: navegador, globalThis: { indexedDB: {} },
    AbortSignal: { timeout: () => ({}) },
    window: {
      addEventListener: (nome, fn) => listeners.set(nome, fn),
      removeEventListener: nome => listeners.delete(nome),
    },
    setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id; },
    clearTimeout: id => timers.delete(id),
    adquirirBloqueioColetor: async () => () => { liberado = true; },
    abrirDB: async () => ({ close() {} }), lerDB: async () => estado,
    salvarDB: async (_, __, n) => gravacoes.push(n),
    projetarFila: s => ({ itens: s.base, conflito: null }), projetar: s => s.base,
    reconciliar: rs => rs[0]?.confirmado ? 'aplicado' : 'enviar',
    falhaComunicacaoRetomavel: () => true,
    navegadorListaInicialValida: () => false,
  };
  const criar = new Function(...Object.keys(dependencias), codigo + '\nreturn criarOffline;')
    (...Object.values(dependencias));
  const offline = await criar({
    uid: 'u1', atual: () => true, notificar() {}, somentePendencias,
    remoto: async op => {
      chamadas.push(op);
      if (op === 'coletor_listar') return { modo: 'DEPARTAMENTOS', itens: [{ confirmado: aplicado }] };
      if (falhar) throw Error('Não confirmado');
      aplicado = true;
      return { modo: 'EXECUCAO', designacao_id: 'd1', item_id: 'i1' };
    },
  });
  return { offline, chamadas, timers, gravacoes, listeners, navegador,
    async rodar() { const job = timers.values().next().value; if (job) { timers.delete(timers.keys().next().value); await job.fn(); } },
    async fechar() { offline.fechar(); await Promise.resolve(); assert.equal(liberado, true); }
  };
}
test('tablet sem pendências não consulta fila convencional nem agenda polling após reconectar', async () => {
  const f = await offlineSimulado({ somentePendencias: true });
  assert.deepEqual(f.chamadas, []);
  assert.equal(f.timers.size, 0);
  f.listeners.get('online')();
  assert.equal(f.timers.size, 0);
  assert.equal(f.offline.pendentes(), 0);
  await f.fechar();
});
test('coletor comum mantém consulta inicial e ciclo de atualização', async () => {
  const f = await offlineSimulado({ somentePendencias: false });
  assert.deepEqual(f.chamadas, ['coletor_listar']);
  assert.equal(f.timers.values().next().value.ms, 60000);
  await f.rodar();
  assert.equal(f.chamadas.length, 2);
  assert.equal(f.timers.values().next().value.ms, 60000);
  await f.fechar();
});
test('tablet com pendência concilia, confirma, persiste e interrompe polling vazio', async () => {
  const f = await offlineSimulado({ somentePendencias: true, pendente: true });
  assert.equal(f.timers.values().next().value.ms, 0);
  await f.rodar();
  assert.deepEqual(f.chamadas, ['coletor_listar', 'coletor_baixar', 'coletor_listar']);
  assert.equal(f.offline.pendentes(), 0);
  assert.equal(f.gravacoes.at(-1).fila.length, 0);
  assert.equal(f.timers.size, 0);
  await f.fechar();
});
test('falha na conciliação preserva a pendência e a nova tentativa', async () => {
  const f = await offlineSimulado({ somentePendencias: true, pendente: true, falhar: true });
  await f.rodar();
  assert.equal(f.offline.pendentes(), 1);
  assert.equal(f.gravacoes.length, 0);
  assert.equal(f.timers.values().next().value.ms, 10000);
  await f.fechar();
});
test('sem internet mantém pendência sem consultar servidor e tenta novamente ao reconectar', async () => {
  const f = await offlineSimulado({ somentePendencias: true, pendente: true, rede: false });
  await f.rodar();
  assert.deepEqual(f.chamadas, []);
  assert.equal(f.offline.pendentes(), 1);
  assert.equal(f.timers.values().next().value.ms, 10000);
  f.navegador.onLine = true;
  f.listeners.get('online')();
  await f.rodar();
  assert.equal(f.offline.pendentes(), 0);
  assert.equal(f.timers.size, 0);
  await f.fechar();
});

test('coletor comum reutiliza confirmação final sem nova consulta da fila vazia', async () => {
  const f = await offlineSimulado({ somentePendencias: false, pendente: true });
  await f.rodar();
  assert.deepEqual(f.chamadas, ['coletor_listar', 'coletor_baixar', 'coletor_listar']);
  assert.equal(f.offline.pendentes(), 0);
  assert.equal(f.timers.values().next().value.ms, 60000);
  await f.fechar();
});
test('registro já aplicado é conciliado com uma leitura e sem nova mutação', async () => {
  const f = await offlineSimulado({ somentePendencias: true, pendente: true, jaAplicado: true });
  await f.rodar();
  assert.deepEqual(f.chamadas, ['coletor_listar']);
  assert.equal(f.offline.pendentes(), 0);
  await f.fechar();
});
test('falhas consecutivas preservam fila e limitam espera a um minuto; reconexão é imediata', async () => {
  const f = await offlineSimulado({ somentePendencias: true, pendente: true, falhar: true });
  for (const ms of [10000, 20000, 40000, 60000, 60000]) {
    await f.rodar();
    assert.equal(f.offline.pendentes(), 1);
    assert.equal(f.timers.values().next().value.ms, ms);
  }
  f.listeners.get('online')();
  assert.equal(f.timers.values().next().value.ms, 0);
  await f.rodar();
  assert.equal(f.timers.values().next().value.ms, 10000);
  await f.fechar();
});

test('fila vazia confirmada usa 60s e fila ativa, falhas ou bloqueios usam 30s', () => {
  const vazio = { valido: true, rows: [], avulsas: [], bloqueadas: [] };
  assert.equal(intervaloConsultaAcougue(vazio), 60000);
  assert.equal(intervaloConsultaAcougue({...vazio, rows: [{finalizado_em: '2027-01-01'}]}), 60000);
  for (const dados of [
    {...vazio, valido: false},
    {...vazio, rows: [{finalizado_em: null}]},
    {...vazio, avulsas: [{situacao: 'PENDENTE'}]},
    {...vazio, bloqueadas: ['1']},
  ]) assert.equal(intervaloConsultaAcougue(dados), 30000);
});
test('consulta periódica não duplica leitura recente nem consulta em segundo plano', () => {
  const estado = { agora: 60000, ultimaTentativa: 0, intervalo: 60000, visivel: true, online: true, ocupado: false };
  assert.equal(consultaAutomaticaAcougue(estado), true);
  assert.equal(consultaAutomaticaAcougue({...estado, ultimaTentativa: 1}), false);
  assert.equal(consultaAutomaticaAcougue({...estado, intervalo: 30000, ultimaTentativa: 30000}), true);
  for (const op of [{visivel:false}, {online:false}, {ocupado:true}])
    assert.equal(consultaAutomaticaAcougue({...estado,...op}), false);
});
