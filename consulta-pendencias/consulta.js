'use strict';
const $=id=>document.getElementById(id);
const api='https://vhjmucuhtgljqskxuhim.supabase.co/functions/v1/bigmais-consulta-pendencias';
const rotulos={aceito:'ACEITO',recusado:'RECUSADO',outra_opcao:'VERIFICAR OUTRA OPÇÃO',sem_resposta:'SEM RESPOSTA'};
const classes={aceito:'tem',recusado:'nao_tem',outra_opcao:'parcial',sem_resposta:'pendente'};
let dados=null,filtro='todos',pagina=0,geracao=0,ocupado=false;
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n;}
function bot(t,fn){const b=el('button',t,'secondary');b.type='button';b.onclick=fn;return b;}
function render(){
 const list=$('itens'),nav=$('paginas'),filters=$('filtros');list.replaceChildren();nav.replaceChildren();filters.replaceChildren();
 $('titulo').textContent='Pedido #'+dados.pedido;
 $('results').hidden=false;
 if(dados.estado!=='respondido'){$('total').textContent=dados.estado==='aguardando'?'Aguardando resposta do cliente':'Sem resposta válida';return;}
 $('total').textContent=dados.itens.length+' produto(s) respondido(s)';
 for(const k of ['todos','aceito','recusado','outra_opcao','sem_resposta']){
  const n=k==='todos'?dados.itens.length:dados.itens.filter(x=>x.estado===k).length;if(!n&&k!=='todos')continue;
  const b=bot((k==='todos'?'Todos':rotulos[k])+' '+n,()=>{filtro=k;pagina=0;render();});b.setAttribute('aria-pressed',String(filtro===k));filters.append(b);
 }
 const itens=dados.itens.filter(x=>filtro==='todos'||x.estado===filtro);
 for(const i of itens.slice(pagina*12,(pagina+1)*12)){
  const cls=classes[i.estado]||'pendente',card=el('article',null,'item '+cls),top=el('div',null,'top');
  top.append(el('h3',i.descricao||'Produto'),el('span',rotulos[i.estado]||'SEM RESPOSTA','state '+cls));card.append(top,el('p','SKU: '+i.sku,'codes'));
  if(i.estado==='aceito'&&i.substituto){const sub=el('div',null,'suggestion');sub.append(el('small','SUBSTITUIÇÃO ACEITA'),el('strong',i.substituto.descricao),el('p','SKU: '+i.substituto.sku,'codes'));card.append(sub);}
  if(i.estado==='recusado')card.append(el('p','Não realizar a substituição.','muted'));
  if(i.estado==='outra_opcao')card.append(el('p','Consultar o atendimento para verificar a alternativa solicitada.','muted'));
  list.append(card);
 }
 if(itens.length>12){const a=bot('Anterior',()=>{pagina--;render();}),b=bot('Próxima',()=>{pagina++;render();});a.disabled=pagina===0;b.disabled=(pagina+1)*12>=itens.length;nav.append(a,el('span','Página '+(pagina+1)+' de '+Math.ceil(itens.length/12),'muted'),b);}
}
async function consultar(n){
 if(ocupado||!/^[0-9]{4,20}$/.test(n))return;
 const g=++geracao;ocupado=true;$('consultar').disabled=true;$('results').hidden=true;$('status').textContent='Consultando…';dados=null;$('itens').replaceChildren();
 try{
  const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pedido:n}),cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(g!==geracao)return;
  if(r.status===404){$('status').textContent='Nenhuma solicitação localizada no período operacional.';return;}
  if(r.status===429){$('status').textContent='Muitas consultas. Aguarde um minuto.';return;}
  if(!r.ok)throw Error('Consulta indisponível');
  const d=await r.json();if(g!==geracao)return;
  if(d.pedido!==n||!Array.isArray(d.itens)||!['respondido','aguardando','sem_resposta'].includes(d.estado))throw Error('Resposta inválida');
  dados=d;pagina=0;filtro='todos';render();$('status').textContent='Consulta realizada às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
 }catch{if(g===geracao)$('status').textContent='Não foi possível consultar. Tente novamente.';}
 finally{if(g===geracao){ocupado=false;$('consultar').disabled=false;}}
}
$('form').onsubmit=e=>{e.preventDefault();void consultar($('pedido').value.trim());};
$('pedido').oninput=()=>{$('pedido').value=$('pedido').value.replace(/[^0-9]/g,'').slice(0,20);};
$('nova').onclick=()=>{geracao++;ocupado=false;dados=null;$('consultar').disabled=false;$('pedido').value='';$('results').hidden=true;$('status').textContent='';$('itens').replaceChildren();$('pedido').focus();};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(new URL('./',location.href).href);$('copy').textContent='Endereço copiado';}catch{$('copy').textContent='Copie o endereço na barra do navegador';}};
