import {linhasSolicitacao} from './operacao-regras.mjs?v=20270101-operacao';
import {unidadeExibicao} from './valores.mjs?v=20270101-compacto';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(t,fn)=>{const b=el('button',t);b.type='button';b.onclick=fn;return b;};
const money=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const qty=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:3});
const rot={aceito:'Aceitos',retirar:'Retirar',outro:'Outra opção',aguardando:'Sem resposta'};
export function resumoSolicitacao(h,{conferencia=false}={}){
  const root=el('section',null,'pend-resumo-solicitacao'),linhas=linhasSolicitacao(h);
  const filtros=el('div',null,'pend-resumo-filtros'),lista=el('div',null,'pend-resumo-lista'),nav=el('div',null,'pend-acoes');
  let filtro='todos',pagina=0;
  const estados=['todos','aceito','retirar','outro','aguardando'];
  function render(){
    filtros.replaceChildren();
    for(const k of estados){
      const n=k==='todos'?linhas.length:linhas.filter(x=>x.estado===k).length;
      if(!n&&k!=='todos')continue;
      const b=btn((k==='todos'?'Todos':rot[k])+' '+n,()=>{filtro=k;pagina=0;render();});
      b.setAttribute('aria-pressed',String(k===filtro));filtros.append(b);
    }
    const dados=linhas.filter(x=>filtro==='todos'||x.estado===filtro);
    lista.replaceChildren();nav.replaceChildren();
    for(const x of dados.slice(pagina*12,(pagina+1)*12)){
      const {i,estado,aceita,outro,obs,enviadas}=x;
      const row=el('article',null,'pend-resumo-linha'),orig=el('div',null,'pend-resumo-original'),dec=el('div',null,'pend-resumo-decisao');
      orig.append(el('strong',i.descricao),el('small','SKU '+i.sku+' · Falta '+qty(i.qtd)+' '+unidadeExibicao(i.unidade)));
      const tag=el('span',estado==='aceito'?'Aceito':estado==='retirar'?'Retirar falta':estado==='outro'?'Verificar disponibilidade':'Aguardando resposta','pend-resumo-tag pend-resumo-'+estado);
      dec.append(tag);
      if(aceita)dec.append(el('strong',aceita.descricao),el('small','SKU '+aceita.sku+' · '+money(aceita.preco)+' / '+unidadeExibicao(aceita.unidade)));
      if(outro)dec.append(el('strong',outro),el('small','Incluir se disponível; caso contrário, cancelar a falta.'));
      if(estado==='retirar')dec.append(el('small','Não substituir a quantidade pendente.'));
      if(estado==='aguardando'||(!conferencia&&enviadas.length&&(estado!=='aceito'||enviadas.length>1))){
        const t=el('div',null,'pend-enviadas');
        if(enviadas.length){t.append(el('small','Sugestões enviadas'));for(const s of enviadas)t.append(el('span',s.sku+' · '+s.descricao+' · '+money(s.preco)+' / '+unidadeExibicao(s.unidade)));}
        else t.append(el('small','Nenhuma sugestão enviada'));
        dec.append(t);
      }
      if(obs)dec.append(el('p','Observação: '+obs,'pend-nota'));
      row.append(orig,dec);lista.append(row);
    }
    if(!dados.length)lista.append(el('p','Nenhum item nesta situação.','pend-nota'));
    if(dados.length>12){const a=btn('Anterior',()=>{pagina--;render();}),b=btn('Próxima',()=>{pagina++;render();});a.disabled=pagina===0;b.disabled=(pagina+1)*12>=dados.length;nav.append(a,el('small','Página '+(pagina+1)+' de '+Math.ceil(dados.length/12)),b);}
  }
  root.append(filtros,lista,nav);render();return root;
}
