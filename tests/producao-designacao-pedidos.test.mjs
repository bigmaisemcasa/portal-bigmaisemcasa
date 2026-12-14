import test from 'node:test';
import assert from 'node:assert/strict';
import { agruparDesignacaoPedidos } from '../producao/departamentos-ui.mjs';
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
