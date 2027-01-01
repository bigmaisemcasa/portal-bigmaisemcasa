import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const ler = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
function ambiente() {
  const contexto = {document:{createElement:()=>({setAttribute(){}})}};
  runInNewContext(ler('global/js/modulos-sob-demanda.js'),contexto);
  return contexto;
}
test('scripts por demanda: ordem, deduplicação e nova tentativa após falha', async () => {
  const c=ambiente(), chamadas=[];let falhar=true;
  const carregar=c.portalCriarCarregadorModulos(async url=>{
    chamadas.push(url);
    if(url.includes('gestao-catalogo') && falhar){falhar=false;throw Error('rede');}
  });
  await assert.rejects(carregar('produtos'));
  await Promise.all([carregar('produtos'),carregar('produtos')]);
  assert.equal(chamadas.filter(x=>x.includes('equivalencias')).length,1);
  assert.equal(chamadas.filter(x=>x.includes('gestao-catalogo')).length,2);
  assert.ok(chamadas[0].includes('equivalencias'));
  assert.ok(chamadas.every(x=>x.includes('/produtos/')));
  await assert.rejects(carregar('toString'));
});
test('sair da guia invalida carregamento; reabrir e fechar preservam ciclo do controlador', async () => {
  const c=ambiente();let autorizado=true, criar=0, abrir=0, fechar=0, liberar;
  const host={replaceChildren(){},append(){}};
  const m=c.portalCriarModuloSobDemanda({grupo:'produtos',raiz:()=>host,podeAbrir:()=>autorizado,
    carregar:()=>new Promise(r=>{liberar=r;}),criar:()=>{criar++;return{abrir(){abrir++},fechar(){fechar++}}}});
  const p=m.abrir();await Promise.resolve();m.fechar();liberar();await p;assert.equal(criar,0);
  const q=m.abrir();await Promise.resolve();liberar();await q;assert.equal(criar,1);assert.equal(abrir,1);
  m.fechar();assert.equal(fechar,1);m.abrir();assert.equal(abrir,2);
  autorizado=false;m.fechar();m.abrir();assert.equal(abrir,2);
});
test('permissão revogada durante carregamento impede montagem',async()=>{
  const c=ambiente();let autorizado=true,criar=0,liberar;
  const m=c.portalCriarModuloSobDemanda({grupo:'dashboard',raiz:()=>({replaceChildren(){},append(){}}),
    podeAbrir:()=>autorizado,carregar:()=>new Promise(r=>{liberar=r;}),criar:()=>{criar++}});
  const p=m.abrir();await Promise.resolve();autorizado=false;liberar();await p;assert.equal(criar,0);
});
test('HTML inicial não baixa módulos de produtos/dashboard; carregador precede orquestrador',()=>{
  const h=ler('index.html'),s=ler('global/js/modulos-sob-demanda.js');
  assert.doesNotMatch(h,/<script src="global\/js\/(?:dashboard|produtos)\//);
  assert.ok(h.indexOf('global/js/modulos-sob-demanda.js')>=0);
  assert.ok(h.indexOf('global/js/modulos-sob-demanda.js')<h.indexOf('global/js/portal-supabase.js'));
  for(const ref of ["global/js/produtos/equivalencias.js?v=v740-rc1-20261229","global/js/produtos/gestao-catalogo.js?v=v740-rc1-20261229","global/js/dashboard/composicoes-pedido.js?v=v740-rc1-20261229","global/js/dashboard/grupos-acompanhamento.js?v=v740-rc1-20261229","global/js/dashboard/acompanhamento.js?v=v740-rc1-20261229","global/js/dashboard/rupturas.js?v=v740-rupturas-completas-20261230","global/js/dashboard/painel.js?v=v740-rupturas-completas-20261230"])assert.ok(s.includes(ref));
});

test('módulo ocupado na primeira montagem pode ser reaberto sem perder o acesso',async()=>{
  const c=ambiente();let ocupado=true,aberturas=0;
  const host={replaceChildren(){},append(){}};
  const m=c.portalCriarModuloSobDemanda({grupo:'produtos',raiz:()=>host,podeAbrir:()=>true,
    carregar:async()=>{},criar:()=>({abrir(){if(ocupado)return false;aberturas++;return true;},fechar(){}})});
  await m.abrir();assert.equal(aberturas,0);
  ocupado=false;await m.abrir();assert.equal(aberturas,1);
});
