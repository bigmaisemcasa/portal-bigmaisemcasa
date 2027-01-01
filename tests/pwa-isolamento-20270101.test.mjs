import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ler=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('manifestos não capturam entrada de outro aplicativo e mantêm identidade',()=>{
 const origem='https://example.test/portal/';
 const paths=['manifest.json','coletor/manifest.json','coletor/manifest-acougue.json','consulta-separacao/manifest.json','entregas/motorista/manifest.json'];
 const apps=paths.map(p=>{const x=JSON.parse(ler(p)),u=new URL(p,origem);return {id:new URL(x.id,u).href,scope:new URL(x.scope,u).href,start:new URL(x.start_url,u).href,modo:x.launch_handler.client_mode};});
 assert.equal(new Set(apps.map(x=>x.id)).size,apps.length);
 for(const a of apps){assert.ok(a.start.startsWith(a.scope));assert.equal(a.modo,'navigate-new');for(const b of apps)if(a!==b)assert.ok(!b.start.startsWith(a.scope));}
 const legado=JSON.parse(ler('entregas/manifest.json'));assert.equal(legado.id,'./motorista/');assert.equal(legado.launch_handler.client_mode,'navigate-new');
});
test('canonicalização preserva parâmetros e fragmento',()=>{
 let novo;vm.runInNewContext(ler('global/js/pwa-entrada.js'),{URL,location:{href:'https://example.test/portal/?conferencia=1#teste'},history:{state:null,replaceState:(s,t,u)=>{novo=u;}}});
 assert.equal(novo,'https://example.test/portal/index.html?conferencia=1#teste');
});
test('atalhos externos não substituem o portal e cache preserva fila offline',()=>{
 const h=ler('index.html'),s=ler('coletor/sw.js');assert.match(h,/href="\.\/coletor\/acougue.html" target="_blank"/);assert.match(s,/\[base,destinoColetor,destinoAcougue.pathname\].includes/);assert.doesNotMatch(s,/indexedDB\.deleteDatabase|localStorage\.clear/);assert.match(s,/pwa-entrada.js\?v=20270101-isolamento/);
});
