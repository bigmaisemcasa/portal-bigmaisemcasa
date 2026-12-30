import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const codigo=readFileSync(new URL('../global/js/dashboard/rupturas.js',import.meta.url),'utf8');
const pdf=new Function(codigo+'\nreturn portalRupturasPDF;')();
const dados=(n=35)=>{
  const itens=Array.from({length:n},(_,i)=>({posicao:i+1,sku:String(100000+i),descricao:'Produto teste '+(i+1),solicitadas:8,rupturas:2,quantidade:3,unidade:'UN',valor:15}));
  return {inicio:'2026-12-30',fim:'2026-12-30',lojas:['Loja teste'],total_rupturas:n*2,pedidos_afetados:n,pedidos_faturados:100,valor_total:n*15,departamentos:n?[{departamento:'TESTE',produtos:n,rupturas:n*2,valor:n*15,itens}]:[],sem_valor:0};
};
for(const estoque of [null,{data:'30/12/2026 08:00',valores:new Map([['100034|UN',20]])}]){
  test('PDF integral '+(estoque?'com C5':'sem C5'),()=>{
    const d=dados(),p=pdf(d,estoque);
    assert.equal(Number(p.match(/\/Type \/Pages[^]*?\/Count (\d+)/)[1]),7);
    for(const i of d.departamentos[0].itens)assert.ok(p.includes('('+i.sku+') Tj'),'SKU ausente '+i.sku);
    assert.equal((p.match(/\(SKU\) Tj/g)||[]).length,4);
    assert.doesNotMatch(p,/Top 10/);
    for(const m of p.matchAll(/1 0 0 1 [\d.]+ (-?[\d.]+) Tm/g))assert.ok(Number(m[1])>=23,'Texto fora da página');
  });
}
test('PDF sem rupturas preserva páginas de contexto',()=>assert.match(pdf(dados(0)),/\/Count 3/));
test('Resposta truncada ou total divergente não gera PDF',()=>{
  const d=dados();d.departamentos[0].itens.pop();
  assert.throws(()=>pdf(d),/incompleto/);
  const e=dados();e.total_rupturas++;
  assert.throws(()=>pdf(e),/divergente/);
});
test('Consulta usa RPC integral, sem alterar v2 para clientes antigos',()=>{
  const js=readFileSync(new URL('../global/js/portal-supabase.js',import.meta.url),'utf8');
  assert.match(js,/consultarRupturas:.*bigmais_exp_dashboard_rupturas_v3/);
  const sql=readFileSync(new URL('../supabase/producao/dashboard-rupturas-completas-20261230.sql',import.meta.url),'utf8');
  assert.match(sql,/FILTER\(WHERE p_completo OR posicao<=10\)/);
  assert.match(sql,/dashboard_rupturas_v3\(p_inicio,p_fim,p_loja,false\)/);
  assert.match(sql,/dashboard_rupturas_v3\(p_inicio,p_fim,p_loja,true\)/);
});
