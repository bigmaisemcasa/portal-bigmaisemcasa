// Produção: comprovantes no Drive, sem gravação de PDF no Supabase.
const enc=new TextEncoder();
const hex=(b:Uint8Array)=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const eq=(a:string,b:string)=>{if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;};
const sha=async(b:Uint8Array)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',b)));
const protoRe=/^EST-[0-9]{6}-[0-9]{4,9}$/;
const idRe=/^[A-Za-z0-9_-]{10,200}$/;
const shaRe=/^[a-f0-9]{64}$/;
const uuidRe=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const revRe=/^[a-f0-9]{32}$/;
const origins=new Set(['https://bigmaisemcasa.github.io','https://paixa-o.github.io','https://portalbigmaisemcasa.com.br']);
const previewOrigin='http://127.0.0.1:8765';
const previewCallback=previewOrigin+'/recuperar-senha.html';
const previewEnabled=Deno.env.get('BIGMAIS_HOMOLOGACAO_URL')===previewCallback;
if(previewEnabled)origins.add(previewOrigin);
const MAX=10485760;
function envKey(name:string,prefix:string){
 const obj=JSON.parse(Deno.env.get(name)||'{}');
 const v=obj.default;
 if(typeof v!=='string'||!v.startsWith(prefix))throw Error('Configuração indisponível.');
 return v;
}
async function api(path:string,key:string,token:string|null,body?:unknown){
 const headers:Record<string,string>={apikey:key,Accept:'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 if(path.startsWith('/rest/')){headers['Content-Profile']='public';headers['Accept-Profile']='public';}
 if(body!==undefined)headers['Content-Type']='application/json';
 const r=await fetch(Deno.env.get('SUPABASE_URL')+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Operação não autorizada ou não confirmada.');
 return await r.json();
}
function pdfBytes(s:unknown){
 if(typeof s!=='string'||s.length>13981016||s.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('PDF inválido.');
 const b=Uint8Array.from(atob(s),x=>x.charCodeAt(0));
 if(b.length<16||b.length>MAX||!/^%PDF-[12]\.[0-9]/.test(new TextDecoder().decode(b.slice(0,8)))||!/%%EOF[\x00\t\n\f\r ]*$/.test(new TextDecoder().decode(b.slice(-2048))))throw Error('PDF inválido.');
 return b;
}
function validMeta(m:any,nome:string,sha256:string,tamanho:number){
 return m?.ok===true&&m.nome===nome&&typeof m.id==='string'&&idRe.test(m.id)&&m.sha256===sha256&&m.tamanho===tamanho;
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
 if(origins.has(origin))headers['Access-Control-Allow-Origin']=origin;
 const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return reply({ok:false},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({ok:false},405);
 let etapa='sessao';
 try{
  const h=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(h)||h.length>12007)return reply({ok:false,mensagem:'Sessão inválida.'},401);
  const t=h.slice(7),pub=envKey('SUPABASE_PUBLISHABLE_KEYS','sb_publishable_'),admin=envKey('SUPABASE_SECRET_KEYS','sb_secret_');
  const u=await api('/auth/v1/user',pub,t);
  if(!uuidRe.test(u?.id??''))return reply({ok:false,mensagem:'Sessão inválida.'},401);
  etapa='dados';
  if(Number(req.headers.get('content-length')||0)>14000000)return reply({ok:false,mensagem:'Requisição muito grande.'},413);
  const raw=await req.text();if(raw.length>14000000)return reply({ok:false,mensagem:'Requisição muito grande.'},413);
  const b=JSON.parse(raw),d=b?.dados;
  if(!d||typeof d!=='object'||Array.isArray(d)||!['concluirPortalExperimental','baixarPortalExperimental'].includes(b.op)||!protoRe.test(d.protocolo??''))return reply({ok:false,mensagem:'Dados inválidos.'},400);
  const p=d.protocolo,nome=p+'.pdf';
  const rpc=(name:string,args:unknown,asUser=false)=>api('/rest/v1/rpc/'+name,asUser?pub:admin,asUser?t:null,args);
  etapa='autorizacao';
  let prep:any,m:any,bytes:Uint8Array|undefined,hash:string|undefined;
  if(b.op==='concluirPortalExperimental'){
   if(d.confirmacao!=='PROD'||!revRe.test(d.revisao??''))return reply({ok:false,mensagem:'Confira a revisão e a confirmação de produção.'},400);
   prep=await rpc('bigmais_exp_preparar_comprovante',{p_protocolo:p},true);
   if(prep?.protocolo!==p||prep.status!=='Aguardando Financeiro'||prep.revisao!==d.revisao)throw Error();
   etapa='validacao_pdf';bytes=pdfBytes(d.pdf);hash=await sha(bytes);
  }else{
   m=await rpc('bigmais_exp_ler_comprovante_servidor',{p_auth_id:u.id,p_protocolo:p});
   if(m?.protocolo!==p||m.nome!==nome||!idRe.test(m.driveId??'')||!shaRe.test(m.sha256??'')||!Number.isInteger(m.tamanhoBytes)||m.tamanhoBytes<16||m.tamanhoBytes>MAX)throw Error();
  }
  etapa='drive';
  const secret=Deno.env.get('BIGMAIS_DRIVE_SECRET')||'';
  const url=new URL(Deno.env.get('BIGMAIS_DRIVE_URL')||'');
  if(!/^[a-f0-9]{64}$/.test(secret)||url.origin!=='https://script.google.com'||!/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname)||url.search||url.hash||url.username||url.password)throw Error();
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const hmac=async(s:string)=>hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(s))));
  async function drive(op:Record<string,unknown>){
   const nonce=crypto.randomUUID().replaceAll('-',''),ts=Date.now(),payload=JSON.stringify(op);
   const sig=await hmac('v1\n'+ts+'\n'+nonce+'\n'+payload);
   const signal=AbortSignal.timeout(45000);
   let r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({v:1,ts,nonce,payload,sig}),redirect:'manual',signal});
   if([301,302,303].includes(r.status)){
    const loc=r.headers.get('location');if(!loc)throw Error();
    const u=new URL(loc,url);if(u.origin!=='https://script.googleusercontent.com'||u.username||u.password)throw Error();
    r=await fetch(u,{method:'GET',redirect:'error',signal});
   }
   if(!r.ok)throw Error();
   const raw=await r.text();if(raw.length>14050000)throw Error();
   const out=JSON.parse(raw);
   if(out.v!==1||out.nonce!==nonce||typeof out.payload!=='string'||typeof out.sig!=='string'||!/^[a-f0-9]{64}$/.test(out.sig)||!eq(await hmac('v1-response\n'+nonce+'\n'+out.payload),out.sig))throw Error();
   const data=JSON.parse(out.payload);
   if(data?.ok!==true)throw Error();
   return data;
  }
  if(b.op==='concluirPortalExperimental'&&bytes&&hash){
   const meta={protocolo:p,sha256:hash,tamanho:bytes.length};
   const saved=await drive({op:'save',...meta,pdf:d.pdf});
   if(!validMeta(saved,nome,hash,bytes.length))throw Error();
   const loaded=await drive({op:'load',...meta,id:saved.id});
   if(!validMeta(loaded,nome,hash,bytes.length)||loaded.id!==saved.id)throw Error();
   const got=pdfBytes(loaded.pdf);
   if(got.length!==bytes.length||!eq(await sha(got),hash))throw Error();
   etapa='conclusao';
   const r=await rpc('bigmais_exp_concluir_estorno_servidor',{p_auth_id:u.id,p_protocolo:p,p_revisao:prep.revisao,p_drive_id:saved.id,p_nome:nome,p_tamanho:bytes.length,p_sha256:hash});
   if(r?.sucesso!==true||r.protocolo!==p||r.status!=='Concluída')throw Error();
   return reply({ok:true,protocolo:p,nome});
  }
  if(b.op==='baixarPortalExperimental'){
   const loaded=await drive({op:'load',protocolo:p,sha256:m.sha256,tamanho:m.tamanhoBytes,id:m.driveId});
   if(!validMeta(loaded,nome,m.sha256,m.tamanhoBytes)||loaded.id!==m.driveId)throw Error();
   const got=pdfBytes(loaded.pdf);
   if(got.length!==m.tamanhoBytes||!eq(await sha(got),m.sha256))throw Error();
   return reply({ok:true,protocolo:p,nome,bytes:got.length,pdf:loaded.pdf,mensagem:'Solicitação '+p+' concluída.'});
  }
  return reply({ok:false},400);
 }catch{
  const mensagens:Record<string,string>={sessao:'Sessão inválida ou indisponível.',dados:'Dados inválidos.',autorizacao:'Operação não autorizada ou estorno indisponível.',validacao_pdf:'PDF inválido.',drive:'Arquivo não confirmado no Drive. Confira antes de repetir.',conclusao:'Conclusão não confirmada. Consulte o status antes de repetir.'};
  return reply({ok:false,mensagem:mensagens[etapa]||'Operação não confirmada.'},etapa==='sessao'?401:etapa==='autorizacao'?403:etapa==='dados'||etapa==='validacao_pdf'?400:502);
 }
});