// Consulta de Pendências — somente decisões, sem dados pessoais.
// Sem autenticação de usuário por projeto: API pública de consulta, limitada no banco.
const BASE = 'https://vhjmucuhtgljqskxuhim.supabase.co';
const ORIGEM = 'https://portalbigmaisemcasa.com.br';
const PEDIDO = /^[0-9]{4,20}$/;
export function criarHandler({env,fetcher,cryptoImpl}) {
  return async (req) => {
    const origin=req.headers.get('origin')||'';
    const headers={
      'Content-Type':'application/json; charset=utf-8',
      'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff',
      'Vary':'Origin',
      'Access-Control-Allow-Methods':'POST, OPTIONS',
      'Access-Control-Allow-Headers':'content-type'
    };
    if(origin===ORIGEM)headers['Access-Control-Allow-Origin']=origin;
    const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
    if(origin&&origin!==ORIGEM)return reply({erro:'entrada'},403);
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(req.method!=='POST')return reply({erro:'metodo'},405);
    try {
      const reader=req.body?.getReader();
      if(!reader)return reply({erro:'entrada'},400);
      let size=0,raw='';const dec=new TextDecoder();
      while(true){
        const {done,value}=await reader.read();if(done)break;
        size+=value.byteLength;
        if(size>256){await reader.cancel();return reply({erro:'entrada'},400);}
        raw+=dec.decode(value,{stream:true});
      }
      raw+=dec.decode();
      let body;try{body=JSON.parse(raw);}catch{return reply({erro:'entrada'},400);}
      if(!body||typeof body!=='object'||Array.isArray(body)
         ||typeof body.pedido!=='string'||!PEDIDO.test(body.pedido)
         ||Object.keys(body).length!==1)return reply({erro:'entrada'},400);
      const key=env('SUPABASE_SERVICE_ROLE_KEY'),url=env('SUPABASE_URL');
      if(url!==BASE||typeof key!=='string'||!key)return reply({erro:'indisponivel'},503);
      const ip=(req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'desconhecida').slice(0,128);
      const bytes=new TextEncoder().encode(ip);
      const digest=await cryptoImpl.subtle.digest('SHA-256',bytes);
      const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
      const r=await fetcher(BASE+'/rest/v1/rpc/bigmais_consultar_pendencias_v1',{
        method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
        body:JSON.stringify({p_pedido:body.pedido,p_origem:hash}),cache:'no-store',redirect:'error',
        signal:AbortSignal.timeout(12000)
      });
      if(!r.ok)return reply({erro:'indisponivel'},503);
      const d=await r.json();
      if(d?.erro)return reply({erro:d.erro},d.erro==='limite'?429:d.erro==='entrada'?400:404);
      if(!Array.isArray(d?.itens))return reply({erro:'indisponivel'},503);
      if(!['respondido','aguardando','sem_resposta'].includes(d.estado)||d.pedido!==body.pedido||d.itens.length>100)return reply({erro:'indisponivel'},503);
      const produto=x=>({sku:String(x?.sku??'').slice(0,40),descricao:String(x?.descricao??'').slice(0,240)});
      return reply({pedido:d.pedido,estado:d.estado,itens:d.estado==='respondido'?d.itens.map(x=>({...produto(x),estado:['aceito','recusado','outra_opcao','sem_resposta'].includes(x.estado)?x.estado:'sem_resposta',substituto:x.estado==='aceito'&&x.substituto?produto(x.substituto):null})):[]});
    } catch {
      return reply({erro:'indisponivel'},503);
    }
  };
}
