import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { webcrypto } from 'node:crypto';
import { criarHandler } from '../supabase/functions/bigmais-producao/handler.mjs';

const ler = file => readFileSync(new URL('../'+file, import.meta.url),'utf8');
const ui = ler('producao/departamentos-ui.mjs');
const global = ler('global/js/portal-supabase.js');
const handler = ler('supabase/functions/bigmais-producao/handler.mjs');

test('selecao de Hoje/Amanhã muda o conjunto antes de permitir novas marcações',()=>{
  const found = ui.match(/  function atualizarConjuntoPorPeriodo\(anterior\) \{[\s\S]*?\n  \}/);
  assert.ok(found,'função de alternância v3 ausente');
  const factory=runInNewContext(`(ctx) => {
    let dados={itens:[{id:1}]}, pendente={chave:'antiga'};
    let diaConsulta=ctx.diaConsulta||'2026-12-30';
    const dataPrevisaoHoje=()=>ctx.hoje||'2026-12-30';
    let periodoSelecionado=ctx.periodo, abaAtual=ctx.aba, consultaOperacionalV3=ctx.ativo;
    const selecionados=ctx.sets[0],pedidosSelecionados=ctx.sets[1],produtosSelecionados=ctx.sets[2],gruposSelecionados=ctx.sets[3];
    const limparMapa=ctx.limparMapa,carregar=ctx.carregar,renderPedidos=ctx.renderPedidos;
    const lista=ctx.blocks[0],indicadores=ctx.blocks[1],histRows=ctx.blocks[2],relatorioConteudo=ctx.blocks[3];
    ${found[0]}
    return {trocar:atualizarConjuntoPorPeriodo,estado:()=>({dados,pendente})};
  }`);
  const sets=Array.from({length:4},()=>new Set(['selecao-antiga']));
  let limpar=0, carregar=0, render=0, apagados=0;
  const blocks=Array.from({length:4},()=>({replaceChildren(){apagados++;}}));
  const state=factory({periodo:'amanha',aba:'departamentos',ativo:true,sets,blocks,
    limparMapa(){limpar++;},carregar(){carregar++;},renderPedidos(){render++;}});
  assert.equal(state.trocar('hoje'),true);
  assert.equal(state.estado().dados,null);
  assert.equal(state.estado().pendente,null);
  assert.equal(sets.every(s=>s.size===0),true);
  assert.deepEqual([limpar,carregar,render,apagados],[1,1,1,4]);
  assert.equal(state.trocar('amanha'),true,'sem resposta confirmada, o mesmo período deve permitir nova consulta');
  assert.equal(carregar,2);
  const confirmada=factory({periodo:'amanha',aba:'departamentos',ativo:true,sets,blocks,
    limparMapa(){limpar++;},carregar(){carregar++;},renderPedidos(){render++;}});
  assert.equal(confirmada.trocar('amanha'),false,'resposta confirmada no mesmo dia não deve recarregar');
  assert.equal(carregar,2);
  const vespera=factory({periodo:'amanha',aba:'departamentos',ativo:true,sets,blocks,
    diaConsulta:'2026-12-29',hoje:'2026-12-30',
    limparMapa(){limpar++;},carregar(){carregar++;},renderPedidos(){render++;}});
  assert.equal(vespera.trocar('amanha'),true,'virada de dia deve invalidar o conjunto anterior');
  assert.equal(carregar,3);
});

test('consulta legada não altera o fluxo quando usuário troca somente o filtro local',()=>{
  const found=ui.match(/  function atualizarConjuntoPorPeriodo\(anterior\) \{[\s\S]*?\n  \}/);
  assert.ok(found);
  assert.match(found[0],/if \(!consultaOperacionalV3/);
  assert.match(ui,/const r = await request\('departamentos', consultaOperacionalV3 \? \{ periodo: periodoSelecionado \} : \{\}, g\)/);
  assert.match(ui,/if \(consultaOperacionalV3 && mudou\) return false/);
  assert.match(global,/const consultaV3Delegada = delegado && \['departamentos','mapas'\].includes\(modo\)/);
  assert.match(global,/\? \{ op: 'consulta_operacional_v3', area: modo, periodo: body.dados\?\.periodo \}/);
  assert.match(global,/: \{ op: 'consulta_area_v2', area: modo \}/);
  assert.match(global,/if\(body.op==='cancelar_designacao'\)/);
});

const user='11111111-1111-4111-8111-111111111111';
const session='22222222-2222-4222-8222-222222222222';
const token=['eyJhbGciOiJIUzI1NiJ9',
  Buffer.from(JSON.stringify({sub:user,role:'authenticated',session_id:session})).toString('base64url'),
  'dGVzdA'].join('.');

function setup() {
  const calls=[];
  const fakeResponse = object=>new Response(JSON.stringify(object),{status:200,headers:{'content-type':'application/json'}});
  const fetcher=async (uri,init)=>{
    const path=new URL(uri).pathname;
    const body=init.body?JSON.parse(init.body):null;
    calls.push({path,body,apikey:init.headers.apikey});
    if(path==='/auth/v1/user')return fakeResponse({id:user,email:'colaborador@example.com'});
    if(path==='/rest/v1/rpc/bigmais_exp_producao_contexto_v2')
      return fakeResponse({modo:'PREVIA',gravacao_liberada:false,revisao:'1',
        lojas:[{id:'loja-9',numero:'9',rotulo:'Loja 9'}],
        acoes:['consultar_separacao_producao'],administrador:false,piloto_real:true,area:body.p_area});
    if(path==='/rest/v1/rpc/bigmais_exp_producao_consulta_operacional_v3')
      return fakeResponse({modo:'DEPARTAMENTOS',homologacao:true,area:body.p_area,revisao:'1',
        itens:[],designacoes:[],colaboradores:[],habilitacoes:[],status_elegiveis:['PAGAMENTO AUTORIZADO']});
    throw Error('Tentativa de outra RPC: '+path);
  };
  const env=(key)=>({
    SUPABASE_URL:'https://vhjmucuhtgljqskxuhim.supabase.co',
    BIGMAIS_PRODUCAO_OFICIAL_ATIVA:'sim',
    SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:'sb_publishable_teste'}),
    SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_teste'})
  })[key];
  const h=criarHandler({env,fetcher,cryptoImpl:webcrypto,normalizar:()=>{},
    gravacao:false,permissoesV2:true,permissoesV2Escrita:true,permissoesV2Importacao:true,pilotoReal:true});
  const invoke=async op=>{
    const req=new Request('https://vhjmucuhtgljqskxuhim.supabase.co/functions/v1/bigmais-producao',{
      method:'POST',headers:{Origin:'https://portalbigmaisemcasa.com.br','Content-Type':'application/json',
        Authorization:'Bearer '+token},body:JSON.stringify(op)});
    const res=await h(req);
    return {status:res.status,body:await res.json()};
  };
  return {invoke,calls};
}
test('Edge valida Hoje/Amanhã e só chama a RPC v3 com sessão do token',async()=>{
  const mock=setup();
  const r=await mock.invoke({op:'consulta_operacional_v3',area:'departamentos',periodo:'hoje'});
  assert.equal(r.status,200);
  assert.equal(r.body.ok,true);
  assert.equal(r.body.area,'departamentos');
  assert.deepEqual(mock.calls.map(x=>x.path),[
    '/auth/v1/user','/rest/v1/rpc/bigmais_exp_producao_contexto_v2',
    '/rest/v1/rpc/bigmais_exp_producao_consulta_operacional_v3'
  ]);
  assert.deepEqual(mock.calls[2].body,{
    p_auth_id:user,p_session_id:session,p_area:'departamentos',p_periodo:'hoje'
  });
  assert.equal(mock.calls[2].apikey,'sb_secret_teste');
});
test('Edge rejeita ontem, histórico e campos extras sem chamar RPC de dados',async()=>{
  for(const entry of [
    {op:'consulta_operacional_v3',area:'departamentos',periodo:'ontem'},
    {op:'consulta_operacional_v3',area:'designacoes',periodo:'hoje'},
    {op:'consulta_operacional_v3',area:'mapas',periodo:'hoje',loja:'outra'}
  ]) {
    const mock=setup();
    const res=await mock.invoke(entry);
    assert.equal(res.status,400);
    assert.deepEqual(mock.calls.map(x=>x.path),['/auth/v1/user']);
  }
  assert.match(handler,/Object.keys\(d\).some\(k=>!\['op','area','periodo'\].includes\(k\)\)/);
});
