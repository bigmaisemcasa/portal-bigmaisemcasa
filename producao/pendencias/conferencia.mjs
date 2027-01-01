import {dataBrasilia} from './central-regras.mjs?v=20270101';
import {resumoSolicitacao} from './operacao-ui.mjs?v=20270101-operacao';
const el=(t,s,c)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;if(c)n.className=c;return n;};
const bot=(t,fn,cls)=>{const b=el('button',t,cls);b.type='button';b.onclick=fn;return b;};
const campo=(t,n)=>{const l=el('label',t);l.append(n);return l;};
export function abrirConferencia({host,atual,rpc,lojas=[],navegacaoInicial=null}){
 const css=new URL('./pendencias.css?v=20270101-operacao',import.meta.url).href;if(![...document.querySelectorAll('link[rel="stylesheet"]')].some(x=>x.href===css)){const l=el('link');l.rel='stylesheet';l.href=css;document.head.append(l);}
 let fechado=false,busy=false,pagina=0;
 const root=el('section',null,'pendencias-dev pend-conferencia'),filtros=el('fieldset',null,'pend-filtros'),grid=el('div',null,'pend-grid'),lista=el('div'),nav=el('div',null,'pend-acoes'),aviso=el('p','','pend-nota');aviso.setAttribute('role','status');
 const dia=el('input');dia.type='date';dia.value=navegacaoInicial?.inicio||dataBrasilia();
 const loja=el('select');loja.append(new Option('Todas as lojas autorizadas',''));for(const l of lojas)if(l.id&&l.rotulo)loja.append(new Option(l.rotulo,l.id));if([...loja.options].some(o=>o.value===navegacaoInicial?.loja))loja.value=navegacaoInicial.loja;
 const pedido=el('input');pedido.type='search';pedido.inputMode='numeric';pedido.maxLength=20;pedido.placeholder='Número exato (opcional)';
 const detalhe=el('dialog',null,'pend-dialog');detalhe.setAttribute('aria-label','Respostas do cliente');
 const vivo=()=>!fechado&&atual()&&root.isConnected;
 const atualizar=bot('Consultar',()=>{pagina=0;void carregar();},'pend-primario');grid.append(campo('Entrega / retirada',dia),campo('Loja',loja),campo('Pedido',pedido),atualizar);filtros.append(grid);
 root.append(el('h2','Conferência de pendências'),el('p','Consulte o que deve ser substituído, retirado ou verificado. Somente leitura.','pend-nota'),filtros,aviso,lista,nav,detalhe);host.replaceChildren(root);
 async function run(fn){if(busy||!vivo())return;busy=true;filtros.disabled=true;try{await fn();}catch(e){if(vivo())aviso.textContent=e.message||'Consulta indisponível.';}finally{busy=false;if(vivo())filtros.disabled=false;}}
 async function abrir(p){return run(async()=>{
  const d=await rpc('detalhe',{pedido_pk:p.pedido_pk});if(!vivo())return;
  const topo=el('div',null,'pend-editor-topo');topo.append(el('h2','Pedido #'+d.pedido),bot('Fechar',()=>detalhe.close()));
  detalhe.replaceChildren(topo,el('p',d.loja,'pend-nota'));
  const [primeiro,...antigos]=d.historico||[];
  if(primeiro){detalhe.append(el('h3',primeiro.estado==='respondido'?'Resposta para conferência':'Última resposta processada'),resumoSolicitacao(primeiro,{conferencia:true}));}
  else detalhe.append(el('p','Nenhuma resposta disponível.'));
  if(antigos.length){const hist=el('details',null,'pend-ajuste');hist.append(el('summary','Respostas anteriores ('+antigos.length+')'));for(const h of antigos){const b=el('details',null,'pend-ajuste');b.append(el('summary',new Date(h.respondido_em).toLocaleString('pt-BR')+' · '+h.estado));b.addEventListener('toggle',()=>{if(b.open&&b.childNodes.length===1)b.append(resumoSolicitacao(h,{conferencia:true}));});hist.append(b);}detalhe.append(hist);}
  detalhe.showModal();
 });}
 function carregar(){return run(async()=>{
  aviso.textContent='Consultando respostas…';const d=await rpc('fila',{dia:dia.value,loja:loja.value,pedido:pedido.value.trim(),pagina});if(!vivo())return;
  lista.replaceChildren();nav.replaceChildren();
  for(const p of d.registros){const row=el('article',null,'pend-card pend-fila-item'),info=el('div');info.append(el('strong','Pedido #'+p.pedido),el('p',p.loja+' · '+p.dia.split('-').reverse().join('/')+' · '+p.itens+' itens','pend-nota'),el('span',p.estado==='respondido'?'A conferir':'Processado','pend-estado pend-estado-'+p.estado));row.append(info,bot('Ver respostas',()=>abrir(p),'pend-primario'));lista.append(row);}
  if(!d.registros.length)lista.append(el('p','Nenhum pedido respondido para estes filtros.','pend-nota'));
  const a=bot('Anterior',()=>{pagina--;void carregar();}),b=bot('Próxima',()=>{pagina++;void carregar();});a.disabled=pagina===0;b.disabled=(pagina+1)*30>=d.total;nav.append(a,el('span','Página '+(pagina+1)),b);aviso.textContent=d.total+' pedido(s) com respostas.';
 });}
 pedido.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();pagina=0;void carregar();}});for(const f of [dia,loja])f.onchange=()=>{pagina=0;void carregar();};
 const fechar=()=>{fechado=true;if(detalhe.open)detalhe.close();root.remove();};fechar.podeNavegar=()=>!busy;fechar.podeReaproveitarAba=m=>m==='conferencia-pendencias';fechar.atualizarDados=carregar;fechar.estadoNavegacao=()=>({aba:'conferencia-pendencias',inicio:dia.value,loja:loja.value});void carregar();return fechar;
}
