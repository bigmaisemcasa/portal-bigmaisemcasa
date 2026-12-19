// Login de produção. A senha é validada exclusivamente pelo Supabase Auth.
// O identificador do usuário vem do vínculo cadastral, nunca do navegador.
const origins=new Set(['https://bigmaisemcasa.github.io','https://paixa-o.github.io','https://portalbigmaisemcasa.com.br']);
const previewOrigin='http://127.0.0.1:8765';
const previewCallback=previewOrigin+'/recuperar-senha.html';
const previewEnabled=Deno.env.get('BIGMAIS_HOMOLOGACAO_URL')===previewCallback;
if(previewEnabled)origins.add(previewOrigin);
const enc=new TextEncoder();
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const jwt=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
function refreshValido(v:unknown):v is string{
 return typeof v==='string'&&v.length>=8&&v.length<=2048&&!/\s/.test(v);
}
function key(name:string,prefix:string){
 const v=JSON.parse(Deno.env.get(name)||'{}').default;
 if(typeof v!=='string'||!v.startsWith(prefix))throw Error('config');
 return v;
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
 if(origins.has(origin))headers['Access-Control-Allow-Origin']=origin;
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(origin&&!origins.has(origin))return reply({ok:false},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({ok:false},405);
 const denied=()=>reply({ok:false,mensagem:'Não foi possível entrar. Confira usuário e senha.'},401);
 try{
  const pub=key('SUPABASE_PUBLISHABLE_KEYS','sb_publishable_');
  const secret=key('SUPABASE_SECRET_KEYS','sb_secret_');
  const base=Deno.env.get('SUPABASE_URL')||'';
  if(base!=='https://vhjmucuhtgljqskxuhim.supabase.co')throw Error('config');
  if(req.headers.get('apikey')!==pub)return denied();
  if(Number(req.headers.get('content-length')||0)>4096)return reply({ok:false},413);
  const raw=await req.text();if(raw.length>4096)return reply({ok:false},413);
  const b=JSON.parse(raw),d=b?.dados;
  if(!d||typeof d!=='object'||Array.isArray(d))return denied();
  // Renovação por token rotativo, sem senha e sem confiar na identidade informada pelo navegador.
  if(b?.op==='renovarSessaoPortal'){
   const login=typeof d.login==='string'?d.login.trim().toLowerCase():'';
   const negado=()=>reply({ok:false,mensagem:'Acesso ou sessão indisponível. Entre novamente.'},401);
   if(!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(login)||!['interno','entregador'].includes(d.tipo)||!refreshValido(d.refresh_token))return negado();
   const resolver=async()=>{
    const res=await fetch(base+'/rest/v1/rpc/bigmais_exp_resolver_login_servidor',{method:'POST',headers:{apikey:secret,'Content-Type':'application/json','Content-Profile':'public','Accept-Profile':'public'},body:JSON.stringify({p_login:login}),redirect:'error',signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw Error('resolver');
    return res.json();
   };
   const id=await resolver();
   if(!id||id.tipo!==d.tipo||!uuid.test(id.auth_id??''))return negado();
   const auth=await fetch(base+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:pub,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:d.refresh_token}),redirect:'error',signal:AbortSignal.timeout(12000)});
   if(auth.status===429)return reply({ok:false,mensagem:'Limite temporário. Tente novamente mais tarde.'},429);
   if(auth.status>=500)throw Error('auth');
   if(!auth.ok)return negado();
   const session=await auth.json();
   if(session?.user?.id!==id.auth_id||typeof session?.access_token!=='string'||!jwt.test(session.access_token)||!refreshValido(session.refresh_token)||!Number.isFinite(session.expires_in)||session.expires_in<=0)return negado();
   // Revalidação do vínculo depois da autenticação. Nunca retorna tokens para um acesso revogado.
   const atual=await resolver();
   if(!atual||atual.auth_id!==id.auth_id||atual.tipo!==id.tipo)return negado();
   return reply({ok:true,login,tipo:id.tipo,access_token:session.access_token,refresh_token:session.refresh_token,expires_in:session.expires_in});
  }
  if(b?.op!=='entrarUsuarioExperimental')return denied();
  const login=typeof d.login==='string'?d.login.trim().toLowerCase():'';
  const senha=d.senha;
  if(!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(login)||typeof senha!=='string'||senha.length<6||enc.encode(senha).length>256)return denied();
  const resolved=await fetch(base+'/rest/v1/rpc/bigmais_exp_resolver_login_servidor',{method:'POST',headers:{apikey:secret,'Content-Type':'application/json','Content-Profile':'public','Accept-Profile':'public'},body:JSON.stringify({p_login:login}),redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!resolved.ok)throw Error('resolver');
  const id=await resolved.json();
  const valid=id&&['interno','entregador'].includes(id.tipo)&&uuid.test(id.auth_id??'')&&typeof id.email==='string'&&( /^[^\s]+@example\.com$/i.test(id.email)||(login==='admin'&&id.tipo==='interno'&&id.email.toLowerCase()==='bigmaisecommerce@gmail.com'));
  const auth=await fetch(base+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:pub,'Content-Type':'application/json'},body:JSON.stringify({email:valid?id.email:'invalid-login-portal@example.invalid',password:senha}),redirect:'error',signal:AbortSignal.timeout(12000)});
  if(auth.status===429)return reply({ok:false,mensagem:'Limite temporário de tentativas. Aguarde antes de tentar novamente.'},429);
  if(!auth.ok)return denied();
  const session=await auth.json();
  if(!valid||session?.user?.id!==id.auth_id||typeof session?.access_token!=='string'||!jwt.test(session.access_token)||!Number.isFinite(session.expires_in)||session.expires_in<=0)return denied();
  return reply({ok:true,login,tipo:id.tipo,access_token:session.access_token,expires_in:session.expires_in,publishable:pub,...(d.renovacao===true&&refreshValido(session.refresh_token)?{refresh_token:session.refresh_token}:{})});
 }catch{return reply({ok:false,mensagem:'Não foi possível entrar. Confira usuário e senha ou tente mais tarde.'},503);}
});