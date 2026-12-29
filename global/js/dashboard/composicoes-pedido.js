'use strict';
// Consulta por demanda; o servidor decide quais pedidos e lojas podem ser acessados.
function portalDashboardComposicoes({host,consultar,filtros,podeAcessar,el,tabela,cartao,numero,dinheiro,data,percentual}){
  const area=el('section');host.append(area);
  const valido=()=>area.isConnected&&podeAcessar();
  const aviso=el('p','Consultando composições…','nota');aviso.setAttribute('role','status');area.append(aviso);
  const resumo=el('div'),lista=el('div'),detalhe=el('div');area.append(resumo,lista,detalhe);
  let geracaoLista=0,geracaoDetalhe=0,offset=0;
  function renderResumo(d){
    const r=d.resumo,k=el('div',null,'dash-kpis');
    k.append(
      cartao('Faturamento efetivo · pedidos com cesta',dinheiro(Number(r.pedidos)===0?0:r.valor_total_pedidos),numero(r.pedidos_sem_valor)+' pedidos sem valor informado'),
      cartao('Pedidos com cesta',numero(r.pedidos),'Cada pedido contado uma vez'),
      cartao('Cestas pedidas originalmente',numero(d.modelos.reduce((n,x)=>n+Number(x.unidades_originais||0),0))),
      cartao('Pedidos com vários modelos',numero(r.pedidos_varios_modelos),dinheiro(r.valor_pedidos_varios_modelos)+' faturados')
    );
    const linhas=d.modelos.map(x=>[x.sku,x.descricao,numero(x.pedidos_modelo_unico),numero(x.unidades_originais),dinheiro(x.valor_pedidos_modelo_unico),numero(x.pedidos_sem_valor)]);
    if(Number(r.pedidos_varios_modelos)>0)linhas.push(['—','Pedidos com mais de um modelo',numero(r.pedidos_varios_modelos),'—',dinheiro(r.valor_pedidos_varios_modelos),numero(r.varios_modelos_sem_valor)]);
    resumo.replaceChildren(k,
      el('p','Todo pedido que contém cesta básica pertence a este grupo, mesmo com outros produtos. O faturamento é o valor final do pedido na origem, sem estimativa de componentes. Pedidos com mais de um modelo aparecem separados, para não duplicar valores. Este total já está incluído no faturamento geral.','nota'),
      tabela('Faturamento dos pedidos por modelo de cesta',['SKU','Modelo','Pedidos exclusivos do modelo','Unidades pedidas originalmente','Faturamento dos pedidos','Pedidos sem valor'],linhas),
      el('p','A quantidade de cada modelo considera suas linhas originalmente pedidas em todos os pedidos, inclusive os de vários modelos. O valor por modelo considera apenas pedidos que contêm um único modelo; os pedidos mistos aparecem na última linha.','nota')
    );
  }
  function receitasPorModelo(d){
    const sec=el('section',null,'dash-bloco dash-receitas');sec.append(el('h3','Composições genéricas por modelo'),el('p','Receita atual de referência. Quantidade total = quantidade por cesta × quantidade original (ou final, se incluída). Não confirma os SKUs efetivamente utilizados.','nota'));
    const modelos=new Map();
    for(const i of d.itens.filter(x=>x.composto)){
      const m=modelos.get(i.sku)||{sku:i.sku,descricao:i.descricao,qtd:0,ausente:false};
      const q=i.incluido?i.qtd_origem:i.qtd_original;
      if(q==null)m.ausente=true;else m.qtd+=Number(q);
      modelos.set(i.sku,m);
    }
    for(const m of modelos.values()){
      const refs=d.referencias.filter(x=>x.sku===m.sku),q=m.ausente?null:m.qtd;
      const box=el('div',null,'dash-receita-modelo');box.append(el('h4',m.sku+' · '+m.descricao),el('p',numero(q)+' cesta(s) de referência','nota'));
      if(!refs.length){box.append(el('p','Receita não localizada.','dash-aviso'));sec.append(box);continue;}
      box.append(tabela('Receita cadastrada · versão '+numero(refs[0].versao),['Componente genérico','Qtd. por cesta','Qtd. no pedido','Peso individual (KG)'],refs.map(x=>[x.descricao_generica,numero(x.quantidade),numero(q==null||x.quantidade==null?null:q*Number(x.quantidade)),numero(x.peso_individual_kg)])));sec.append(box);
    }
    return sec;
  }
  async function abrirPedido(p){
    if(!valido()||!p)return;
    const seq=++geracaoDetalhe;
    detalhe.replaceChildren(el('p','Consultando pedido '+p.pedido+'…','nota'));
    try{
      const d=await consultar({...filtros,p_loja:p.loja_id,p_pedido:p.pedido,p_offset:0});
      if(!valido()||seq!==geracaoDetalhe)return;
      if(d.total!==1||!Array.isArray(d.itens)||!Array.isArray(d.referencias))throw Error('Pedido indisponível');
      const x=d.pedidos?.[0],k=el('div',null,'dash-kpis');
      if(!x||x.pedido!==p.pedido||x.loja_id!==p.loja_id)throw Error('Pedido divergente');
      k.append(cartao('Faturamento efetivo do pedido',dinheiro(x.valor_pedido)),cartao('Outros produtos originalmente pedidos',numero(x.outros_produtos),'Registros além da cesta'),cartao('Cestas removidas (unidades)',numero(x.unidades_removidas)));
      const cab=['SKU','Produto','Unidade','Qtd. original','Qtd. final','Valor original','Valor final','Situação'];
      const linha=i=>[i.sku,i.descricao,i.unidade,numero(i.qtd_original),numero(i.qtd_origem),dinheiro(i.valor_original),dinheiro(i.valor_origem),i.cortado?'Removido':i.incluido?'Adicionado':'Original'];
      const fechar=el('button','Fechar pedido','sec');fechar.type='button';fechar.onclick=()=>{geracaoDetalhe++;detalhe.replaceChildren();};
      const ref=el('details');ref.append(el('summary','Receita genérica cadastrada (referência opcional)'),receitasPorModelo(d));
      detalhe.replaceChildren(el('h3','Pedido '+x.pedido+' · '+x.loja),fechar,k,tabela('Cestas do pedido',cab,d.itens.filter(i=>i.composto).map(linha)),tabela('Outros produtos originalmente pedidos',cab,d.itens.filter(i=>!i.composto&&!i.incluido).map(linha)),tabela('Produtos incluídos posteriormente',cab,d.itens.filter(i=>!i.composto&&i.incluido).map(linha)),ref,el('p','Os demais produtos são exibidos para informação, inclusive se cortados. Nenhuma linha é atribuída automaticamente à cesta; o total considera o pedido inteiro.','nota'));
      detalhe.scrollIntoView({block:'start'});
    }catch(e){if(valido()&&seq===geracaoDetalhe)detalhe.replaceChildren(el('p','Não foi possível consultar o pedido. Selecione novamente.','nota'));}
  }
  async function carregar(n){
    const seq=++geracaoLista;geracaoDetalhe++;detalhe.replaceChildren();lista.replaceChildren();aviso.textContent='Consultando composições…';
    try{
      const d=await consultar({...filtros,p_pedido:null,p_offset:n});
      if(!valido()||seq!==geracaoLista)return;
      if(!d?.resumo||!Array.isArray(d.pedidos)||!Array.isArray(d.modelos))throw Error('Resposta incompleta');
      offset=n;renderResumo(d);
      aviso.textContent=numero(d.total)+' pedidos com cesta no período. Remoções aparecem primeiro.';
      const seletor=el('select');seletor.setAttribute('aria-label','Selecionar pedido para conferir');
      seletor.append(new Option('Selecione o pedido para detalhar',''));
      d.pedidos.forEach((p,i)=>seletor.append(new Option(p.pedido+' · '+p.loja,String(i))));
      const abrir=el('button','Conferir pedido');abrir.type='button';abrir.disabled=true;
      function selecionar(indice,consultarAgora){
        if(!valido())return;
        const p=d.pedidos[indice];if(!p)return;
        seletor.value=String(indice);abrir.disabled=false;
        if(consultarAgora)abrirPedido(p);
      }
      seletor.onchange=()=>{
        geracaoDetalhe++;
        detalhe.replaceChildren();
        abrir.disabled=seletor.value==='';
      };
      abrir.onclick=()=>{if(seletor.value!=='')selecionar(Number(seletor.value),true);};
      const linhas=d.pedidos.map(x=>[x.loja,x.pedido,data(x.data),numero(x.modelos_no_pedido),numero(x.unidades_removidas),numero(x.outros_produtos),dinheiro(x.valor_pedido)]);
      const indices=new Map(linhas.map((linha,i)=>[linha,i]));
      const sec=tabela('Pedidos com composições',['Loja','Pedido','Data NF','Modelos de cesta','Cestas removidas (UN)','Outros produtos originais (linhas)','Faturamento efetivo do pedido'],linhas,linha=>{
        const indice=indices.get(linha),p=d.pedidos[indice];
        const b=el('button','Conferir','sec');b.type='button';
        b.setAttribute('aria-label','Conferir pedido '+p.pedido+' · '+p.loja);
        b.onclick=()=>selecionar(indice,true);
        return b;
      });
      const anterior=el('button','Anterior','sec'),proxima=el('button','Próxima','sec');anterior.type=proxima.type='button';anterior.disabled=offset===0;proxima.disabled=offset+10>=d.total;anterior.onclick=()=>carregar(Math.max(0,offset-10));proxima.onclick=()=>carregar(offset+10);
      const controles=el('div',null,'dash-filtros');controles.append(seletor,abrir,anterior,proxima,el('span',d.total?numero(offset+1)+'–'+numero(Math.min(offset+10,d.total))+' de '+numero(d.total):'0 pedidos','nota'));lista.replaceChildren(controles,sec);
    }catch(e){if(valido()&&seq===geracaoLista){resumo.replaceChildren();aviso.textContent='Consulta de composições indisponível.';const b=el('button','Tentar novamente','sec');b.type='button';b.onclick=()=>carregar(n);lista.append(b);}}
  }
  carregar(0);
}
