'use strict';
// Editor comercial: seleção local e gravação única, com revisão validada no servidor.
function portalDashboardGrupos({host,consultar,config,podeAcessar,el,tabela,numero,aoFechar,aoUsar,aoSalvar}){
  const sec=el('section',null,'dash-bloco dash-grupos');host.replaceChildren(sec);
  const ok=()=>sec.isConnected&&podeAcessar();
  const bot=(t,fn,classe='sec')=>{const b=el('button',t,classe);b.type='button';b.onclick=fn;return b;};
  const campo=(t,c)=>{const l=el('label',t);l.append(c);return l;};
  const topo=el('div',null,'dash-grupo-topo'),filtro=el('input'),estado=el('select'),listagem=el('div'),edicao=el('div');
  filtro.type='search';filtro.placeholder='Filtrar grupos pelo nome';filtro.setAttribute('aria-label','Pesquisar grupos');
  estado.append(new Option('Todos os grupos',''),new Option('Ativos','true'),new Option('Inativos','false'));
  estado.setAttribute('aria-label','Filtrar situação dos grupos');
  let sujo=false,gravando=false,versaoEditor=0;
  const descartar=()=>!sujo||window.confirm('Descartar alterações não salvas?');
  const solicitarFechamento=()=>{if(!gravando&&descartar())aoFechar();};
  const fechar=bot('Fechar grupos',solicitarFechamento);
  const novo=bot('Novo grupo',()=>abrir(null),'');
  topo.append(el('h3','Grupos de acompanhamento'),novo,fechar);
  const filtros=el('div',null,'dash-filtros');filtros.append(filtro,estado);
  const telaLista=el('div'),retorno=el('p',null,'nota');retorno.setAttribute('role','status');
  telaLista.append(el('p','Grupos comerciais independentes de Produção. Um SKU pode participar de vários grupos.','nota'),filtros,listagem,retorno);
  sec.append(topo,telaLista,edicao);
  function voltarLista(){sujo=false;versaoEditor++;edicao.replaceChildren();telaLista.hidden=false;novo.hidden=false;novo.focus();}
  function listar(){
    const grupos=config.grupos.filter(g=>g.nome.toLocaleLowerCase('pt-BR').includes(filtro.value.trim().toLocaleLowerCase('pt-BR'))&&(!estado.value||String(g.ativo)===estado.value));
    const linhas=grupos.map(g=>[g.nome,numero(g.skus.length),g.ativo?'Ativo':'Inativo']);
    const mapa=new Map(linhas.map((l,i)=>[l,grupos[i]]));
    listagem.replaceChildren(tabela('Grupos cadastrados',['Nome','Produtos','Situação'],linhas,l=>{
      const g=mapa.get(l),acoes=el('div',null,'dash-acoes-grupo');
      acoes.append(bot('Editar',()=>abrir(g)),bot('Usar',()=>{if(!gravando&&descartar()&&g.ativo)aoUsar(g);}));
      acoes.lastChild.disabled=!g.ativo;
      return acoes;
    }));
    if(!grupos.length)listagem.append(el('p','Crie um grupo ou altere os filtros.','nota'));
  }
  filtro.oninput=listar;estado.onchange=listar;listar();
  function abrir(original){
    if(!ok()||gravando||!descartar())return;
    sujo=false;telaLista.hidden=true;novo.hidden=true;retorno.textContent='';const geracao=++versaoEditor;
    const vivo=()=>ok()&&geracao===versaoEditor;
    const selecionados=new Map((original?.skus||[]).map(s=>[s,{sku:s}]));
    const painel=el('section',null,'dash-bloco dash-editor-grupo'),cab=el('div',null,'dash-grupo-topo'),msg=el('p',null,'nota');msg.setAttribute('role','status');
    const form=el('form',null,'dash-filtros'),nome=el('input'),ativo=el('select');
    nome.required=true;nome.maxLength=80;nome.value=original?.nome||'';nome.placeholder='Ex.: Bolos sob encomenda';
    ativo.append(new Option('Ativo','true'),new Option('Inativo','false'));ativo.value=String(original?.ativo??true);
    nome.oninput=ativo.onchange=()=>{sujo=true;};
    const salvar=el('button','Salvar grupo','dash-btn-principal');salvar.type='submit';
    cab.append(el('h3',original?'Editar '+original.nome:'Novo grupo'),bot('Voltar para grupos',()=>{if(!gravando&&descartar())voltarLista();}));
    form.append(campo('Nome do grupo',nome),campo('Situação',ativo),salvar);
    const colunas=el('div',null,'dash-grupo-colunas'),esq=el('section'),dir=el('section'),resultados=el('div'),membros=el('div'),contagem=el('h4');
    const buscar=el('form',null,'dash-filtros'),termo=el('input'),btnBusca=el('button','Buscar no catálogo','dash-btn-principal');
    termo.type='search';termo.placeholder='SKU, EAN ou descrição';termo.required=true;termo.maxLength=160;btnBusca.type='submit';
    buscar.append(campo('Pesquisar produto',termo),btnBusca);
    const importacao=el('details'),codigos=el('textarea');codigos.rows=3;codigos.maxLength=120000;codigos.placeholder='SKUs separados por linha, vírgula ou espaço';
    const importar=bot('Adicionar SKUs da lista',()=>adicionarLista(),'dash-btn-principal');importacao.append(el('summary','Adicionar vários SKUs'),codigos,importar);
    const filtrarMembros=el('input');filtrarMembros.type='search';filtrarMembros.placeholder='Filtrar produtos selecionados';
    esq.append(el('h4','Catálogo de produtos'),buscar,resultados,importacao);
    dir.append(contagem,filtrarMembros,membros);
    colunas.append(esq,dir);painel.append(cab,form,colunas,msg);edicao.replaceChildren(painel);
    let encontrados=[],buscando=false,carregando=false;
    function atualizar(){
      contagem.textContent='Produtos selecionados · '+numero(selecionados.size);
      const q=filtrarMembros.value.toLocaleLowerCase('pt-BR').trim();
      const items=[...selecionados.values()].filter(x=>[x.sku,x.descricao,x.departamento].join(' ').toLocaleLowerCase('pt-BR').includes(q));
      const rows=items.map(x=>[x.sku,x.descricao||'Descrição não disponível',x.departamento||'—']);
      const map=new Map(rows.map((l,i)=>[l,items[i]]));
      membros.replaceChildren(tabela('Itens do grupo',['SKU','Produto','Departamento'],rows,l=>bot('Remover',()=>{if(gravando)return;selecionados.delete(map.get(l).sku);sujo=true;atualizar();renderBusca();})));
      salvar.disabled=gravando||carregando||selecionados.size===0;
    }
    function adicionar(items){
      if(!vivo()||gravando)return false;
      const novos=new Set(items.filter(x=>!selecionados.has(x.sku)).map(x=>x.sku));
      if(selecionados.size+novos.size>3000){msg.textContent='Limite de 3.000 SKUs por grupo. Nenhum item desta seleção foi adicionado.';return false;}
      for(const x of items)selecionados.set(x.sku,x);
      if(novos.size)sujo=true;
      atualizar();renderBusca();return true;
    }
    function renderBusca(){
      const linhas=encontrados.map(x=>[x.sku,x.descricao,x.departamento||'—']);
      const mapa=new Map(linhas.map((l,i)=>[l,encontrados[i]]));
      resultados.replaceChildren();
      if(!encontrados.length)return;
      const todos=bot('Adicionar todos os resultados',()=>adicionar(encontrados));todos.disabled=encontrados.every(x=>selecionados.has(x.sku))||gravando;
      resultados.append(todos,tabela('Resultados da pesquisa',['SKU','Produto','Departamento'],linhas,l=>{
        const x=mapa.get(l),ja=selecionados.has(x.sku),b=bot(ja?'Adicionado':'Adicionar',()=>adicionar([x]));
        b.disabled=ja||gravando;return b;
      }),el('p','Até 50 resultados por busca. Refine o termo se necessário.','nota'));
    }
    filtrarMembros.oninput=atualizar;
    buscar.onsubmit=async e=>{e.preventDefault();if(!vivo()||gravando||buscando)return;buscando=true;btnBusca.disabled=true;
      try{const d=await consultar('catalogo',{busca:termo.value.trim()});if(!vivo())return;if(!Array.isArray(d?.produtos))throw Error('Resposta inválida');encontrados=d.produtos;renderBusca();if(!encontrados.length)resultados.append(el('p','Nenhum produto encontrado.','nota'));}
      catch{if(vivo())msg.textContent='Pesquisa indisponível. Tente novamente.';}
      finally{if(vivo()){buscando=false;btnBusca.disabled=false;}}
    };
    async function adicionarLista(){
      if(!vivo()||gravando||carregando)return;
      const skus=[...new Set(codigos.value.split(/[\s,;]+/).filter(Boolean))];
      if(!skus.length)return;if(skus.length>3000){msg.textContent='Informe até 3.000 SKUs.';return;}
      carregando=true;importar.disabled=true;atualizar();
      try{const d=await consultar('membros',{skus});if(!vivo())return;if(!Array.isArray(d?.produtos))throw Error('Resposta inválida');if(!adicionar(d.produtos))return;const encontrados=new Set(d.produtos.map(x=>x.sku)),faltam=skus.filter(s=>!encontrados.has(s));codigos.value=faltam.join('\n');msg.textContent=faltam.length?numero(faltam.length)+' SKU(s) não encontrados; confira os códigos.':'Produtos adicionados à seleção.';}
      catch{if(vivo())msg.textContent='Não foi possível validar a lista.';}
      finally{if(vivo()){carregando=false;importar.disabled=false;atualizar();}}
    }
    form.onsubmit=async e=>{e.preventDefault();if(!vivo()||gravando||carregando||!selecionados.size)return;
      gravando=true;painel.setAttribute('aria-busy','true');nome.disabled=ativo.disabled=salvar.disabled=btnBusca.disabled=importar.disabled=true;
      try{const d=await consultar('salvar',{id:original?.id||null,revisao:original?.revisao||0,nome:nome.value.trim(),ativo:ativo.value==='true',skus:[...selecionados.keys()]});if(!vivo())return;if(!d?.sucesso)throw Error('Não confirmado');sujo=false;await aoSalvar(d.id);}
      catch{if(vivo())msg.textContent='Gravação não confirmada. Confira nome único, SKUs válidos ou alterações feitas por outro usuário.';}
      finally{gravando=false;if(vivo()){painel.removeAttribute('aria-busy');nome.disabled=ativo.disabled=btnBusca.disabled=importar.disabled=false;atualizar();renderBusca();}}
    };
    atualizar();
    if(selecionados.size){
      carregando=true;atualizar();
      consultar('membros',{skus:[...selecionados.keys()]}).then(d=>{if(vivo()&&Array.isArray(d?.produtos)){for(const x of d.produtos)if(selecionados.has(x.sku))selecionados.set(x.sku,x);}}).catch(()=>{if(vivo())msg.textContent='Descrições indisponíveis; os SKUs cadastrados foram preservados.';}).finally(()=>{if(vivo()){carregando=false;atualizar();}});
    }
    nome.focus();
  }
  return {solicitarFechamento,informar:mensagem=>{retorno.textContent=mensagem;novo.focus();}};
}
