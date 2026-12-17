import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const { devRelatorios, devRH } = require('../global/js/entregas/relatorios.js');
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const lancamentos = [
  { id:'r-1', data:'2026-12-17', loja:'Loja 9', chapa:'101', entregadorId:'E-101',
    nome:'Pessoa A', funcao:'Motorista', quantidade:2, tarifa:3.50,
    comissao:7, lancadoPor:'Gestor', observacao:'Entregas conferidas' },
  { id:'r-2', data:'2026-12-18', loja:'Loja 9', chapa:'102', entregadorId:'E-102',
    nome:'Pessoa B', funcao:'Ajudante', quantidade:1, tarifa:2,
    comissao:2, lancadoPor:'Gestor', observacao:'' },
];

test('as rotinas de relatórios foram retiradas do orquestrador sem duplicação', () => {
  const main = ler('global/js/portal-supabase.js');
  const modulo = ler('global/js/entregas/relatorios.js');
  assert.doesNotMatch(main, /const devRelatorios = \(\(\) => \{/);
  assert.doesNotMatch(main, /const devRH = \(\(\) => \{/);
  assert.match(modulo, /const devRelatorios = \(\(\) => \{/);
  assert.match(modulo, /const devRH = \(\(\) => \{/);
  const html = ler('index.html');
  // A ordem de carga é o contrato; a versão de cache pode mudar em um hotfix.
  const posModulo = html.search(/global\/js\/entregas\/relatorios\.js\?v=[^"']+/);
  const posMain = html.search(/global\/js\/portal-supabase\.js\?v=[^"']+/);
  assert.ok(posModulo > 0 && posMain > posModulo, 'Relatórios carregam primeiro');
  assert.match(main, /portalMontarRelatorioRh\(d, f, preview, podeLoja, devRH\)/);
  assert.match(main, /portalMontarRelatorioEntregas\(d, p, podeLoja, devRelatorios\)/);
});

test('funções ficam acessíveis no navegador como scripts clássicos', () => {
  const codigo = ler('global/js/entregas/relatorios.js');
  const ctx = { TextEncoder };
  runInNewContext(codigo, ctx, { filename:'relatorios.js' });
  assert.equal(runInNewContext('typeof devRH', ctx), 'object');
  assert.equal(runInNewContext('typeof devRelatorios', ctx), 'object');
});

test('validação protege histórico, não duplica lançamento e confere centavos', () => {
  assert.equal(devRelatorios.conferirHistorico(lancamentos, true), true);
  assert.throws(() => devRelatorios.conferirHistorico([...lancamentos,lancamentos[0]],true), /repetido/);
  assert.throws(() => devRelatorios.conferirHistorico([{...lancamentos[0],comissao:7.01}],true), /inconsistente/);
  assert.throws(() => devRelatorios.conferirHistorico([{...lancamentos[0],data:'2026-02-30'}],true), /Data/);
  assert.throws(() => devRH.consolidar(lancamentos,'2026-12','',false), /histórico validado/);
});

test('filtra e pagina sem alterar os lançamentos originais', () => {
  const ref = structuredClone(lancamentos);
  const rows = devRelatorios.filtrar(lancamentos,{inicio:'2026-12-18',fim:'2026-12-18'},true);
  assert.equal(rows.length,1);
  assert.equal(rows[0].id,'r-2');
  assert.deepEqual(devRelatorios.paginar(lancamentos,1,1).itens.map(x=>x.id),['r-1']);
  assert.deepEqual(lancamentos,ref);
});

test('consolidação de RH produz os totais e Excel OOXML sem macros', () => {
  const d = devRH.consolidar(lancamentos,'2026-12','Loja 9',true);
  assert.equal(d.total,900);
  assert.equal(d.motoristas,2);
  assert.equal(d.ajudantes,1);
  assert.equal(d.registros,2);
  assert.equal(d.grupos,2);
  assert.equal(d.resumo.length,4);
  assert.equal(d.diario.length,3);
  const buf = Buffer.from(devRH.excel(d));
  assert.equal(buf.readUInt32LE(0),0x04034b50);
  const txt = buf.toString('utf8');
  for(const esperado of ['Resumo_RH','Detalhamento_Diario','Pessoa A','Pessoa B','RELATÓRIO DE CONFERÊNCIA']) {
    assert.ok(txt.includes(esperado),esperado);
  }
  for(const proibido of ['vbaProject.bin','externalLink','TargetMode="External"']) {
    assert.ok(!txt.includes(proibido),proibido);
  }
  assert.throws(()=>devRH.excel({...d,registros:0}),/Nenhum lançamento/);
});

test('documentação técnica descreve módulo e dependência sem alterar guia operacional',()=>{
  const mapa = ler('docs/ARQUITETURA-E-MAPA.md');
  assert.match(mapa, /global\/js\/entregas\/relatorios\.js/);
  assert.match(ler('docs/CHANGELOG.md'), /7\.3\.4/);
});
