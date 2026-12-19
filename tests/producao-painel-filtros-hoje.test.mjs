import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ler = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const src = ler('producao/painel-ui.mjs');

test('Pedidos inicia com previsão de Hoje no horário de Brasília', () => {
  assert.match(src, /timeZone: 'America\/Sao_Paulo'/);
  assert.match(src, /const hoje = dataPrevisaoHoje\(\);\s*fs\.inicio\.value = hoje;\s*fs\.fim\.value = hoje;/);
  assert.match(src, /campo\('inicio', 'Previsão inicial \(opcional\)', 'date'\)/);
  assert.match(src, /campo\('fim', 'Previsão final \(opcional\)', 'date'\)/);
});

test('Limpar filtros volta a Hoje em vez de fazer consulta sem período', () => {
  const found = src.match(/const limpar = bot\('Limpar filtros', \(\) => \{[\s\S]*?\n  \}\);/);
  assert.ok(found, 'Controle Limpar filtros presente');
  const action = runInNewContext(
    '(bot, form, fs, dataPrevisaoHoje, carregar) => {' + found[0] + '; return limpar; }'
  );
  const fs = { inicio: { value:'2026-01-01' }, fim: { value:'2026-02-01' } };
  let limpezas=0, pagina=null, chamadas=0;
  const form={reset(){limpezas++;}};
  const bot = (label, handler) => { assert.equal(label, 'Limpar filtros'); return handler; };
  const click=action(bot,form,fs,()=>{chamadas++;return '2026-12-19';},offset=>{pagina=offset;});
  click();
  assert.equal(limpezas,1);
  assert.equal(chamadas,1);
  assert.deepEqual([fs.inicio.value,fs.fim.value],['2026-12-19','2026-12-19']);
  assert.equal(pagina,0);
});

test('Dados históricos permanecem consultáveis por escolha explícita', () => {
  assert.match(src, /const f = \{[\s\S]*?Object\.fromEntries\(Object\.entries\(fs\)/);
  assert.match(src, /if \(f\.inicio && f\.fim && f\.inicio > f\.fim\)/);
  assert.match(src, /executar\(\{ op: 'painel', filtros: f \}, g\)/);
});

test('As designações e a janela operacional principal não foram alteradas', () => {
  const d = ler('producao/departamentos-ui.mjs');
  assert.match(d, /periodoSelecionado = consultaOperacionalV3/);
  assert.match(d, /\? navegacaoInicial\.periodo : 'hoje'/);
  assert.match(d, /b\.hidden = !historico && \['ontem','todos'\]\.includes\(chave\)/);
  const script = ler('global/js/portal-supabase.js');
  const html = ler('index.html');
  assert.match(script, /painel-ui\.mjs\?v=v7\.3\.4-painel-hoje-20261219/);
  assert.match(html, /portal-supabase\.js\?v=v7\.3\.4-edicao1-status-em-analise-20261218-painel-hoje-v3-v4-admin-20261219/);
});

test('Manual de treinamento detalha todos os módulos operacionais', () => {
  const manual=ler('docs/MANUAL-DO-USUARIO.md');
  const guias=['Colaboradores','Solicitações','Estornos','Entregas','Produção','Coletor','Açougue','Consulta simplificada','Calculadora de horas','Administração','Férias','Jornada'];
  for(const guia of guias) assert.ok(manual.includes(guia), 'Manual sem '+guia);
  assert.ok(manual.length>25000, 'O manual precisa continuar completo');
  assert.match(manual,/Toda nova funcionalidade e toda alteração de comportamento visível ao usuário devem atualizar/);
});
