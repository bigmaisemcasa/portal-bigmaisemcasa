// Endpoint público exclusivo. A chave administrativa fica somente no servidor.
const ORIGENS=new Set(['https://bigmaisemcasa.github.io','https://paixa-o.github.io','https://portalbigmaisemcasa.com.br']);
export function criarConsultaCliente({env,fetcher,cryptoImpl}){
return async (req)=>{
const origin=req.headers.get('origin')||'';
const headers = {'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type','Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
if(ORIGENS.has(origin))headers['Access-Control-Allow-Origin']=origin;
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(origin&&!ORIGENS.has(origin))return reply({erro:'nao_encontrado'},403);
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
  if(req.method!=='POST') return reply({erro:'metodo'},405);
  try {
    if(env('SUPABASE_URL')!=='https://vhjmucuhtgljqskxuhim.supabase.co'||env('BIGMAIS_CONSULTA_OFICIAL_ATIVA')!=='sim')return reply({erro:'indisponivel'},503);
    const reader=req.body?.getReader(); if(!reader) return reply({erro:'nao_encontrado'},404);
    let size=0, raw=''; const decoder=new TextDecoder();
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>512){await reader.cancel();return reply({erro:'entrada'},400);}raw+=decoder.decode(value,{stream:true});}
    raw+=decoder.decode();
    let body;try{body=JSON.parse(raw);}catch{return reply({erro:'entrada'},400);}
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>k!=='codigo'))return reply({erro:'entrada'},400);
    const entrada=typeof body.codigo==='string'?body.codigo.trim():'';
    const codigo=/^[0-9a-fA-F]{32}$/.test(entrada)?entrada.toLowerCase():entrada.toUpperCase();
    if(!/^[0-9a-f]{32}$/.test(codigo)&&!/^(DEV|TRC|EST)-[0-9]{6}-[0-9]{4,9}$/.test(codigo)) return reply({erro:'nao_encontrado'},404);
    const origem=(req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'desconhecida').slice(0,128);
    const hash=Array.from(new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',new TextEncoder().encode(origem))),b=>b.toString(16).padStart(2,'0')).join('');
    const key=env('SUPABASE_SERVICE_ROLE_KEY'), url=env('SUPABASE_URL');
    if(!key||!url)return reply({erro:'indisponivel'},503);
    const r=await fetcher(url+'/rest/v1/rpc/bigmais_exp_consultar_cliente',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_codigo:codigo,p_origem:hash}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!r.ok)return reply({erro:'indisponivel'},503);
    const data=await r.json();
    if(data?.erro)return reply({erro:data.erro==='limite'?'limite':'nao_encontrado'},data.erro==='limite'?429:404);
    if(!data||!['DEV','TRC','EST'].includes(data.tipo))return reply({erro:'indisponivel'},503);
    return reply(data);
  }catch{return reply({erro:'indisponivel'},503);}
};
}