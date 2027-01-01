import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { criarHandler } from '../supabase/functions/bigmais-producao/handler.mjs';

const ler = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=ler('global/js/portal-supabase.js');
const usuario='11111111-1111-4111-8111-111111111111';
const sessao='22222222-2222-4222-8222-222222222222';
const token=[
  'eyJhbGciOiJIUzI1NiJ9',
  Buffer.from(JSON.stringify({sub:usuario,role:'authenticated',session_id:sessao})).toString('base64url'),
  'dGVzdA'
].join('.');

function simular() {
  const chamadas=[];
  const ok=d=>new Response(JSON.stringify(d),{status:200,headers:{'content-type':'application/json'}});
  const fetcher=async(uri,init)=>{
    const path=new URL(uri).pathname,body=init.body?JSON.parse(init.body):null;
    chamadas.push({path,body,apikey:init.headers.apikey});
    if(path==='/auth/v1/user')return ok({id:usuario,email:'administrador@dominio-teste.com'});
    if(path==='/rest/v1/rpc/bigmais_exp_producao_contexto_v2')return ok({
      modo:'PREVIA',gravacao_liberada:false,revisao:'1',piloto_real:true,administrador:true,
      area:body.p_area,acoes:['gerenciar_usuarios'],
      lojas:[{id:'loja-9',numero:'9',rotulo:'Loja 9'}]
    });
    if(path==='/rest/v1/rpc/bigmais_exp_producao_admin_operacional_v4')
      return ok({modo:'DEPARTAMENTOS',homologacao:true,revisao:'1',itens:[],
        designacoes:[{id:'1'}],colaboradores:[],habilitacoes:[{id:'a'}],
        status_elegiveis:['PAGAMENTO AUTORIZADO'],diagnostico:{coletores:[]}});
    throw Error('Chamada inesperada: '+path);
  };
  const env=key=>({
    SUPABASE_URL:'https://vhjmucuhtgljqskxuhim.supabase.co',
    BIGMAIS_PRODUCAO_OFICIAL_ATIVA:'sim',
    BIGMAIS_ADMIN_EMAIL_OFICIAL:'administrador@dominio-teste.com',
    SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:'sb_publishable_teste'}),
    SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_teste'}),
  })[key];
  const handler=criarHandler({env,fetcher,cryptoImpl:webcrypto,normalizar:()=>{},
    gravacao:false,permissoesV2:true,permissoesV2Escrita:true,permissoesV2Importacao:true,pilotoReal:true});
  const chamar=async dados=>{
    const req=new Request('https://vhjmucuhtgljqskxuhim.supabase.co/functions/v1/bigmais-producao',{
      method:'POST',headers:{Origin:'https://portalbigmaisemcasa.com.br','Content-Type':'application/json',
      Authorization:'Bearer '+token},body:JSON.stringify(dados)
    });
    const resposta=await handler(req);return {status:resposta.status,dados:await resposta.json()};
  };
  return {chamar,chamadas};
}

test('Edge v4 consulta somente com identidade e período validados e retorna campos Admin',async()=>{
  for(const periodo of ['hoje','amanha']){
    const api=simular();
    const r=await api.chamar({op:'consulta_admin_operacional_v4',periodo});
    assert.equal(r.status,200);
    assert.equal(r.dados.ok,true);
    assert.deepEqual(r.dados.designacoes,[{id:'1'}]);
    assert.deepEqual(r.dados.habilitacoes,[{id:'a'}]);
    assert.deepEqual(r.dados.diagnostico,{coletores:[]});
    assert.deepEqual(api.chamadas.map(v=>v.path),[
      '/auth/v1/user',
      '/rest/v1/rpc/bigmais_exp_producao_contexto_v2',
      '/rest/v1/rpc/bigmais_exp_producao_admin_operacional_v4'
    ]);
    assert.deepEqual(api.chamadas[2].body,{
      p_auth_id:usuario,p_session_id:sessao,p_periodo:periodo
    });
    assert.equal(api.chamadas[2].apikey,'sb_secret_teste');
  }
});

test('Edge v4 não aceita área histórica, loja forçada ou período inválido',async()=>{
  for(const dados of [
    {op:'consulta_admin_operacional_v4',periodo:'ontem'},
    {op:'consulta_admin_operacional_v4',periodo:'todos'},
    {op:'consulta_admin_operacional_v4',periodo:'hoje',area:'designacoes'},
    {op:'consulta_admin_operacional_v4',periodo:'hoje',loja:'loja-alheia'}
  ]){
    const api=simular();
    const r=await api.chamar(dados);
    assert.equal(r.status,400);
    assert.equal(api.chamadas.some(c=>c.path.endsWith('admin_operacional_v4')),false);
  }
});

test('Roteamento separa operacional Admin do histórico e tem retorno seguro à v1',()=>{
  assert.match(source,/const consultaAdminV4 = !delegado && \['departamentos','mapas'\]\.includes\(modo\)/);
  assert.match(source,/!\['departamentos','mapas'\]\.includes\(modo\)/);
  assert.match(source,/!\['departamentos','mapas'\]\.includes\(previaProducaoFecharV1\?\.estadoNavegacao\?\.\(\)\?\.aba\)/);
  assert.match(source,/if \(consultaAdminV4 && body\.op === 'departamentos'\)/);
  assert.match(source,/op:'consulta_admin_operacional_v4',periodo:body\.dados\?\.periodo/);
  assert.match(source,/\.catch\(\(erro\)=>\{/);
  assert.match(source,/\{op:'departamentos',dados:\{\}\}/);
  assert.match(source,/consultaOperacionalV3: consultaV3Delegada \|\| consultaAdminV4/);
  assert.match(source,/op: 'consulta_area_v2', area: modo/);
  const ui=ler('producao/departamentos-ui.mjs');
  assert.match(ui,/if \(consultaOperacionalV3 && mudou\) return false/);
  const html=ler('index.html');
  assert.match(html, /<script src="global\/js\/portal-supabase\.js\?v=v740-[\w.-]+"><\/script>/);
});
