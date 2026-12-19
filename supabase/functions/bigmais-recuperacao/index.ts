// Recuperação nativa de contas operacionais. Não recebe nem altera senhas.
const base='https://vhjmucuhtgljqskxuhim.supabase.co';
const origins=new Set(['https://bigmaisemcasa.github.io','https://paixa-o.github.io','https://portalbigmaisemcasa.com.br']);
const previewOrigin='http://127.0.0.1:8765';
const previewCallback=previewOrigin+'/recuperar-senha.html';
const previewEnabled=Deno.env.get('BIGMAIS_HOMOLOGACAO_URL')===previewCallback;
if(previewEnabled)origins.add(previewOrigin);
const allowedCallbacks=new Set(['https://bigmaisemcasa.github.io/portal-bigmaisemcasa/recuperar-senha.html','https://paixa-o.github.io/portal-bigmaisemcasa/recuperar-senha.html','https://portalbigmaisemcasa.com.br/recuperar-senha.html']);
if(previewEnabled)allowedCallbacks.add(previewCallback);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const loginRe=/^[a-z0-9][a-z0-9._@-]{0,119}$/;
const jwt=/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
function key(name:string,prefix:string){
 const v=JSON.parse(Deno.env.get(name)||'{}').default;
 if(typeof v!=='string'||!v.startsWith(prefix))throw Error();
 return v;
}
async function api(path:string,k:string,token:string|null,body?:unknown){
 const headers:Record<string,string>={apikey:k,Accept:'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 if(path.startsWith('/rest/')){headers['Content-Profile']='public';headers['Accept-Profile']='public';}
 if(body!==undefined)headers['Content-Type']='application/json';
 const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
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
 const denied=()=>reply({ok:false,mensagem:'Operação não autorizada ou não confirmada.'},403);
 try{
  if(Deno.env.get('SUPABASE_URL')!==base)throw Error();
  const pub=key('SUPABASE_PUBLISHABLE_KEYS','sb_publishable_');
  const admin=key('SUPABASE_SECRET_KEYS','sb_secret_');
  if(req.headers.get('apikey')!==pub)return denied();
  if(Number(req.headers.get('content-length')||0)>4096)return reply({ok:false},413);
  const raw=await req.text();if(raw.length>4096)return reply({ok:false},413);
  const b=JSON.parse(raw),d=b?.dados;
  if(!d||typeof d!=='object'||Array.isArray(d))return denied();
  const rpc=(n:string,args:unknown)=>api('/rest/v1/rpc/'+n,admin,null,args);
  if(b.op==='solicitarRedefinicaoDev819'){
   const l=typeof d.login==='string'?d.login.trim().toLowerCase():'';
   if(!loginRe.test(l))return reply({ok:true});
   if(await rpc('bigmais_exp_solicitar_reset_dev819',{p_login:l})!==true)throw Error();
   return reply({ok:true});
  }
  if(!['listarRedefinicoesDev819','encerrarRedefinicaoDev819','emitirLinkRecuperacaoNativo819'].includes(b.op))return denied();
  const h=req.headers.get('authorization')||'';
  if(h.length>12007||!jwt.test(h))return denied();
  const u=await api('/auth/v1/user',pub,h.slice(7));
  if(!uuid.test(u?.id??''))return denied();
  if(b.op==='listarRedefinicoesDev819'){
   const rows=await rpc('bigmais_exp_listar_reset_dev819',{p_ator:u.id});
   if(!Array.isArray(rows)||rows.length>100)throw Error();
   return reply({ok:true,solicitacoes:rows});
  }
  if(b.op==='encerrarRedefinicaoDev819'){
   if(typeof d.id!=='string'||!/^reset-dev819-[0-9a-f-]{36}$/.test(d.id)||!['Atendida','Recusada'].includes(d.status))return denied();
   if(await rpc('bigmais_exp_encerrar_reset_dev819',{p_ator:u.id,p_id:d.id,p_status:d.status})!==true)throw Error();
   return reply({ok:true});
  }
  if(!uuid.test(d.auth_id??'')||!/^[a-f0-9]{32}$/.test(d.revisao??''))return denied();
  const redirect=previewEnabled&&origin===previewOrigin?previewCallback:origin==='https://portalbigmaisemcasa.com.br'?'https://portalbigmaisemcasa.com.br/recuperar-senha.html':(Deno.env.get('BIGMAIS_RECUPERACAO_URL')||'');
  if(!allowedCallbacks.has(redirect))return reply({ok:false,mensagem:'Endereço de recuperação ainda não configurado.'},503);
  const target=await rpc('bigmais_exp_autorizar_link_nativo819',{p_ator:u.id,p_auth_id:d.auth_id,p_revisao:d.revisao});
  if(target?.auth_id!==d.auth_id||typeof target.login!=='string'||!loginRe.test(target.login)||!/^[^\s]+@example\.com$/i.test(target.email??''))return denied();
  const out=await api('/auth/v1/admin/generate_link?redirect_to='+encodeURIComponent(redirect),admin,null,{type:'recovery',email:target.email});
  if((out?.id||out?.user?.id)!==target.auth_id||typeof out?.action_link!=='string')throw Error();
  const link=new URL(out.action_link);
  if(link.origin!==base||link.pathname!=='/auth/v1/verify'||link.searchParams.get('type')!=='recovery'||link.searchParams.get('redirect_to')!==redirect||!link.searchParams.get('token')||link.username||link.password||link.hash)throw Error();
  return reply({ok:true,login:target.login,link:link.href});
 }catch{return reply({ok:false,mensagem:'Operação não autorizada ou não confirmada. Confira antes de repetir.'},403);}
});