import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createContext, runInContext } from 'node:vm';

const require = createRequire(import.meta.url);
const atualizado = require('../global/js/entregas/relatorios.js');
// Commit oficial imediatamente anterior à modularização 7.3.4.
// Verifica que a nova organização não altera cálculos ou arquivo XLSX.
const versaoBase = '66b7ef10f675651a2687b0543ab1f06ed24f71d2';

const registros = [
 {id:'1',data:'2026-12-17',loja:'Loja 9',nome:'Pessoa Um',chapa:'1001',entregadorId:'E1001',funcao:'Motorista',quantidade:2,tarifa:4,comissao:8,lancadoPor:'Admin',observacao:'Validado'},
 {id:'2',data:'2026-12-18',loja:'Loja 9',nome:'Pessoa Dois',chapa:'1002',entregadorId:'E1002',funcao:'Ajudante',quantidade:1,tarifa:2,comissao:2,lancadoPor:'Admin',observacao:''},
 {id:'3',data:'2026-12-16',loja:'Loja 9',nome:'Pessoa Um',chapa:'1001',entregadorId:'E1001',funcao:'Motorista',quantidade:1,tarifa:4,comissao:4,lancadoPor:'Admin',observacao:''},
];

test('saída dos relatórios e bytes de Excel equivalentes à versão oficial anterior', t => {
 let fonte;
 try {
   fonte = execFileSync('git',['show',versaoBase+':global/js/portal-supabase.js'],{encoding:'utf8',stdio:['ignore','pipe','ignore']});
 }catch{
   t.skip('Histórico Git não disponível; regressão funcional permanece em arquivo separado.');
   return;
 }
 const inicio=fonte.indexOf('// D3: cálculos locais sobre lançamentos já autorizados.');
 const fim=fonte.indexOf('\nfunction rh57Montar',inicio);
 assert.ok(inicio>=0 && fim>inicio,'marcos do bloco legado disponíveis');
 const contexto=createContext({TextEncoder});
 runInContext(fonte.slice(inicio,fim),contexto,{filename:'portal-supabase-7.3.3-relatorios.js'});
 const anterior=runInContext('({devRelatorios,devRH})',contexto);
 const normalizar = obj=>JSON.parse(JSON.stringify(obj));
 const filtros=[{inicio:'2026-12-17',fim:'2026-12-18',loja:'Loja 9'},{busca:'pessoa',ordem:'ASC'},{chapa:'E1001'}];
 for(const filtro of filtros){
   assert.deepEqual(normalizar(atualizado.devRelatorios.filtrar(registros,filtro,true)),
     normalizar(anterior.devRelatorios.filtrar(registros,filtro,true)));
 }
 for(const historico of [false,true]){
   assert.deepEqual(normalizar(atualizado.devRelatorios.resumir(registros,true,historico)),
     normalizar(anterior.devRelatorios.resumir(registros,true,historico)));
 }
 for(const pg of [1,2,4]){
   assert.deepEqual(normalizar(atualizado.devRelatorios.paginar(registros,pg,2)),
     normalizar(anterior.devRelatorios.paginar(registros,pg,2)));
 }
 const novo=atualizado.devRH.consolidar(registros,'2026-12','Loja 9',true);
 const velho=anterior.devRH.consolidar(registros,'2026-12','Loja 9',true);
 assert.deepEqual(normalizar(novo),normalizar(velho),'resumo/diário e totais iguais');
 assert.deepEqual(Buffer.from(atualizado.devRH.excel(novo)),Buffer.from(anterior.devRH.excel(velho)),
   'arquivo XLSX com bytes idênticos à implementação anterior');
});
