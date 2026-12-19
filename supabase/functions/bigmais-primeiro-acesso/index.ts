// Cadastro e primeiro acesso: código de uso único, autenticação e senha nativas.
const base='https://vhjmucuhtgljqskxuhim.supabase.co';
const origins=new Set(['https://bigmaisemcasa.github.io','https://paixa-o.github.io','https://portalbigmaisemcasa.com.br']);
const previewOrigin='http://127.0.0.1:8765';
const previewCallback=previewOrigin+'/recuperar-senha.html';
const previewEnabled=Deno.env.get('BIGMAIS_HOMOLOGACAO_URL')===previewCallback;
if(previewEnabled)origins.add(previewOrigin);
const callbacks=new Set(['https://bigmaisemcasa.github.io/portal-bigmaisemcasa/recuperar-senha.html','https://paixa-o.github.io/portal-bigmaisemcasa/recuperar-senha.html','https://portalbigmaisemcasa.com.br/recuperar-senha.html']);
if(previewEnabled)callbacks.add(previewCallback);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const loginRe=/^[a-z0-9][a-z0-9._@-]{0,119}$/;
const str=(x:unknown)=>typeof x==='string'?x:'';
const gen=()=>crypto.randomUUID().replaceAll('-','');
const sha=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
function key(name:string,prefix:string){
 const v=JSON.parse(Deno.env.get(name)||'{}').default;
 if(typeof v!=='string'||!v.startsWith(prefix))throw Error();
 return v;
}
async function api(path:string,k:string,t:string|null,body?:unknown){
 const headers:Record<string,string>={apikey:k,Accept:'application/json'};
 if(t)headers.Authorization='Bearer '+t;
 if(path.startsWith('/rest/')){headers['Content-Profile']='public';headers['Accept-Profile']='public';}
 if(body!==undefined)headers['Content-Type']='application/json';
 const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error();
 return r.json();
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
 if(origins.has(origin))headers['Access-Control-Allow-Origin']=origin;
 const reply=(d:unknown,status=200)=>new Response(JSON.stringify(d),{status,headers});
 if(origin&&!origins.has(origin))return reply({ok:false},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({ok:false},405);
 let etapa='validacao';
 try{
  if(Deno.env.get('SUPABASE_URL')!==base)throw Error();
  const pub=key('SUPABASE_PUBLISHABLE_KEYS','sb_publishable_'),secret=key('SUPABASE_SECRET_KEYS','sb_secret_');
  if(req.headers.get('apikey')!==pub)throw Error();
  if(Number(req.headers.get('content-length')||0)>16384)return reply({ok:false},413);
  const raw=await req.text();if(raw.length>16384)return reply({ok:false},413);
  const b=JSON.parse(raw),d=b?.dados;
  if(!d||typeof d!=='object'||Array.isArray(d))throw Error();
  const rpc=(n:string,args:unknown,t:string|null=null)=>api('/rest/v1/rpc/'+n,t?pub:secret,t,args);
  if(b.op==='ativarFuncionarioExperimental'){
   const login=str(d.login).trim().toLowerCase(),codigo=str(d.codigo).trim().toLowerCase(),redirect=previewEnabled&&origin===previewOrigin?previewCallback:origin==='https://portalbigmaisemcasa.com.br'?'https://portalbigmaisemcasa.com.br/recuperar-senha.html':(Deno.env.get('BIGMAIS_RECUPERACAO_URL')||'');
   if(!loginRe.test(login)||!/^[a-f0-9]{32}$/.test(codigo)||!callbacks.has(redirect))throw Error();
   const a=await rpc('bigmais_exp_ativacao50',{p_login:login,p_codigo:codigo,p_fase:'verificar',p_uid:null});
   if(!uuid.test(a?.auth_id??''))throw Error();
   const v=await api('/auth/v1/admin/users/'+a.auth_id,secret,null);
   const user=v?.user??v;
   if(user?.id!==a.auth_id||!/^exp-[a-f0-9]{32}@example\.com$/.test(user.email??''))throw Error();
   const consumed=await rpc('bigmais_exp_ativacao50',{p_login:login,p_codigo:codigo,p_fase:'consumir',p_uid:a.auth_id});
   if(consumed?.auth_id!==a.auth_id)throw Error();
   etapa='ativacao';
   const out=await api('/auth/v1/admin/generate_link?redirect_to='+encodeURIComponent(redirect),secret,null,{type:'recovery',email:user.email});
   if((out?.id||out?.user?.id)!==a.auth_id||typeof out?.action_link!=='string')throw Error();
   const link=new URL(out.action_link);
   if(link.origin!==base||link.pathname!=='/auth/v1/verify'||link.searchParams.get('type')!=='recovery'||link.searchParams.get('redirect_to')!==redirect||!link.searchParams.get('token')||link.username||link.password||link.hash)throw Error();
   return reply({ok:true,link:link.href});
  }
  const h=req.headers.get('authorization')||'';
  if(h.length>12007||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(h))throw Error();
  const t=h.slice(7),u=await api('/auth/v1/user',pub,t);
  if(!uuid.test(u?.id??''))throw Error();
  if(b.op==='reemitirAtivacaoExperimental'){
   if(!uuid.test(d.auth_id??''))throw Error();
   const codigo=gen();
   if(await rpc('bigmais_exp_reemitir_ativacao50',{p_auth_id:d.auth_id,p_codigo_hash:await sha(codigo)},t)!==true)throw Error();
   return reply({ok:true,codigo,expiraHoras:48});
  }
  if(b.op!=='criarUsuarioExperimental')throw Error();
  if(Deno.env.get('BIGMAIS_CADASTRO_INTEGRADO_ATIVO')==='sim'){
  const tipo=d.tipo,chapa=str(d.chapa).trim().toUpperCase();
  if(!['nenhum','individual','operacional'].includes(tipo)||!Array.isArray(d.lojas)||!d.lojas.length||d.lojas.length>100||d.lojas.some((x:unknown)=>typeof x!=='string')||!Array.isArray(d.acoes)||d.acoes.length>57||d.acoes.some((x:unknown)=>typeof x!=='string'))throw Error();
  const l=tipo==='nenhum'?null:tipo==='individual'?chapa.toLowerCase():str(d.login).trim().toLowerCase();
  const identidade608=Object.hasOwn(d,'nome_exibicao');
  const integrado=d.cadastro_integrado===true;
  if(integrado&&(!identidade608||typeof d.separador!=='boolean'||(d.modelo_id!==null&&!uuid.test(d.modelo_id??''))||(d.revisao_modelo!==null&&!uuid.test(d.revisao_modelo??''))||(d.modelo_id===null)!==(d.revisao_modelo===null)))throw Error();
  if(identidade608&&typeof d.nome_exibicao!=='string')throw Error();
  const args={...(identidade608?{p_nome_exibicao:str(d.nome_exibicao).trim()}:{}),p_login:l,p_nome:str(d.nome).trim(),p_tipo:tipo,p_acoes:tipo==='operacional'?d.acoes:[],p_chapa:chapa,p_cpf:str(d.cpf),p_telefone:str(d.telefone),p_cargo:str(d.cargo).trim(),p_lojas:d.lojas,p_motorista:str(d.motorista),p_ajudante:str(d.ajudante),p_existente:d.existente||null,p_revisao:d.revisao||null};
  if(await rpc(identidade608?'bigmais_exp_preparar_funcionario608':'bigmais_exp_preparar_funcionario50',args,t)!==true)throw Error();
  let uid=null,codigo=null;
  etapa='cadastro';
  if(tipo!=='nenhum'){
   codigo=gen();
   const a=await api('/auth/v1/admin/users',secret,null,{email:'exp-'+gen()+'@example.com',password:gen()+gen(),email_confirm:true,app_metadata:{bigmais_exp_login:l}});
   uid=a?.id||a?.user?.id;
   if(!uuid.test(uid??''))throw Error();
  }
  const r=await rpc(integrado?'bigmais_exp_criar_funcionario_dev21':identidade608?'bigmais_exp_criar_funcionario608':'bigmais_exp_criar_funcionario50',{...args,p_auth_id:uid,p_codigo_hash:codigo?await sha(codigo):null,...(integrado?{p_modelo_id:d.modelo_id,p_revisao_modelo:d.revisao_modelo,p_separador:d.separador}:{})},t);
  if(r?.sucesso!==true||typeof r.id!=='string'||r.auth_id!==uid)throw Error();
  if(integrado&&(r.cadastro_integrado!==true||r.modelo_id!==d.modelo_id||r.separador_habilitado!==d.separador))throw Error();
  return reply({ok:true,login:l,codigo,expiraHoras:48,id:r.id,...(integrado?{cadastro_integrado:true,modelo_id:r.modelo_id,separador_habilitado:r.separador_habilitado}:{})});
  }
  if(Object.hasOwn(d,'nome_exibicao')||d.cadastro_integrado===true||Array.isArray(d.acoes)&&d.acoes.length>31)throw Error();
  const tipo=d.tipo,chapa=str(d.chapa).trim().toUpperCase();
  if(!['nenhum','individual','operacional'].includes(tipo)||!Array.isArray(d.lojas)||!d.lojas.length||d.lojas.length>100||d.lojas.some((x:unknown)=>typeof x!=='string')||!Array.isArray(d.acoes)||d.acoes.length>31||d.acoes.some((x:unknown)=>typeof x!=='string'))throw Error();
  const l=tipo==='nenhum'?null:tipo==='individual'?chapa.toLowerCase():str(d.login).trim().toLowerCase();
  const args={p_login:l,p_nome:str(d.nome).trim(),p_tipo:tipo,p_acoes:tipo==='operacional'?d.acoes:[],p_chapa:chapa,p_cpf:str(d.cpf),p_telefone:str(d.telefone),p_cargo:str(d.cargo).trim(),p_lojas:d.lojas,p_motorista:str(d.motorista),p_ajudante:str(d.ajudante),p_existente:d.existente||null,p_revisao:d.revisao||null};
  if(await rpc('bigmais_exp_preparar_funcionario50',args,t)!==true)throw Error();
  let uid=null,codigo=null;
  etapa='cadastro';
  if(tipo!=='nenhum'){
   codigo=gen();
   const a=await api('/auth/v1/admin/users',secret,null,{email:'exp-'+gen()+'@example.com',password:gen()+gen(),email_confirm:true,app_metadata:{bigmais_exp_login:l}});
   uid=a?.id||a?.user?.id;
   if(!uuid.test(uid??''))throw Error();
  }
  const r=await rpc('bigmais_exp_criar_funcionario50',{...args,p_auth_id:uid,p_codigo_hash:codigo?await sha(codigo):null},t);
  if(r?.sucesso!==true||typeof r.id!=='string'||r.auth_id!==uid)throw Error();
  return reply({ok:true,login:l,codigo,expiraHoras:48,id:r.id});
 }catch{
  return reply({ok:false,mensagem:etapa==='ativacao'?'Código consumido, mas o link não foi confirmado. Solicite recuperação ao responsável.':etapa==='cadastro'?'Cadastro não confirmado. Confira funcionários e contas antes de repetir.':'Operação não autorizada ou dados não confirmados.'},etapa==='validacao'?403:502);
 }
});