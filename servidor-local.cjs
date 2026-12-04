const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
http.createServer((req,res)=>{
 try{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
  let url=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);if(url.endsWith('/'))url+='index.html';
  const file=path.resolve(root,'.'+url),rel=path.relative(root,file),type=types[path.extname(file).toLowerCase()];
  if(!rel||rel.startsWith('..')||path.isAbsolute(rel)||!type||!fs.statSync(file).isFile()){res.writeHead(404);return res.end('Nao encontrado');}
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});if(req.method==='HEAD')return res.end();fs.createReadStream(file).pipe(res);
 }catch(_){res.writeHead(404);res.end('Nao encontrado');}
}).listen(8788,'127.0.0.1',()=>console.log('Portal desenvolvimento: http://127.0.0.1:8788/'));
