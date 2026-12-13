// Ponte de produção. Sem segredo configurado, todas as chamadas são recusadas.
const SECRET = Deno.env.get("AGENDA_SYNC_SECRET") || "";
const URL = Deno.env.get("SUPABASE_URL") || "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const reply = (body: unknown, status=200) => new Response(JSON.stringify(body), {status,headers:{"content-type":"application/json","cache-control":"no-store"}});
async function equal(a:string,b:string) {
  const enc=new TextEncoder();
  const [x,y]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(a)),crypto.subtle.digest("SHA-256",enc.encode(b))]);
  const u=new Uint8Array(x),v=new Uint8Array(y);let diff=0;for(let i=0;i<u.length;i++)diff|=u[i]^v[i];return diff===0;
}
async function rpc(name:string,body:unknown){
  const r=await fetch(URL+"/rest/v1/rpc/"+name,{method:"POST",headers:{"apikey":KEY,"Authorization":"Bearer "+KEY,"Content-Type":"application/json"},body:JSON.stringify(body)});
  if(!r.ok)throw Error("RPC "+r.status);
  return await r.json();
}
Deno.serve(async req=>{
  if(SECRET.length<40||!URL||!KEY)return reply({erro:"Integração não configurada"},503);
  if(!await equal(req.headers.get("x-agenda-sync")||"",SECRET))return reply({erro:"Não autorizado"},401);
  try{
    if(req.method==="GET")return reply({remetentes:await rpc("bigmais_exp_agenda_externa_remetentes_sync_v1",{})});
    if(req.method!=="POST")return reply({erro:"Método inválido"},405);
    const reader=req.body?.getReader();if(!reader)return reply({erro:"Corpo obrigatório"},400);
    let size=0;const chunks:Uint8Array[]=[];
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>500000){await reader.cancel();return reply({erro:"Lote grande demais"},413);}chunks.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
    const body=JSON.parse(new TextDecoder().decode(bytes));
    if(body?.completo!==true||body?.agenda!=="bigmaisecommerce@gmail.com"||!Array.isArray(body.eventos)||body.eventos.length>500)return reply({erro:"Lote inválido"},400);
    return reply(await rpc("bigmais_exp_agenda_externa_snapshot_v1",{p_eventos:body.eventos}));
  }catch(_){return reply({erro:"Operação não concluída"},500);}
});