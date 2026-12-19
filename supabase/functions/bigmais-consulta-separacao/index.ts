const origins=new Set(['https://bigmaisemcasa.github.io','https://paixa-o.github.io','https://portalbigmaisemcasa.com.br']);
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 const headers:Record<string,string>={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type'};
 if(origins.has(origin)) headers['Access-Control-Allow-Origin']=origin;
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(origin&&!origins.has(origin))return reply({erro:'entrada'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({erro:'metodo'},405);
 try{
 const reader=req.body?.getReader();if(!reader)return reply({erro:'entrada'},400);
 let size=0,raw='';const decoder=new TextDecoder();
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>256){await reader.cancel();return reply({erro:'entrada'},400);}raw+=decoder.decode(value,{stream:true});}
 raw+=decoder.decode();let b;try{b=JSON.parse(raw);}catch{return reply({erro:'entrada'},400);}
 if(!b||typeof b.pedido!=='string'||!/^[0-9]{4,20}$/.test(b.pedido)||Object.keys(b).length!==1)return reply({erro:'entrada'},400);
 const ip=(req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'desconhecida').slice(0,128);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ip))),x=>x.toString(16).padStart(2,'0')).join('');
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(url!=='https://vhjmucuhtgljqskxuhim.supabase.co'||!key)return reply({erro:'indisponivel'},503);
 const r=await fetch(url+'/rest/v1/rpc/bigmais_consultar_separacao_v1',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_pedido:b.pedido,p_origem:hash}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!r.ok)return reply({erro:'indisponivel'},503);
 const d=await r.json();if(d?.erro)return reply({erro:d.erro},d.erro==='limite'?429:d.erro==='entrada'?400:404);
 if(!Array.isArray(d?.itens))return reply({erro:'indisponivel'},503);
 return reply(d);
 }catch{return reply({erro:'indisponivel'},503);}
});