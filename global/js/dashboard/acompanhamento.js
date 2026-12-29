'use strict';
// Filtros e grupos comerciais independentes da separação.
function portalDashboardAcompanhamento({host,consultar,filtros,podeAcessar,el,tabela,cartao,numero,dinheiro,data,grafico,graficoLinha,percentual}){
  const area=el('section');host.append(area);
  const ok=()=>area.isConnected&&podeAcessar();
  const aviso=el('p','Carregando filtros…','nota');aviso.setAttribute('role','status');
  const form=el('form',null,'dash-filtros'),grupo=el('select'),dept=el('select'),busca=el('input');
  busca.type='search';busca.maxLength=160;busca.placeholder='SKU, EAN ou descrição';
  const campo=(t,c)=>{const l=el('label',t);l.append(c);return l;};
  const bot=(t,fn,classe='sec')=>{const b=el('button',t,classe);b.type='button';b.onclick=fn;return b;};
  const btn=el('button','Consultar vendas');btn.type='submit';btn.disabled=true;
  const editar=bot('Gerenciar grupos',()=>abrirEditor());editar.hidden=true;editar.setAttribute('aria-haspopup','dialog');
  form.append(campo('Grupo de acompanhamento',grupo),campo('Departamento',dept),campo('Pesquisar produto',busca),btn,editar);
  const resultados=el('div');area.append(aviso,form,resultados);
  let config=null,seq=0,ocupado=false,editorSeq=0,editorAberto=false;
  async function carregarConfig(){
    const d=await consultar('config',filtros);if(!ok())return;
    if(!Array.isArray(d?.grupos)||!Array.isArray(d.departamentos))throw Error('Configuração indisponível');
    config=d;const g=grupo.value,dp=dept.value;
    grupo.replaceChildren(new Option('Todos os produtos',''),...d.grupos.filter(x=>x.ativo).map(x=>new Option(x.nome,x.id)));
    dept.replaceChildren(new Option('Todos os departamentos',''),...d.departamentos.map(x=>new Option(x,x)));
    if([...grupo.options].some(x=>x.value===g))grupo.value=g;
    if([...dept.options].some(x=>x.value===dp))dept.value=dp;
    editar.hidden=!d.gerencia;btn.disabled=ocupado||editorAberto;aviso.textContent='Selecione os filtros e consulte. Grupos usam os SKUs cadastrados atualmente, inclusive para períodos anteriores.';
  }
  function render(d,p){
    const r=d.resumo,k=el('div',null,'dash-kpis');
    k.append(cartao('Valor dos itens faturados',dinheiro(r.valor),numero(r.sem_valor)+' linhas sem valor informado'),cartao('Pedidos com os itens',numero(r.pedidos)),cartao('Linhas faturadas',numero(r.linhas)),cartao('SKUs distintos',numero(r.skus)),cartao('Desconto registrado nos itens',dinheiro(r.desconto_item),numero(r.sem_desconto)+' linhas sem desconto informado'));
    const dep=tabela('Vendas por departamento',['Departamento','Pedidos','Linhas','Valor dos itens','% do valor','Sem valor'],d.departamentos.map(x=>[x.departamento,numero(x.pedidos),numero(x.linhas),dinheiro(x.valor),percentual(x.valor,r.valor),numero(x.sem_valor)]));
    const prod=tabela('Produtos · até 50 por valor',['SKU','Produto','Departamento','Unidade','Quantidade','Pedidos','Valor dos itens','% do valor','Sem valor'],d.produtos.map(x=>[x.sku,x.descricao,x.departamento,x.unidade,numero(x.quantidade),numero(x.pedidos),dinheiro(x.valor),percentual(x.valor,r.valor),numero(x.sem_valor)]));
    const detalhes=tabela('Detalhamento das vendas',['Loja','Pedido','Data NF','SKU','Produto','Departamento','Unidade','Qtd. original','Qtd. final','Valor original','Valor final','% do valor consultado','Desconto do item','Status'],d.vendas.map(x=>[x.loja,x.pedido,data(x.data),x.sku,x.descricao,x.departamento,x.unidade,numero(x.qtd_original),numero(x.qtd_origem),dinheiro(x.valor_original),dinheiro(x.valor_origem),percentual(x.valor_origem,r.valor),dinheiro(x.desconto),String(x.status||'').replace(/_/g,' ')]));
    const anterior=bot('Anterior',()=>executarConsulta({...p,offset:Math.max(0,p.offset-10)})),proxima=bot('Próxima',()=>executarConsulta({...p,offset:p.offset+10}));anterior.disabled=p.offset===0;proxima.disabled=p.offset+10>=r.linhas;
    const pag=el('div',null,'dash-filtros');pag.append(anterior,proxima,el('span',r.linhas?numero(p.offset+1)+'–'+numero(Math.min(p.offset+10,r.linhas))+' de '+numero(r.linhas):'0 linhas','nota'));
    resultados.replaceChildren(k,el('p','Valor final das linhas atendidas, sem rateio de frete, cupom de pedido ou estorno. O desconto do item é informativo; não subtraia novamente sem conferir a origem. Um pedido pode conter vários departamentos; não some as contagens. Quantidades por unidade não são somadas.','nota'),grafico('Vendas por departamento',d.departamentos.map(x=>[x.departamento,x.valor]),dinheiro,{total:r.valor,base:'valor dos itens da consulta'}),graficoLinha('Valor dos itens por dia',d.diario,filtros.p_inicio,filtros.p_fim,'itens'),dep,prod,el('p',numero(d.total_produtos)+' combinações de SKU, departamento e unidade. Refine a pesquisa para localizar um produto.','nota'),detalhes,pag);
  }
  async function executarConsulta(p){
    if(!ok()||ocupado||editorAberto)return;ocupado=true;btn.disabled=true;const n=++seq;resultados.replaceChildren();aviso.textContent='Consultando vendas…';
    try{const d=await consultar('consultar',p);if(!ok()||n!==seq)return;if(!d?.resumo||!Array.isArray(d.vendas))throw Error('Resposta incompleta');render(d,p);aviso.textContent='Resultado de '+data(filtros.p_inicio)+' a '+data(filtros.p_fim)+' · '+(p.grupo?config.grupos.find(x=>x.id===p.grupo)?.nome||'Grupo':'Todos os produtos')+' · '+(p.departamento||'Todos os departamentos')+(p.busca?' · Pesquisa: '+p.busca:'');}
    catch{if(ok()&&n===seq)aviso.textContent='Consulta indisponível. Confira os filtros e tente novamente.';}
    finally{if(ok()&&n===seq){ocupado=false;btn.disabled=false;}}
  }
  form.onsubmit=e=>{e.preventDefault();executarConsulta({...filtros,grupo:grupo.value||null,departamento:dept.value||null,busca:busca.value.trim()||null,offset:0});};
  function abrirEditor(){
    if(!config?.gerencia||!ok()||ocupado||editorAberto)return;
    const dialog=el('dialog',null,'dash-grupos-dialog');
    dialog.setAttribute('aria-label','Gerenciar grupos de acompanhamento');
    const editor=el('div');dialog.append(editor);area.append(dialog);
    if(typeof dialog.showModal!=='function'){
      dialog.remove();aviso.textContent='Este navegador não oferece suporte à janela de grupos. Atualize o navegador.';return;
    }
    editorAberto=true;editar.disabled=true;btn.disabled=true;
    let controlador=null;
    function fecharEditor(){
      if(!editorAberto||!dialog.isConnected)return;
      editorSeq++;editorAberto=false;
      if(dialog.open)dialog.close();
      dialog.remove();editar.disabled=false;btn.disabled=ocupado;
      if(ok())editar.focus();
    }
    dialog.addEventListener('cancel',e=>{e.preventDefault();controlador?.solicitarFechamento();});
    dialog.addEventListener('close',()=>{if(dialog.isConnected)fecharEditor();});
    function montar(){
      const atual=++editorSeq;
      controlador=portalDashboardGrupos({
        host:editor,consultar,config,podeAcessar:()=>ok()&&dialog.isConnected&&editorAberto&&atual===editorSeq,
        el,tabela,numero,
        aoFechar:fecharEditor,
        aoUsar:g=>{fecharEditor();grupo.value=g.id;form.requestSubmit();},
        aoSalvar:async id=>{
          try{await carregarConfig();}catch{
            if(ok()&&atual===editorSeq){fecharEditor();resultados.replaceChildren();config=null;editar.disabled=btn.disabled=true;aviso.textContent='Grupo salvo, mas não foi possível atualizar a lista. Reabra a aba.';}
            return;
          }
          if(!ok()||atual!==editorSeq||!dialog.isConnected)return;
          resultados.replaceChildren();
          const g=config.grupos.find(x=>x.id===id);
          grupo.value=g?.ativo?id:'';
          montar();dialog.scrollTop=0;
          controlador.informar('Grupo salvo com sucesso.');
          aviso.textContent='Grupo salvo. Consulte novamente para atualizar os resultados.';
        }
      });
    }
    try{montar();dialog.showModal();}
    catch{fecharEditor();aviso.textContent='Não foi possível abrir a janela de grupos. Tente novamente.';}
  }
  carregarConfig().catch(()=>{if(ok())aviso.textContent='Não foi possível carregar os filtros. Reabra a aba.';});
}
