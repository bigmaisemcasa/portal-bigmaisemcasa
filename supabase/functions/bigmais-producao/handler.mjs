// Servidor de produção: o navegador não fornece dados normalizados nem a autoria.
// Nenhuma informação do cliente é registrada em logs.
const BASE='https://vhjmucuhtgljqskxuhim.supabase.co';
const ORIGENS=new Set(['https://bigmaisemcasa.github.io','https://paixa-o.github.io','https://portalbigmaisemcasa.com.br']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH=/^[0-9a-f]{64}$/;
const REV=/^(0|[1-9][0-9]{0,18})$/;
const MAX_RAW=10*1024*1024, MAX_BODY=14*1024*1024, TTL=600;
const versao='producao-oficial-v1';
const paresHomologacao=new Set([
'd5fa86eb0204d0640fb11400aa8b16bc73e17433b448444b1236da41ad87b0ed:6d261ec6b6a2ed296f1fa05843766e4b9fbc3e01774a6fb13a7cd55e53006cfb',
'9135af21047686c81032e3e56b3b212e30d9535d65d288fd2b1b121e4b99e001:59f1e61ad9ef62fc818c2f20b99fcd0807675d162413eef2ac9ee272484918b6'
]);
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
class Falha extends Error{constructor(status,msg){super(msg);this.status=status;}}
const falhar=(status,msg)=>{throw new Falha(status,msg);};
function chave(env,nome,prefixo){
 const v=JSON.parse(env(nome)||'{}').default;
 if(typeof v!=='string'||!v.startsWith(prefixo))falhar(503,'Configuração indisponível.');
 return v;
}
async function lerJson(req){
 if(!/^application\/json(?:\s*;.*)?$/i.test(req.headers.get('content-type')||''))falhar(415,'Formato de requisição inválido.');
 const cl=req.headers.get('content-length');
 if(cl!==null&&(!/^\d+$/.test(cl)||Number(cl)>MAX_BODY))falhar(413,'Arquivos acima do limite.');
 if(!req.body)falhar(400,'Arquivos ausentes.');
 const reader=req.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY){await reader.cancel();falhar(413,'Arquivos acima do limite.');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.byteLength;}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{falhar(400,'Requisição inválida.');}
}
function csvBytes(s){
 if(typeof s!=='string'||s.length<4||s.length>Math.ceil(MAX_RAW/3)*4||s.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))falhar(400,'Arquivo CSV inválido.');
 let bin;try{bin=atob(s);}catch{falhar(400,'Arquivo CSV inválido.');}
 if(!bin.length||bin.length>MAX_RAW)falhar(413,'Arquivos acima do limite.');
 const b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);return b;
}
function claims(t){
 try{
  const s=t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
  const bin=atob(s.padEnd(Math.ceil(s.length/4)*4,'='));
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bin,x=>x.charCodeAt(0))));
 }catch{falhar(401,'Sessão inválida.');}
}
function contexto(c){
 if(c?.modo!=='PREVIA'||c.gravacao_liberada!==false||!REV.test(c.revisao??'')||typeof c.revisao!=='string'||!Array.isArray(c.lojas)||c.lojas.some(l=>typeof l?.id!=='string'||typeof l?.numero!=='string'||typeof l?.rotulo!=='string'))falhar(403,'Acesso à importação indisponível.');
 return c;
}
function escopo(c,pedidos){
 const ids=new Set(c.lojas.map(l=>l.id));
 if(pedidos.some(p=>!ids.has(p.pedido.loja_id)))falhar(403,'Há pedidos de lojas não autorizadas.');
}
export function criarHandler({env,fetcher,cryptoImpl,normalizar,now=()=>Date.now(),gravacao=false,permissoesV2=false,permissoesV2Escrita=false,permissoesV2Importacao=false,pilotoReal=false}){
 const enc=new TextEncoder();
 const sha=async b=>hex(new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',b)));
 const material=(uid,sid,rev,a,b,exp,v2=false,real=false)=>enc.encode([real?versao+'-operacao-oficial':v2?versao+'-permissoes':versao,BASE,uid,sid,rev,a,b,String(exp)].join('\n'));
 async function hmac(secret){return cryptoImpl.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
 return async req=>{
  const origin=req.headers.get('origin')||'';
  const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(ORIGENS.has(origin))headers['Access-Control-Allow-Origin']=origin;
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!ORIGENS.has(origin))return reply({ok:false,mensagem:'Origem não autorizada.'},403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply({ok:false,mensagem:'Método inválido.'},405);
  try{
   if(env('SUPABASE_URL')!==BASE||env('BIGMAIS_PRODUCAO_OFICIAL_ATIVA')!=='sim')falhar(503,'Operação oficial indisponível.');
   const auth=req.headers.get('authorization')||'';
   if(auth.length>12007||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))falhar(401,'Sessão inválida.');
   const t=auth.slice(7),pub=chave(env,'SUPABASE_PUBLISHABLE_KEYS','sb_publishable_'),secret=chave(env,'SUPABASE_SECRET_KEYS','sb_secret_');
   const api=async(path,k,bearer,body,timeout=15000)=>{
    const h={apikey:k,Accept:'application/json'};
    if(bearer)h.Authorization='Bearer '+bearer;
    if(path.startsWith('/rest/')){h['Content-Profile']='public';h['Accept-Profile']='public';}
    if(body!==undefined)h['Content-Type']='application/json';
    const r=await fetcher(BASE+path,{method:body===undefined?'GET':'POST',headers:h,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(timeout)});
    if(!r.ok){
      if(path==='/auth/v1/user')falhar(401,'Sessão inválida.');
      if(path==='/rest/v1/rpc/bigmais_exp_acougue_v1'){
        const detalhe=await r.json().catch(()=>null);
        const codigo=String(detalhe?.code||'');
        const motivos=new Set(['Conciliação inválida','Item não está em revisão','Conciliação indisponível','Vínculo ou unidade alterados. Conferência manual necessária','Registro físico alterado. Conferência manual necessária','Estado físico inválido','Item indisponível ou em revisão','Campos inesperados','Quantidade ou motivo inválido','Confira a quantidade','Sugestão inválida','Sugestão somente em divergência','Registro atualizado, consulte novamente','Inicie o item ou confira o registro já concluído','Designação inválida','Designação indisponível','Existem itens pendentes ou em revisão','Existem registros pendentes ou alterados; atualize a conferência','Início não confirmado','Conclusão não confirmada','Item inválido','Designação finalizada','Correção indisponível','Operação inválida','Requisição inválida']);
        const motivo=motivos.has(detalhe?.message)?detalhe.message:'motivo não classificado';
        console.warn('Falha RPC separação',r.status,/^[A-Z0-9]{5}$/.test(codigo)?codigo:'desconhecido',body?.p_operacao,motivo);
        if(codigo==='42501'||r.status===401||r.status===403)falhar(403,'Operação não autorizada.');
        if(codigo==='P0001'||r.status===409)falhar(409,'Registro não confirmado; confira a situação da designação.');
        falhar(r.status>=500?503:400,'Operação não confirmada pelo banco.');
      }
      falhar(403,'Operação não autorizada ou não confirmada.');
    }
    return r.json();
   };
   const u=await api('/auth/v1/user',pub,t),cl=claims(t);
   if(!UUID.test(u?.id??'')||cl.sub!==u.id||cl.role!=='authenticated'||!UUID.test(cl.session_id??'')||typeof u.email!=='string')falhar(401,'Sessão inválida.');
   const comum=/^\S+@example\.com$/i.test(u.email);
   if(!comum){
    const admin=env('BIGMAIS_ADMIN_EMAIL_OFICIAL');
    if(!admin||u.email.toLowerCase()!==admin.toLowerCase())falhar(401,'Sessão inválida.');
    const c=contexto(await api('/rest/v1/rpc/bigmais_exp_producao_contexto_v2',secret,null,{p_auth_id:u.id,p_session_id:cl.session_id,p_area:'painel'}));
    if(c.administrador!==true||c.area!=='painel')falhar(403,'Acesso não autorizado.');
   }
   let d=await lerJson(req);
   // A atualização global usa a mesma autorização e o mesmo gravador da produção.
   if(d?.op==='base_atualizar'){
    if(permissoesV2!==true||permissoesV2Importacao!==true)falhar(403,'Atualização não autorizada.');
    if(!pilotoReal||!gravacao||Object.keys(d).some(k=>!['op','completo','rotas'].includes(k)))falhar(400,'Selecione os dois arquivos CSV.');
    const ctx=()=>api('/rest/v1/rpc/bigmais_exp_producao_contexto_v2',secret,null,{p_auth_id:u.id,p_session_id:cl.session_id,p_area:'importacao'});
    const inicial=await ctx();
    if(inicial?.piloto_real!==true||!Array.isArray(inicial.lojas)||!inicial.lojas.length||!REV.test(inicial.revisao??''))falhar(403,'Atualização não autorizada.');
    const a=csvBytes(d.completo),b=csvBytes(d.rotas);
    if(a.byteLength+b.byteLength>MAX_RAW)falhar(413,'Os dois arquivos juntos devem ter até 10 MiB.');
    const [ha,hb]=await Promise.all([sha(a),sha(b)]);
    if(ha===hb||paresHomologacao.has(ha+':'+hb))falhar(400,'Selecione os relatórios reais Completo e Rotas.');
    let norm;
    try{const dec=new TextDecoder('utf-8',{fatal:true});norm=normalizar(dec.decode(a),dec.decode(b),inicial.lojas,true,undefined,true,inicial.status_elegiveis);}
    catch{falhar(400,'Nenhum pedido autorizado ou arquivos inválidos. Confira os relatórios da mesma extração.');}
    if(!norm?.resumo||!Array.isArray(norm.pedidos)||norm.pedidos.length<1||norm.pedidos.length>2000||norm.resumo.itens>50000||norm.pedidos.some(p=>!Array.isArray(p.itens)||p.itens.length<1||p.itens.length>1000))falhar(400,'Limites da importação excedidos.');
    escopo(inicial,norm.pedidos);
    const r=await api('/rest/v1/rpc/bigmais_exp_atualizar_base_pedidos_v1',secret,null,{p_auth_id:u.id,p_session_id:cl.session_id,p_hash_completo:ha,p_hash_rotas:hb,p_revisao:inicial.revisao,p_lote:norm.pedidos,p_origem:'SOLICITACOES'},60000);
    if(r?.piloto_real!==true||typeof r.importacao_id!=='string'||typeof r.reenvio!=='boolean')falhar(409,'Atualização não confirmada. Consulte a base antes de reenviar.');
    return reply({ok:true,modo:'BASE_ATUALIZADA',resultado:{...r,ignorados:norm.resumo.ignorados||0}});
   }
   if(!comum&&typeof d?.op==='string'&&(d.op.startsWith('coletor_')||d.op.startsWith('acougue_')))falhar(403,'Acesso ao coletor indisponível.');

   // Admin v4: somente listagem de Hoje/Amanhã; não roteia alterações nem histórico.
   // A propria RPC exige sessão Admin e a ação gerenciar_usuarios.
   if(d?.op==='consulta_admin_operacional_v4'){
    if(permissoesV2!==true||pilotoReal!==true)falhar(403,'Consulta administrativa indisponível.');
    if(typeof d!=='object'||Array.isArray(d)
      ||Object.keys(d).some(k=>!['op','periodo'].includes(k))
      ||!['hoje','amanha'].includes(d.periodo))falhar(400,'Período administrativo inválido.');
    const r=await api('/rest/v1/rpc/bigmais_exp_producao_admin_operacional_v4',secret,null,
      {p_auth_id:u.id,p_session_id:cl.session_id,p_periodo:d.periodo},65000);
    if(r?.homologacao!==true||r.modo!=='DEPARTAMENTOS'
      ||typeof r.revisao!=='string'||!Array.isArray(r.itens)
      ||!Array.isArray(r.designacoes)||!Array.isArray(r.colaboradores)
      ||!Array.isArray(r.habilitacoes)||!Array.isArray(r.status_elegiveis)
      ||!r.diagnostico||typeof r.diagnostico!=='object'||Array.isArray(r.diagnostico))
      falhar(409,'Consulta administrativa não confirmada.');
    return reply({ok:true,...r});
   }

   // Leitura operacional v3: mantém as RPCs de histórico e mutação anteriores intactas.
   // A v3 também valida internamente sessão, autorização por área e escopo de lojas.
   if(d?.op==='consulta_operacional_v3'){
    if(permissoesV2!==true||pilotoReal!==true)falhar(403,'Consulta operacional indisponível.');
    if(!d||typeof d!=='object'||Array.isArray(d)
      ||Object.keys(d).some(k=>!['op','area','periodo'].includes(k))
      ||!['departamentos','mapas'].includes(d.area)
      ||!['hoje','amanha'].includes(d.periodo))falhar(400,'Período ou área inválidos.');
    const c=contexto(await api('/rest/v1/rpc/bigmais_exp_producao_contexto_v2',secret,null,
      {p_auth_id:u.id,p_session_id:cl.session_id,p_area:d.area}));
    if(c.piloto_real!==true||c.area!==d.area||typeof c.administrador!=='boolean'
      ||!Array.isArray(c.acoes)||c.acoes.some(k=>typeof k!=='string')
      ||new Set(c.acoes).size!==c.acoes.length
      ||!c.lojas.length||new Set(c.lojas.map(l=>l.id)).size!==c.lojas.length)falhar(403,'Contexto de produção inválido.');
    const r=await api('/rest/v1/rpc/bigmais_exp_producao_consulta_operacional_v3',secret,null,
      {p_auth_id:u.id,p_session_id:cl.session_id,p_area:d.area,p_periodo:d.periodo},65000);
    if(r?.homologacao!==true||r.modo!=='DEPARTAMENTOS'||r.area!==d.area
      ||typeof r.revisao!=='string'||!Array.isArray(r.itens)
      ||!Array.isArray(r.designacoes)||!Array.isArray(r.colaboradores)
      ||!Array.isArray(r.habilitacoes)||!Array.isArray(r.status_elegiveis))falhar(409,'Consulta operacional não confirmada.');
    return reply({ok:true,...r});
   }

   const v2=d&&typeof d==='object'&&!Array.isArray(d)&&typeof d.op==='string'&&d.op.endsWith('_v2');
   const areas=['departamentos','designacoes','mapas','relatorio','painel','importacao'];
   let area;
   if(v2){
    if(permissoesV2!==true)falhar(403,'Permissões de produção ainda indisponíveis.');
    const op=d.op.slice(0,-3);
    if(!['contexto','consulta_area','designar','cancelar_designacao','complementar_designacao','conferir_retirada','painel','detalhe','historico','previa','confirmar'].includes(op))falhar(400,'Operação inválida.');
    if(op==='contexto'||op==='consulta_area'){
     if(Object.keys(d).some(k=>!['op','area'].includes(k))||!areas.includes(d.area)||op==='consulta_area'&&!areas.slice(0,4).includes(d.area))falhar(400,'Área inválida.');
     area=d.area;
    }else area=({designar:'departamentos',cancelar_designacao:'designacoes',complementar_designacao:'designacoes',conferir_retirada:'designacoes',painel:'painel',detalhe:'painel',historico:'importacao',previa:'importacao',confirmar:'importacao'})[op];
    if((area==='importacao'&&permissoesV2Importacao!==true)||(area!=='importacao'&&permissoesV2Escrita!==true&&!['contexto','consulta_area','painel','detalhe'].includes(op)))falhar(403,'Esta operação ainda não está liberada para delegação.');
    d={...d,op};
   }
   const ctx=async()=>{
    if(!v2)return contexto(await api('/rest/v1/rpc/bigmais_exp_producao_contexto_v1',pub,t,{}));
    const c=contexto(await api('/rest/v1/rpc/bigmais_exp_producao_contexto_v2',secret,null,{p_auth_id:u.id,p_session_id:cl.session_id,p_area:area}));
    if(c.area!==area||typeof c.administrador!=='boolean'||!Array.isArray(c.acoes)||c.acoes.some(k=>typeof k!=='string')||new Set(c.acoes).size!==c.acoes.length||!c.lojas.length||new Set(c.lojas.map(l=>l.id)).size!==c.lojas.length)falhar(403,'Contexto de produção inválido.');
    return c;
   };
   if(d&&typeof d==='object'&&!Array.isArray(d)&&['coletor_listar','coletor_iniciar','coletor_concluir','coletor_baixar','coletor_sugerir','coletor_finalizar','coletor_corrigir','coletor_abrir','coletor_conciliar','coletor_finalizar_revisao'].includes(d.op)){
    if(Object.keys(d).some(k=>!['op','dados'].includes(k))||!d.dados||typeof d.dados!=='object'||Array.isArray(d.dados)||JSON.stringify(d.dados).length>(d.op==='coletor_finalizar_revisao'?59000:4096))falhar(400,'Requisição inválida.');
    if(env('BIGMAIS_COLETOR_OFICIAL_ATIVO')!=='sim'||pilotoReal!==true)falhar(423,'Coletor oficial indisponível.');
    const op={coletor_listar:'listar',coletor_iniciar:'iniciar',coletor_concluir:'concluir',coletor_baixar:'baixar',coletor_sugerir:'sugerir',coletor_finalizar:'finalizar',coletor_corrigir:'corrigir',coletor_abrir:'abrir',coletor_conciliar:'conciliar',coletor_finalizar_revisao:'finalizar_revisao'}[d.op];
    const r=await api('/rest/v1/rpc/bigmais_exp_acougue_v1',secret,null,{p_auth_id:u.id,p_session_id:cl.session_id,p_operacao:op,p_dados:d.dados,p_canal:'COLETOR'});
    if(r?.homologacao!==true||r.modo!==({listar:'DEPARTAMENTOS',sugerir:'SUGESTAO',finalizar:'FINALIZACAO',iniciar:'EXECUCAO',concluir:'EXECUCAO',baixar:'EXECUCAO',corrigir:'EXECUCAO',abrir:'ABERTURA',conciliar:'EXECUCAO',finalizar_revisao:'FINALIZACAO'}[op]))falhar(409,'Operação não confirmada.');
    return reply({ok:true,...r});
   }
   // Operações novas permanecem desativadas até a liberação explícita da versão.
   const acougueOperacoes={listar:'DEPARTAMENTOS',abrir:'ABERTURA',baixar:'EXECUCAO',buscar:'CATALOGO_ACOUGUE',resolver:'SUGESTAO_RESOLVIDA',finalizar:'FINALIZACAO',avulsas:'AVULSAS_ACOUGUE',resolver_avulsa:'AVULSA_RESOLVIDA',historico:'HISTORICO_ACOUGUE'};
   const gestaoOperacoes={listar:'GESTAO_ACOUGUE',buscar:'CATALOGO_ACOUGUE',enviar:'SUGESTAO_ENVIADA',decidir_sugestao:'DECISAO_CLIENTE',avulsas:'AVULSAS_ACOUGUE',enviar_avulsa:'AVULSA_ENVIADA',consultar_avulsa:null};
   const acougueMatch=typeof d?.op==='string'&&d.op.match(/^(gestao_acougue|acougue)_([a-z_]+)$/);
   if(acougueMatch){
    if(env('BIGMAIS_COLETOR_OFICIAL_ATIVO')!=='sim'||pilotoReal!==true)falhar(423,'Açougue oficial indisponível.');
    if(Object.keys(d).some(k=>!['op','dados'].includes(k))||!d.dados||typeof d.dados!=='object'||Array.isArray(d.dados)||JSON.stringify(d.dados).length>4096)falhar(400,'Requisição inválida.');
    const gestor=acougueMatch[1]==='gestao_acougue',op=acougueMatch[2],map=gestor?gestaoOperacoes:acougueOperacoes;
    if(!Object.hasOwn(map,op))falhar(400,'Operação inválida.');
    if(gestor&&permissoesV2!==true)falhar(403,'Gestão indisponível.');
    if(gestor&&!['listar','avulsas'].includes(op)&&permissoesV2Escrita!==true)falhar(403,'Operação indisponível.');
    const r=await api('/rest/v1/rpc/bigmais_exp_acougue_v1',secret,null,{p_auth_id:u.id,p_session_id:cl.session_id,p_operacao:op,p_dados:d.dados,p_canal:gestor?'GESTAO':'ACOUGUE'},op==='listar'?65000:15000);
    const modo=map[op];
    if(r?.homologacao!==true||(modo?r.modo!==modo:!['PEDIDO_AVULSA','CATALOGO_AVULSA'].includes(r.modo)))falhar(409,'Operação não confirmada.');
    return reply({ok:true,...r});
   }
   const inicial=await ctx();
   if(inicial.piloto_real!==true)falhar(423,'Operação oficial não habilitada no banco.');
   if(v2&&d.op==='contexto')return reply({ok:true,...inicial});
   if(v2&&d.op==='consulta_area'){
    const r=await api('/rest/v1/rpc/bigmais_exp_producao_consulta_v2',secret,null,{p_auth_id:u.id,p_session_id:cl.session_id,p_area:area},65000);
    if(r?.homologacao!==true||r.modo!=='DEPARTAMENTOS'||r.area!==area||!Array.isArray(r.itens)||!Array.isArray(r.designacoes)||!Array.isArray(r.colaboradores)||!Array.isArray(r.habilitacoes))falhar(409,'Consulta não confirmada.');
    return reply({ok:true,...r});
   }
   if(!d||typeof d!=='object'||Array.isArray(d)||!['previa','confirmar','historico','painel','detalhe','departamentos','designar','cancelar_designacao','complementar_designacao','conferir_retirada','habilitar_separador'].includes(d.op))falhar(400,'Operação inválida.');
   if(['departamentos','designar','cancelar_designacao','complementar_designacao','conferir_retirada','habilitar_separador'].includes(d.op)){
    if(Object.keys(d).some(k=>!['op','dados'].includes(k))||!d.dados||typeof d.dados!=='object'||Array.isArray(d.dados)||JSON.stringify(d.dados).length>60000)falhar(400,'Requisição inválida.');
    const op={departamentos:'listar',designar:'designar',cancelar_designacao:'cancelar',complementar_designacao:'complementar',conferir_retirada:'conferir_retirada',habilitar_separador:'habilitar_separador'}[d.op];
    const r=await api(v2?'/rest/v1/rpc/bigmais_exp_producao_mutacao_v2':'/rest/v1/rpc/bigmais_exp_producao_departamentos_v1',secret,null,{p_auth_id:u.id,p_session_id:cl.session_id,p_operacao:op,p_dados:d.dados},op==='listar'?65000:15000);
    if(r?.homologacao!==true||r.modo!=={listar:'DEPARTAMENTOS',designar:'DESIGNACAO',cancelar:'CANCELAMENTO',complementar:'COMPLEMENTO',conferir_retirada:'RETIRADA',habilitar_separador:'HABILITACAO',iniciar:'EXECUCAO',concluir:'EXECUCAO'}[op])falhar(409,'Operação não confirmada.');
    return reply({ok:true,...r});
   }
   if(d.op==='painel'||d.op==='detalhe'){
    const keys=d.op==='painel'?['op','filtros']:['op','pedido_pk'];
    if(Object.keys(d).some(k=>!keys.includes(k)))falhar(400,'Campos inesperados.');
    if(d.op==='painel'&&(!d.filtros||typeof d.filtros!=='object'||Array.isArray(d.filtros)||JSON.stringify(d.filtros).length>4096))falhar(400,'Filtros inválidos.');
    if(d.op==='detalhe'&&(typeof d.pedido_pk!=='string'||!/^[1-9][0-9]{0,17}$/.test(d.pedido_pk)))falhar(400,'Pedido inválido.');
    const painel=await api(v2?'/rest/v1/rpc/bigmais_exp_producao_painel_v2':'/rest/v1/rpc/bigmais_exp_producao_painel_v1',secret,null,{p_auth_id:u.id,p_session_id:cl.session_id,p_filtros:d.op==='painel'?d.filtros:{},p_pedido_pk:d.op==='detalhe'?d.pedido_pk:null});
    if(painel?.homologacao!==true||painel.modo!==(d.op==='painel'?'PAINEL':'DETALHE'))falhar(409,'Consulta não confirmada.');
    return reply({ok:true,...painel});
   }
   if(d.op==='historico'){
    if(Object.keys(d).length!==1)falhar(400,'Campos inesperados.');
    // A consulta oficial revalida sessão, permissão de importação e lojas autorizadas.
    const lotes=await api('/rest/v1/rpc/bigmais_exp_producao_historico_v2',secret,null,{p_auth_id:u.id,p_session_id:cl.session_id});
    if(!Array.isArray(lotes))falhar(409,'Histórico não confirmado.');
    return reply({ok:true,modo:'HISTORICO',lotes});
   }
   const real=inicial.piloto_real===true;
   if(!real)falhar(423,'Operação oficial não habilitada no banco.');
   if(real!==(pilotoReal===true))falhar(423,'Modo de importação indisponível. Atualize a página.');
   const permitidos=d.op==='previa'?['op','completo','rotas']:['op','completo','rotas','revisao','prova','confirmacao'];
   if(Object.keys(d).some(k=>!permitidos.includes(k)))falhar(400,'Campos inesperados.');
   if(d.op==='confirmar'&&!gravacao)falhar(423,'Gravação oficial ainda bloqueada.');
   const a=csvBytes(d.completo),b=csvBytes(d.rotas);
   if(a.byteLength+b.byteLength>MAX_RAW)falhar(413,'Os dois arquivos juntos devem ter até 10 MiB.');
   const [ha,hb]=await Promise.all([sha(a),sha(b)]);
   if(ha===hb)falhar(400,'Selecione dois relatórios diferentes.');
   const ficticio=paresHomologacao.has(ha+':'+hb);
   const homologacao=real?!ficticio:ficticio;
   if(d.op==='confirmar'&&!homologacao)falhar(423,real?'Lote fictício não permitido na operação oficial.':'Somente os arquivos fictícios de homologação podem ser gravados.');
   let norm;
   try{const dec=new TextDecoder('utf-8',{fatal:true});norm=normalizar(dec.decode(a),dec.decode(b),v2||real?inicial.lojas:undefined,real,undefined,real,inicial.status_elegiveis);}
   catch(e){const m=e instanceof Error?e.message:'';falhar(400,/^(Completo|Rotas) — linha [0-9]+:/.test(m)||/^(Completo|Rotas):/.test(m)?m:'Arquivos inválidos. Confira o formato UTF-8 e os relatórios.');}
   if(!norm?.resumo||!Array.isArray(norm.pedidos)||norm.pedidos.length<1||norm.pedidos.length>2000||norm.resumo.itens>50000||norm.pedidos.some(p=>!Array.isArray(p.itens)||p.itens.length<1||p.itens.length>1000))falhar(400,'Limites da importação excedidos.');
   escopo(inicial,norm.pedidos);
   if(real&&norm.pedidos.some(x=>{const id=x.pedido.pedido_id;return id==='999999999001'||id==='999999999002'||(typeof id==='string'&&id.length===12&&id>='999999990001'&&id<='999999990096');}))falhar(423,'O lote contém identificadores reservados à massa fictícia.');
   const final=await ctx();escopo(final,norm.pedidos);
   if((final.piloto_real===true)!==real)falhar(409,'Modo de importação alterado. Valide novamente.');
   if(d.op==='previa'){
    if(inicial.revisao!==final.revisao||JSON.stringify(inicial.lojas)!==JSON.stringify(final.lojas))falhar(409,'O contexto mudou. Valide os arquivos novamente.');
    const exp=Math.floor(now()/1000)+TTL;
    const sig=hex(new Uint8Array(await cryptoImpl.subtle.sign('HMAC',await hmac(secret),material(u.id,cl.session_id,final.revisao,ha,hb,exp,v2,real))));
    return reply({ok:true,modo:'PREVIA_SERVIDOR',gravacao_liberada:gravacao&&homologacao,homologacao,piloto_real:real,revisao:final.revisao,hash_completo:ha,hash_rotas:hb,prova:exp+'.'+sig,expira_em:exp,resumo:norm.resumo});
   }
   if(d.confirmacao!=='EXP'||typeof d.revisao!=='string'||!REV.test(d.revisao)||typeof d.prova!=='string'||!/^[0-9]{1,12}\.[0-9a-f]{64}$/.test(d.prova))falhar(400,'Confirmação ou prévia inválida.');
   const [expStr,sig]=d.prova.split('.'),exp=Number(expStr),agora=Math.floor(now()/1000);
   if(exp<=agora||exp>agora+TTL||!HASH.test(sig)||!await cryptoImpl.subtle.verify('HMAC',await hmac(secret),unhex(sig),material(u.id,cl.session_id,d.revisao,ha,hb,exp,v2,real)))falhar(409,'Prévia inválida ou vencida. Valide os mesmos arquivos novamente.');
   // O banco revalida a sessão, o operador, as lojas e a revisão sob bloqueio.
   // Se houver timeout, não afirmar que o lote falhou: reenvio idêntico é idempotente.
   let r;try{const args={p_auth_id:u.id,p_session_id:cl.session_id,p_hash_completo:ha,p_hash_rotas:hb,p_revisao:d.revisao,p_lote:norm.pedidos};r=real?await api('/rest/v1/rpc/bigmais_exp_atualizar_base_pedidos_v1',secret,null,{...args,p_origem:'PRODUCAO'},60000):await api(v2?'/rest/v1/rpc/bigmais_exp_producao_homologar_v2':'/rest/v1/rpc/bigmais_exp_producao_homologar_v1',secret,null,{...args,p_confirmacao:'EXP'},60000);}
   catch{falhar(409,'Gravação não confirmada. Confira a revisão e reenvie os mesmos arquivos; não crie outro lote.');}
   if(!r||typeof r.reenvio!=='boolean'||r.importacao_id===null||r.importacao_id===undefined||(real&&r.piloto_real!==true))falhar(409,'Gravação não confirmada. Confira a importação.');
   return reply({ok:true,modo:'CONCLUIDA',resultado:real?{...r,ignorados:norm.resumo.ignorados||0}:r});
  }catch(e){return e instanceof Falha?reply({ok:false,mensagem:e.message},e.status):reply({ok:false,mensagem:'Não foi possível concluir a operação.'},500);}
 };
}
