import test from 'node:test';
import assert from 'node:assert/strict';
import { diaOperacionalProducao, criarMemoriaConsultasProducao, leituraCacheavelProducao, respostaCacheavelProducao } from '../producao/cache-consultas.mjs';
import { readFileSync } from 'node:fs';
const ler = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');
const s = {};
const ctx = { revisao:'1', lojas:[{id:'8'}], acoes:['ler'] };
const dados = { ok:true, homologacao:true, modo:'PAINEL', pedidos:[{id:'1'}] };
function montar(limite=8) {
  const m=criarMemoriaConsultasProducao({limite,agora:()=>123});
  m.sincronizar(s,'perfil','2026-12-31');
  m.contexto('painel',ctx);
  return m;
}
test('reentrada conserva resposta, hora real e cópia independente',()=>{
  const m=montar();m.guardar('a',dados,'painel',m.versao());
  m.sincronizar(s,'perfil','2026-12-31');m.contexto('painel',ctx);
  const r=m.obter('a');assert.equal(r.em,123);r.resposta.pedidos[0].id='alterado';
  assert.equal(m.obter('a').resposta.pedidos[0].id,'1');
});
test('troca de sessão, permissões ou dia invalida respostas',()=>{
  for(const args of [[{},'perfil','2026-12-31'],[s,'outro','2026-12-31'],[s,'perfil','2027-01-01']]){
    const m=montar();m.guardar('a',dados,'x',m.versao());m.sincronizar(...args);assert.equal(m.obter('a'),null);
  }
});
test('revisão de importação, alteração de lojas, atualização e logout descartam cache',()=>{
  for(const mudar of [m=>m.contexto('mapas',{...ctx,revisao:'2'}),m=>m.contexto('painel',{...ctx,lojas:[{id:'9'}]}),m=>m.invalidar(),m=>m.limpar()]){
    const m=montar();m.guardar('a',dados,'x',m.versao());mudar(m);assert.equal(m.obter('a'),null);
  }
});
test('resposta em trânsito não repovoa cache invalidado',()=>{
  const m=montar(),v=m.versao();m.invalidar();assert.equal(m.guardar('a',dados,'x',v),null);assert.equal(m.obter('a'),null);
});
test('memória limitada e chaves de filtro independentes',()=>{
  const m=montar(2);for(const k of ['hoje','amanha','painel'])m.guardar(k,dados,'x',m.versao());
  assert.equal(m.obter('hoje'),null);assert.ok(m.obter('amanha'));assert.equal(m.obter('outro filtro'),null);
});
test('não cacheia gravações, filas críticas ou respostas rejeitadas',()=>{
  for(const [a,op] of [['departamentos','designar'],['importacao','confirmar'],['acougue','gestao_acougue_listar'],['painel','cancelar_designacao']])
    assert.equal(leituraCacheavelProducao(a,{op}),false);
  assert.equal(leituraCacheavelProducao('painel',{op:'painel'}),true);
  assert.equal(respostaCacheavelProducao({op:'painel'},dados),true);
  assert.equal(respostaCacheavelProducao({op:'painel'},{...dados,ok:false}),false);
  assert.equal(respostaCacheavelProducao({op:'detalhe',pedido_pk:'2'},{ok:true,homologacao:true,modo:'DETALHE',pedido:{id:'1'},itens:[]}),false);
});
test('data operacional usa Brasília e não UTC',()=>{
  assert.equal(diaOperacionalProducao(new Date('2027-01-01T02:59:59Z')),'2026-12-31');
  assert.equal(diaOperacionalProducao(new Date('2027-01-01T03:00:00Z')),'2027-01-01');
});
test('controle central, limpeza de sessão e módulos integrados',()=>{
  const p=ler('global/js/portal-supabase.js');
  assert.match(ler('index.html'),/id="producaoAtualizarDados"/);
  assert.match(p,/memoriaProducaoV1\?\.limpar\(\)/);
  assert.match(p,/if \(!leiturasSemMutacaoProducao\.has\(body\.op\)\) invalidarMemoriaProducaoV1\(\)/);
  assert.match(p,/await autorizar\(\)/);
  for(const f of ['departamentos-ui.mjs','painel-ui.mjs','previa-ui.mjs','acougue-gestao.mjs'])
    assert.match(ler('producao/'+f),/\.atualizarDados =/);
});
