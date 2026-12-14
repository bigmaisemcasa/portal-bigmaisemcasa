import test from 'node:test';
import assert from 'node:assert/strict';
import { agruparDesignacaoPedidos, prepararDesignacaoProducao } from '../producao/departamentos-ui.mjs';
const item = (id, rota, departamento='MERCEARIA', loja='9', revisao='0', chave='geral') => ({
  item_id:String(id), loja_id:loja, loja:'Loja '+loja, rota, departamento,
  grupo_separacao:{chave,nome:'Grupo',revisao}
});
test('39 itens de quatro rotas permanecem íntegros e sem repetição', () => {
  const itens=Array.from({length:39},(_,i)=>item(i+1,['ROTA 03','ROTA 07','ROTA 10','ROTA 12'][i%4]));
  const lotes=agruparDesignacaoPedidos(itens);
  assert.equal(lotes.length,4);
  assert.deepEqual(lotes.flatMap(l=>l.itens).sort(),itens.map(i=>i.item_id).sort());
  for(const l of lotes) assert.ok(l.itens.every(id=>itens.find(i=>i.item_id===id).rota===l.rota));
});
test('departamentos, grupos e revisões distintos não são misturados',()=>{
  assert.equal(agruparDesignacaoPedidos([item(1,'R'),item(2,'R','PERECIVEIS'),item(3,'R','MERCEARIA','9','1'),item(4,'R','MERCEARIA','9','0','12345678-1234-1234-1234-123456789abc')]).length,4);
});
test('lojas distintas, duplicidades, dados incompletos e excesso são bloqueados',()=>{
  for(const itens of [[item(1,'R'),item(2,'R','MERCEARIA','10')],[item(1,'R'),item(1,'R')],[item(1,'')],[],Array.from({length:1001},(_,i)=>item(i+1,'R'))]) assert.deepEqual(agruparDesignacaoPedidos(itens),[]);
});
test('seleção homogênea continua gerando uma designação',()=>{
  assert.equal(agruparDesignacaoPedidos([item(1,'R'),item(2,'R')]).length,1);
});

test('gerenciamento de grupos é preparado independentemente da aba inicial e mantém a autorização',async()=>{
  const {readFile}=await import('node:fs/promises');
  const portal=await readFile(new URL('../global/js/portal-supabase.js',import.meta.url),'utf8');
  const ui=await readFile(new URL('../producao/departamentos-ui.mjs',import.meta.url),'utf8');
  assert.match(portal,/configurarGrupos: !delegado \? async/);
  assert.match(portal,/!atual\(\) \|\| !token \|\| permissions\?\.perfil !== 'admin'/);
  assert.match(ui,/gerenciarGrupos\.hidden = !separacao && aba !== 'designacoes'/);
  assert.match(ui,/bot\('Gerenciar grupos de separação'/);
});

test('modo por pedido produz uma única designação com todos os 39 itens',()=>{
  const itens=Array.from({length:39},(_,i)=>({...item(i+1,['ROTA 03','ROTA 07','ROTA 10','ROTA 12'][i%4],i%2?'PERECIVEIS':'MERCEARIA'),pedido_id:String(i%6+1)}));
  const p=prepararDesignacaoProducao(itens,'pedido');
  assert.equal(p.modo,'PEDIDO');assert.equal(p.pedidos,6);assert.equal(p.rotas,4);
  assert.deepEqual(p.itens,itens.map(i=>i.item_id).sort());
  assert.equal(prepararDesignacaoProducao(itens,'departamento'),null);
});
test('modo departamento preserva grupo e modo pedido não mistura lojas',()=>{
  assert.equal(prepararDesignacaoProducao([item(1,'R'),item(2,'R')],'departamento').grupo.chave,'geral');
  assert.equal(prepararDesignacaoProducao([item(1,'R'),item(2,'R','MERCEARIA','10')],'pedido'),null);
});
test('coletor agrupa as rotas no identificador único e fila offline conserva esse identificador',async()=>{
  const {listarDesignacoes}=await import('../producao/coletor-ui.mjs');
  const {aplicar}=await import('../coletor/offline.mjs');
  const rows=Array.from({length:39},(_,i)=>({designacao_id:'123',item_id:String(i+1),pedido_id:String(i%6),rota:['03','07','10','12'][i%4],modo_separacao:'PEDIDO',situacao_separacao:'SEPARADO',quantidade_designada:'1',quantidade_separada:'1',unidade_designada:'UN'}));
  assert.equal(listarDesignacoes(rows).ativas,1);
  const depois=aplicar(rows,{op:'coletor_finalizar',dados:{designacao_id:'123'}});
  assert.ok(depois.every(i=>i.finalizacao_pendente));
});
