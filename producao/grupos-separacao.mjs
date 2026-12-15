// Grupo adicional ao departamento de origem. Chaves e revisões vêm do servidor.
export function grupoSeparacao(i) {
  const g = i.grupo_separacao;
  if (g == null) return {chave:'geral',nome:'Geral',revisao:'0'};
  if (typeof g.nome !== 'string' || !g.nome.trim() || g.nome.length > 80 ||
      !/^(geral|anterior|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(g.chave) ||
      typeof g.revisao !== 'string' || !/^\d{1,18}$/.test(g.revisao)) throw Error('Grupo de separação inválido.');
  return {chave:g.chave,nome:g.nome,revisao:g.revisao};
}
export function chaveGrupoSeparacao(i) {
  const g=grupoSeparacao(i);
  return JSON.stringify([i.departamento,g.chave,g.revisao]);
}
export function rotuloGrupoSeparacao(i) {
  return (i.departamento || 'Sem departamento')+' — '+grupoSeparacao(i).nome;
}
export function catalogoGruposSeparacao(itens) {
  const grupos=new Map();
  for (const i of itens) {
    if (!i.departamento) continue;
    const chave=chaveGrupoSeparacao(i);
    if (!grupos.has(chave)) grupos.set(chave,{chave,nome:rotuloGrupoSeparacao(i),lojas:new Set()});
    grupos.get(chave).lojas.add(i.loja||i.loja_id);
  }
  return [...grupos.values()].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
}
// O filtro operacional mostra somente grupos cadastrados, sem categorias automáticas.
// A revisão continua sendo usada na designação e nos mapas, não na seleção visual.
export function chaveFiltroGrupoSeparacao(i) {
  const g=grupoSeparacao(i);
  return g.chave==='geral'||g.chave==='anterior' ? null : g.chave;
}
export function catalogoFiltroGruposSeparacao(itens) {
  const grupos=new Map();
  for (const i of itens) {
    if (!i.departamento) continue;
    const chave=chaveFiltroGrupoSeparacao(i);
    if (!chave) continue;
    const g=grupoSeparacao(i);
    if (!grupos.has(chave)) grupos.set(chave,{chave,nome:rotuloGrupoSeparacao(i),revisao:g.revisao,lojas:new Set()});
    const opcao=grupos.get(chave);
    if (BigInt(g.revisao)>BigInt(opcao.revisao)) {
      opcao.nome=rotuloGrupoSeparacao(i);
      opcao.revisao=g.revisao;
    }
    opcao.lojas.add(i.loja||i.loja_id);
  }
  return [...grupos.values()].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
}
export function codigosGrupoSeparacao(valor) {
  const skus=String(valor??'').split(/[\n,;\t ]+/).map(x=>x.trim()).filter(Boolean);
  if (skus.length>3000 || skus.some(x=>x.length>32)) throw Error('Use até 3.000 códigos de produto, com até 32 caracteres cada.');
  return [...new Set(skus)].sort();
}
export function validarConfiguracaoGrupos(d) {
  if(d?.modo!=='GRUPOS_SEPARACAO'||!Array.isArray(d.grupos)||!Array.isArray(d.lojas)||
    d.lojas.some(l=>typeof l?.id!=='string'||typeof l.nome!=='string')||
    d.grupos.some(g=>typeof g?.id!=='string'||!d.lojas.some(l=>l.id===g.loja)||typeof g.departamento!=='string'||typeof g.nome!=='string'||typeof g.ativo!=='boolean'||typeof g.revisao!=='string'||!Array.isArray(g.skus)||g.skus.some(s=>typeof s!=='string')))throw Error('Configuração não confirmada.');
  return d;
}

// Remoção lógica: preserva a identidade e o histórico, liberando os SKUs.
export function dadosRemocaoGrupo(g) {
  return { id: g.id, loja: g.loja, departamento: g.departamento, nome: g.nome,
    ativo: false, revisao: g.revisao, skus: [] };
}

// Confirmação usa os vínculos e revisões da consulta atual, inclusive grupos inativos.
export function transferenciasGrupoSeparacao(grupos, loja, departamento, destino, skus) {
  const selecionados=new Set(skus),resultado=[];
  for(const g of grupos){
    if(g.loja!==loja||g.departamento!==departamento||g.id===destino)continue;
    for(const sku of g.skus)if(selecionados.has(sku))resultado.push({sku,grupo_id:g.id,revisao:g.revisao});
  }
  return resultado;
}

// Janela modal, somente para quem possui acesso de administração confirmado no servidor.
export function criarJanelaGrupos({host,consultar,obterItens,aoSalvar,atual}) {
  const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
  const bot=(txt,fn)=>{const e=el('button',txt);e.type='button';e.className='sec';e.onclick=fn;return e;};
  const dialog=el('dialog'),form=el('form'),titulo=el('h3','Grupos de separação'),msg=el('p');
  msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');
  const loja=el('select'),depto=el('input'),nome=el('input'),ativo=el('input'),busca=el('input'),codigos=el('textarea'),produtos=el('div');
  depto.maxLength=120;depto.autocomplete='off';depto.placeholder='Digite ou selecione o departamento';nome.maxLength=80;
  const departamentos=el('div'),opcoesDepto=el('div');
  const abrirDepto=bot('Selecionar departamento',()=>{
    if(busy||edicao)return;
    opcoesDepto.hidden=!opcoesDepto.hidden;
    abrirDepto.setAttribute('aria-expanded',String(!opcoesDepto.hidden));
    if(!opcoesDepto.hidden)renderDepartamentos();
  });
  abrirDepto.setAttribute('aria-expanded','false');
  abrirDepto.setAttribute('aria-controls','producaoDepartamentosGruposV2');
  opcoesDepto.id='producaoDepartamentosGruposV2';
  opcoesDepto.hidden=true;
  opcoesDepto.style.maxHeight='200px';
  opcoesDepto.style.overflowY='auto';
  opcoesDepto.style.marginTop='6px';
  departamentos.append(abrirDepto,opcoesDepto);
  function fecharDepartamentos(){
    opcoesDepto.hidden=true;
    abrirDepto.setAttribute('aria-expanded','false');
  }
  function renderDepartamentos(){
    const itens=obterItens().filter(i=>i.loja_id===loja.value&&i.departamento).map(i=>i.departamento);
    const existentes=(dados?.grupos||[]).filter(g=>g.loja===loja.value).map(g=>g.departamento);
    const valores=[...new Set([...itens,...existentes])].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    const termo=depto.value.trim().toLocaleLowerCase('pt-BR');
    const encontrados=valores.filter(v=>!termo||v.toLocaleLowerCase('pt-BR').includes(termo));
    opcoesDepto.replaceChildren();
    if(!encontrados.length)opcoesDepto.append(el('p','Nenhum departamento encontrado na consulta. Você pode digitar o nome exato.'));
    for(const v of encontrados){
      const opcao=bot(v,()=>{
        depto.value=v;
        fecharDepartamentos();
        renderProdutos();
        abrirDepto.focus();
      });
      opcao.style.display='block';
      opcao.style.width='100%';
      opcao.style.textAlign='left';
      opcao.style.marginBottom='4px';
      opcao.setAttribute('aria-pressed',String(v===depto.value));
      opcoesDepto.append(opcao);
    }
  }
  ativo.type='checkbox';ativo.checked=true;busca.type='search';busca.placeholder='Código, descrição ou EAN';codigos.rows=5;codigos.maxLength=120000;
  const label=(txt,c)=>{const l=el('label',txt);l.append(c);return l;};
  const aviso=el('p','O grupo vale para a loja selecionada. Produtos não vinculados ficam em Geral. Selecionar um produto de outro grupo prepara uma transferência, efetivada somente após salvar e confirmar. Inativar preserva os vínculos; excluir libera os códigos, mantendo o histórico.','nota');
  produtos.className='producao-multi-lista';produtos.style.maxHeight='240px';produtos.style.overflowY='auto';
  let dados=null,edicao=null,busy=false,seq=0,modo='lista',pagina=0;
  const lista=el('section'),editor=el('section'),registros=el('div');
  const filtro=el('select'),pesquisa=el('input'),paginacao=el('div'),resumo=el('p');
  filtro.append(new Option('Todos os grupos','todos'),new Option('Ativos','ativos'),new Option('Inativos','inativos'));
  pesquisa.type='search';pesquisa.placeholder='Nome, departamento ou loja';
  const sair=bot('Fechar',()=>{if(!busy)dialog.close();});
  const salvar=bot('Salvar grupo',()=>gravar());
  const novo=bot('+ Novo grupo',()=>editar(null));
  const voltar=bot('Cancelar',()=>mostrarLista());
  const anterior=bot('Anterior',()=>{if(pagina>0){pagina--;renderLista();}});
  const seguinte=bot('Próxima',()=>{pagina++;renderLista();});
  const topo=el('div'),filtros=el('div'),acoes=el('div'),rodape=el('div');
  const situacao=el('h4');
  const flex=e=>{e.style.display='flex';e.style.flexWrap='wrap';e.style.gap='8px';e.style.alignItems='center';};
  flex(topo);flex(filtros);flex(paginacao);flex(acoes);flex(rodape);
  topo.style.justifyContent='space-between';
  topo.append(el('strong','Grupos cadastrados'),novo);
  novo.className='';
  filtros.append(label('Situação',filtro),label('Pesquisar grupos',pesquisa));
  paginacao.append(anterior,resumo,seguinte);
  lista.append(topo,filtros,registros,paginacao);
  registros.style.marginTop='12px';
  salvar.className='';
  acoes.className='actions';acoes.append(voltar,salvar);
  rodape.className='actions';rodape.append(sair);
  const cb=label('Grupo ativo',ativo);cb.className='check';
  editor.append(situacao,label('Loja',loja),label('Departamento de origem',depto),departamentos,label('Nome do grupo',nome),cb,
    label('Códigos vinculados (um por linha ou separados por vírgula)',codigos),label('Pesquisar produtos da consulta atual',busca),produtos,acoes);
  form.append(titulo,aviso,lista,editor,msg,rodape);
  form.addEventListener('submit',ev=>{ev.preventDefault();if(modo==='editor')gravar();});
  dialog.append(form);host.append(dialog);
  function mostrarModo(m){
    modo=m;lista.style.display=m==='lista'?'':'none';
    editor.style.display=m==='editor'?'':'none';
    rodape.style.display=m==='lista'?'flex':'none';
  }
  function travar(v){
    busy=v;
    for(const c of form.querySelectorAll('button,input,textarea,select'))c.disabled=v;
    novo.disabled=v||!dados;
    loja.disabled=v||!!edicao;
    depto.disabled=v||!!edicao;
    abrirDepto.disabled=v||!!edicao;
    departamentos.hidden=!!edicao;
    if(v||edicao)fecharDepartamentos();
    if(!v&&modo==='lista')renderLista();
  }
  function renderLista(){
    registros.replaceChildren();
    const termo=pesquisa.value.trim().toLocaleLowerCase('pt-BR');
    const nomeLoja=g=>dados?.lojas.find(l=>l.id===g.loja)?.nome||g.loja;
    const grupos=(dados?.grupos||[]).filter(g=>
      (filtro.value==='todos'||(filtro.value==='ativos'?g.ativo:!g.ativo))&&
      (!termo||[g.nome,g.departamento,nomeLoja(g)].some(x=>x.toLocaleLowerCase('pt-BR').includes(termo))));
    const totalPaginas=Math.max(1,Math.ceil(grupos.length/10));
    pagina=Math.min(pagina,totalPaginas-1);
    anterior.dataset.indisponivel=String(pagina===0);seguinte.dataset.indisponivel=String(pagina+1>=totalPaginas);
    anterior.disabled=busy||pagina===0;seguinte.disabled=busy||pagina+1>=totalPaginas;
    paginacao.style.display=grupos.length>10?'flex':'none';
    resumo.textContent='Página '+(pagina+1)+' de '+totalPaginas;
    if(!dados)return;
    if(!grupos.length){
      registros.append(el('p',dados.grupos.length?'Nenhum grupo corresponde aos filtros.':'Nenhum grupo cadastrado. Clique em Novo grupo para começar.'));
      return;
    }
    registros.append(el('p',grupos.length+' grupo(s) encontrado(s)'));
    for(const g of grupos.slice(pagina*10,pagina*10+10)){
      const card=el('section'),cab=el('div'),status=el('strong',g.ativo?'Ativo':'Inativo'),botoes=el('div');
      card.style.border='1px solid currentColor';card.style.borderRadius='10px';card.style.padding='10px';card.style.marginBottom='8px';
      flex(cab);cab.style.justifyContent='space-between';
      cab.append(el('strong',g.nome),status);
      const detalhes=el('p',nomeLoja(g)+' · '+g.departamento+' · '+g.skus.length+' produto(s)');
      detalhes.style.margin='6px 0';
      flex(botoes);
      const editarBot=bot('Editar',()=>editar(g));
      const alternar=bot(g.ativo?'Inativar':'Reativar',()=>gravar('alternar',g));
      const excluir=bot('Excluir',()=>gravar('excluir',g));
      editarBot.disabled=alternar.disabled=busy;
      excluir.dataset.indisponivel=String(!g.ativo&&!g.skus.length);
      excluir.disabled=busy||(!g.ativo&&!g.skus.length);
      if(!g.ativo&&!g.skus.length)excluir.title='Grupo inativo, sem vínculos a remover';
      botoes.append(editarBot,alternar,excluir);
      card.append(cab,detalhes,botoes);registros.append(card);
    }
  }
  function mostrarLista(){
    edicao=null;fecharDepartamentos();mostrarModo('lista');msg.textContent='';
    travar(false);
  }
  filtro.addEventListener('change',()=>{pagina=0;renderLista();});
  pesquisa.addEventListener('input',()=>{pagina=0;renderLista();});
  function renderProdutos(){
    if(!dados)return;
    if(!opcoesDepto.hidden)renderDepartamentos();
    let marcados;try{marcados=new Set(codigosGrupoSeparacao(codigos.value));}catch(e){msg.textContent=e.message;return;}
    const termo=busca.value.toLowerCase().trim(),map=new Map();
    for(const i of obterItens())if(i.loja_id===loja.value&&i.departamento===depto.value&&i.sku)map.set(i.sku,i);
    const encontrados=[...map.values()].filter(i=>!termo||[i.sku,i.ean,i.descricao].some(v=>String(v??'').toLowerCase().includes(termo))).sort((a,b)=>String(a.descricao).localeCompare(String(b.descricao),'pt-BR'));
    const transferencias=transferenciasGrupoSeparacao(dados.grupos,loja.value,depto.value.trim(),edicao?.id,marcados);
    produtos.replaceChildren(el('p',marcados.size+' código(s) selecionado(s) · '+encontrados.length+' produto(s) encontrados. Até 100 exibidos.'));
    if(transferencias.length){
      const t=el('p',transferencias.length+' produto(s) serão transferidos de outros grupos ao salvar.');t.className='nota';produtos.append(t);
    }
    for(const i of encontrados.slice(0,100)){
      const c=el('input');c.type='checkbox';c.checked=marcados.has(i.sku);c.disabled=busy;
      const outro=dados.grupos.find(g=>g.loja===loja.value&&g.departamento===depto.value&&g.id!==edicao?.id&&g.skus.includes(i.sku));
      // A seleção não modifica o grupo de origem; o servidor confirma a transferência no salvamento.
      c.onchange=()=>{const s=new Set(codigosGrupoSeparacao(codigos.value));if(c.checked)s.add(i.sku);else s.delete(i.sku);codigos.value=[...s].sort().join('\n');renderProdutos();};
      const l=el('label');l.className='producao-multi-opcao';
      const info=el('span',i.sku+' · '+(i.descricao||''));
      if(outro){const origem=el('small',(c.checked?'Transferir de: ':'Grupo atual: ')+outro.nome+(outro.ativo?'':' (inativo)'));origem.style.display='block';origem.style.fontWeight='normal';info.append(origem);}
      l.append(c,info);produtos.append(l);
    }
  }
  function editar(g){
    if(busy||!dados)return;
    edicao=g;loja.value=g?.loja||dados.lojas[0]?.id||'';
    depto.value=g?.departamento||'';nome.value=g?.nome||'';ativo.checked=g?.ativo??true;
    codigos.value=(g?.skus||[]).join('\n');busca.value='';
    fecharDepartamentos();
    situacao.textContent=g?'Editar grupo: '+g.nome:'Novo grupo';
    salvar.textContent=g?'Salvar alterações':'Salvar grupo';
    msg.textContent='';mostrarModo('editor');travar(false);renderProdutos();
    (g?nome:loja).focus();
  }
  function montar(d){
    dados=validarConfiguracaoGrupos(d);
    loja.replaceChildren(...dados.lojas.map(l=>new Option(l.nome,l.id)));
    mostrarLista();
  }
  loja.addEventListener('change',()=>{
    if(!edicao){depto.value='';busca.value='';fecharDepartamentos();}
    renderProdutos();
  });
  depto.addEventListener('input',()=>{
    if(!edicao&&!busy){
      opcoesDepto.hidden=false;
      abrirDepto.setAttribute('aria-expanded','true');
    }
    renderProdutos();
  });
  for(const c of [busca,codigos])c.addEventListener('input',renderProdutos);
  async function gravar(acao='salvar',alvo=edicao){
    if(busy||!dados||!atual())return;
    try{
      let payload,confirmacao;
      if(acao==='excluir'||acao==='alternar'){
        if(!alvo)return;
        if(acao==='excluir'){
          if(!alvo.ativo&&!alvo.skus.length)return;
          payload=dadosRemocaoGrupo(alvo);
          confirmacao='Excluir "'+alvo.nome+'"? O grupo ficará inativo e seus '+alvo.skus.length+' vínculo(s) serão removidos. Produtos ainda não designados voltarão a Geral e poderão ser vinculados a outro grupo. O histórico será preservado.';
        }else{
          payload={...dadosRemocaoGrupo(alvo),ativo:!alvo.ativo,skus:[...alvo.skus]};
          confirmacao=(alvo.ativo?'Inativar':'Reativar')+' "'+alvo.nome+'"? Os vínculos serão mantidos e as designações anteriores preservadas.';
        }
      }else{
        const skus=codigosGrupoSeparacao(codigos.value);
        if(!loja.value||!depto.value.trim()||!nome.value.trim())throw Error('Informe loja, departamento e nome.');
        payload={id:edicao?.id||null,loja:loja.value,departamento:depto.value.trim(),nome:nome.value.trim(),ativo:ativo.checked,revisao:edicao?.revisao||'0',skus};
        const transferencias=transferenciasGrupoSeparacao(dados.grupos,payload.loja,payload.departamento,payload.id,skus);
        if(transferencias.length){
          payload.transferencias=transferencias;
          const porGrupo=new Map();
          for(const t of transferencias)porGrupo.set(t.grupo_id,(porGrupo.get(t.grupo_id)||0)+1);
          const origens=[...porGrupo].map(([id,n])=>dados.grupos.find(g=>g.id===id).nome+': '+n+' produto(s)');
          confirmacao='Transferir '+transferencias.length+' produto(s) para "'+payload.nome+'"?\n\nOrigem:\n'+origens.join('\n')+'\n\nOs vínculos anteriores serão removidos e os novos serão gravados juntos. Designações anteriores serão preservadas.';
        }else confirmacao='Salvar esta configuração? Designações anteriores serão preservadas.';
      }
      if(!window.confirm(confirmacao))return;
      travar(true);msg.textContent='Salvando…';const g=++seq;
      const r=await consultar('salvar',payload);
      if(g!==seq||!atual())return;
      montar(r);msg.textContent=acao==='excluir'?'Grupo excluído; histórico preservado.':payload.transferencias?.length?payload.transferencias.length+' produto(s) transferido(s). Alterações salvas.':'Alterações salvas.';aoSalvar();
    }catch(e){if(atual()){msg.textContent=e.message||'Grupo não confirmado; feche e consulte novamente.';travar(false);}}
  }
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();if(!busy){if(modo==='editor')mostrarLista();else dialog.close();}});
  return {async abrir(){if(busy||!atual()||dialog.open)return;dados=null;edicao=null;pagina=0;filtro.value='todos';pesquisa.value='';mostrarModo('lista');renderLista();dialog.showModal();travar(true);msg.textContent='Consultando grupos…';const g=++seq;
    try{const r=await consultar('listar',{});if(g!==seq||!atual()||!dialog.open)return;montar(r);msg.textContent='';}
    catch(e){if(g===seq&&atual()){msg.textContent=e.message||'Configuração indisponível.';travar(false);salvar.disabled=true;novo.disabled=true;abrirDepto.disabled=true;}}
  },fechar(){seq++;if(dialog.open)dialog.close();dialog.remove();}};
}
