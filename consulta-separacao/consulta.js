'use strict';
const $=id=>document.getElementById(id), api='https://vhjmucuhtgljqskxuhim.supabase.co/functions/v1/bigmais-consulta-separacao';
let pedidoAtual='',geracao=0,ocupado=false,ultimo='';
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;}
function quantidade(q,u){if(q===null||q===undefined||q==='')return '';const n=Number(q);return (Number.isFinite(n)?n.toLocaleString('pt-BR',{maximumFractionDigits:3}):String(q))+(u?' '+u:'');}
function info(n,p,destacarSku=false){if(!destacarSku){const c=[p.sku?'SKU: '+p.sku:'',p.ean?'EAN: '+p.ean:''].filter(Boolean).join(' · ');if(c)n.append(el('p',c,'codes'));return;}if(!p.sku&&!p.ean)return;const c=el('p',undefined,'codes');if(p.sku)c.append(el('strong','SKU: '+p.sku,'sku-sugestao'));if(p.ean)c.append(document.createTextNode((p.sku?' · ':'')+'EAN: '+p.ean));n.append(c);}
function linha(n,label,q,u){const v=quantidade(q,u);if(v){const p=el('p',label+' ','qty');p.append(el('strong',v));n.append(p);}}
// A quantidade parcial só é relevante aqui para itens de unidade (UN).
// Para produtos por peso, manter a classificação operacional existente.
function statusExibicao(p){
 const st=['TEM','NAO_TEM','PENDENTE'].includes(p.status)?p.status:'PENDENTE';
 if(p.unidade!=='UN'||p.quantidade_encontrada===null||p.quantidade_encontrada===undefined||p.quantidade_encontrada==='')return st;
 const previsto=Number(p.quantidade),encontrado=Number(p.quantidade_encontrada);
 return Number.isFinite(previsto)&&Number.isFinite(encontrado)&&encontrado>0&&encontrado<previsto?'PARCIAL':st;
}
function render(d){const list=$('itens');list.replaceChildren();$('titulo').textContent='Pedido #'+d.pedido;$('total').textContent=d.itens.length+' produto(s) designado(s)';$('results').hidden=false;
 if(!d.itens.length){list.append(el('p','Nenhum produto designado neste pedido.','muted'));return;}
 for(const p of d.itens){const st=statusExibicao(p),cls=st.toLowerCase(),card=el('article',undefined,'item '+cls),top=el('div',undefined,'top');top.append(el('h3',p.descricao||'Produto'),el('span',st==='TEM'?'✓ TEM':st==='NAO_TEM'?'✕ NÃO TEM':st==='PARCIAL'?'◐ PARCIAL':'PENDENTE','state '+cls));card.append(top);info(card,p);linha(card,'Quantidade:',p.quantidade,p.unidade);if((st==='TEM'||st==='PARCIAL')&&p.quantidade_encontrada!==null&&Number(p.quantidade_encontrada)!==Number(p.quantidade))linha(card,'Encontrado:',p.quantidade_encontrada,p.unidade);if(st==='PARCIAL')linha(card,'Faltam:',Number(p.quantidade)-Number(p.quantidade_encontrada),p.unidade);for(const s of p.sugestoes||[]){const b=el('div',undefined,'suggestion');b.append(el('small','SUGESTÃO'),el('strong',s.descricao||'Produto sugerido'));info(b,s,true);linha(b,'Quantidade:',s.quantidade,s.unidade);card.append(b);}list.append(card);}
}
async function consultar(numero,manual){if(!numero||ocupado&&!manual)return;const g=++geracao;ocupado=true;if(manual){$('consultar').disabled=true;$('results').hidden=true;$('status').textContent='Consultando…';ultimo='';}try{const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pedido:numero}),cache:'no-store',signal:AbortSignal.timeout(15000)});const d=await r.json();if(g!==geracao)return;if(r.status===404){$('results').hidden=true;$('status').textContent='Pedido não encontrado para hoje.';pedidoAtual='';return;}if(!r.ok||!Array.isArray(d.itens))throw new Error(r.status===429?'Muitas consultas. Aguarde um minuto.':'Não foi possível atualizar. Tente novamente.');const serial=JSON.stringify(d);if(serial!==ultimo){render(d);ultimo=serial;}$('status').textContent='Atualizado às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}); }catch(e){if(g===geracao)$('status').textContent=manual?'Não foi possível consultar. Tente novamente.':'Sem atualização — confira a conexão.';}finally{if(g===geracao){ocupado=false;$('consultar').disabled=false;}}}
$('form').addEventListener('submit',e=>{e.preventDefault();const n=$('pedido').value.trim();if(!/^[0-9]{4,20}$/.test(n))return;$('pedido').blur();pedidoAtual=n;consultar(n,true);});
$('nova').addEventListener('click',()=>{geracao++;ocupado=false;pedidoAtual='';ultimo='';$('consultar').disabled=false;$('pedido').value='';$('results').hidden=true;$('status').textContent='';$('itens').replaceChildren();$('pedido').focus();});
setInterval(()=>{if(pedidoAtual&&!document.hidden&&!ocupado)consultar(pedidoAtual,false);},45000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pedidoAtual&&!ocupado)consultar(pedidoAtual,false);});
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('url').href);$('copy').textContent='Link copiado';}catch{$('copy').textContent='Selecione o endereço acima';}});
$('print').addEventListener('click',()=>window.print());
$('pedido').addEventListener('input',()=>{const campo=$('pedido');const v=campo.value.replace(/[^0-9]/g,'').slice(0,20);if(campo.value!==v)campo.value=v;});
function focarPedido(){if(!pedidoAtual&&!$('pedido').value&&!document.hidden&&!document.activeElement?.matches('input,button,summary,a'))$('pedido').focus({preventScroll:true});}
focarPedido();
window.addEventListener('pageshow',focarPedido);
let promptInstalacao=null;
const modoApp=()=>window.matchMedia('(display-mode: standalone)').matches||window.matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true;
function mostrarInstalacao(){ $('instalacao').hidden=modoApp();if(modoApp())$('ajudaInstalacao').hidden=true; }
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstalacao=e;mostrarInstalacao();});
window.addEventListener('appinstalled',()=>{promptInstalacao=null;$('instalacao').hidden=true;});
window.matchMedia('(display-mode: standalone)').addEventListener?.('change',mostrarInstalacao);
$('instalar').addEventListener('click',async()=>{if(modoApp())return;if(promptInstalacao){const p=promptInstalacao;promptInstalacao=null;try{await p.prompt();const escolha=await p.userChoice;if(escolha.outcome==='accepted'){$('instalacao').hidden=true;return;}}catch(_){}}const ajuda=$('ajudaInstalacao');ajuda.textContent=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'No Safari, toque em Compartilhar e em Adicionar à Tela de Início.':'No menu do navegador, escolha Instalar aplicativo ou Adicionar à tela inicial.';ajuda.hidden=false;});
mostrarInstalacao();
if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
