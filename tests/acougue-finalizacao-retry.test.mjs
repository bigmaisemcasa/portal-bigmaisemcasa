import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {criarControleFinalizacoesAcougue} from '../producao/acougue-ui.mjs';
const ler=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const item={designacao_id:'1',item_id:'8',canal_inicio:'ACOUGUE',situacao_separacao:'SEPARADO',revisao_execucao:1,revisao_conferencia:'abc'};
test('recusa não repete a cada 30 segundos e permanece visível',()=>{
  let tempo=0;const c=criarControleFinalizacoesAcougue({agora:()=>tempo});
  const p=c.planejar([item])[0];assert.equal(p.tentar,true);
  c.recusar(p.d,p.assinatura,'recusado');
  for(tempo of [30000,60000,90000,119999]){
    const q=c.planejar([item])[0];assert.equal(q.tentar,false);assert.equal(q.motivo,'recusado');
  }
  tempo=120000;assert.equal(c.planejar([item])[0].tentar,true);
});
test('mudança de revisão, sugestão ou atualização manual permite nova tentativa',()=>{
  const c=criarControleFinalizacoesAcougue({agora:()=>0});
  const p=c.planejar([item])[0];c.recusar(p.d,p.assinatura,'recusado');
  assert.equal(c.planejar([{...item,revisao_execucao:2}])[0].tentar,true);
  assert.equal(c.planejar([{...item,sugestoes:[{id:'7',situacao:'PREPARADO'}]}])[0].tentar,true);
  assert.equal(c.planejar([item],true)[0].tentar,true);
});
test('ordem dos itens não reinicia espera; designações independentes',()=>{
  const c=criarControleFinalizacoesAcougue({agora:()=>0}),i2={...item,item_id:'9'},j={...item,designacao_id:'2'};
  const p=c.planejar([item,i2,j])[0];c.recusar(p.d,p.assinatura,'recusado');
  const q=c.planejar([i2,j,item]);assert.equal(q.find(x=>x.d==='1').tentar,false);assert.equal(q.find(x=>x.d==='2').tentar,true);
});
test('pendência real bloqueia a tentativa; estado confirmado limpa recusa',()=>{
  const c=criarControleFinalizacoesAcougue({agora:()=>0});const p=c.planejar([item])[0];
  c.recusar(p.d,p.assinatura,'recusado');assert.deepEqual(c.planejar([{...item,situacao_separacao:'REVISAR'}]),[]);
  assert.equal(c.planejar([item])[0].tentar,true);c.recusar(p.d,p.assinatura,'recusado');c.confirmar(p.d);
  assert.equal(c.planejar([item])[0].tentar,true);
});
test('histórico não é forçado por mensagem de recusa; fila e offline permanecem',()=>{
  const ui=ler('producao/acougue-ui.mjs'), sw=ler('coletor/sw.js');
  assert.match(ui,/resumoDia\.atualizar\(!silencioso \|\| conclusao\.alterou\)/);
  assert.match(ui,/alterou:encerradas\.length>0/);
  assert.match(ui,/timer=setInterval\(consultarPeriodicamente,30000\)/);
  assert.match(ui,/carregar\(false,true\)/);
  assert.doesNotMatch(sw,/indexedDB\.deleteDatabase|localStorage\.clear\(/);
});
