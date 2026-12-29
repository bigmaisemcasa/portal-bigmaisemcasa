'use strict';
// Cadastro explícito de equivalências. Sugestão de catálogo não é aprovação.
function portalEquivalencias({corpo,rpc,executar,msg,podeAcessar}) {
  const host=document.createElement('section');corpo.replaceChildren(host);
  const el=(tag,txt,classe)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(classe)n.className=classe;return n;};
  const ok=()=>host.isConnected&&podeAcessar();
  host.innerHTML='<h3>Equivalências de componentes</h3><p class="nota">Cadastre um grupo por tipo de produto. Use gramas (G), mililitros (ML) ou unidades (UN). Ex.: açúcar 2 kg = 2000 G; SKU de 1 kg = 1000 G. A aprovação não altera pedidos nem prova desmembramentos históricos.</p><form class="prod-filtros" data-equ-form><label>Tipo<select name="tipo"><option value="COMPONENTE">Componente genérico</option><option value="SKU">SKU de embalagem</option></select></label><label class="prod-largo" data-equ-componente>Componente<select name="componente"></select></label><label data-equ-sku hidden>SKU<input name="sku" maxlength="80"></label><label>Grupo<input name="grupo" maxlength="100" required list="equGrupos"><datalist id="equGrupos"></datalist></label><label>Unidade-base<select name="unidade"><option>G</option><option>ML</option><option>UN</option></select></label><label>Conteúdo por embalagem / componente<input name="conteudo" type="number" min="0.001" max="1000000" step="0.001" required></label><label>Ativo<select name="ativo"><option value="true">Sim</option><option value="false">Não</option></select></label><button type="submit">Salvar equivalência</button><button type="button" class="sec" data-equ-limpar>Limpar</button></form><p class="nota" data-equ-edicao></p><form class="prod-filtros" data-equ-busca><label class="prod-largo">Buscar sugestões no catálogo<input name="busca" maxlength="160" required placeholder="Ex.: açúcar refinado"></label><button type="submit" class="sec">Buscar produtos</button></form><div class="prod-tabela tableWrap" data-equ-sugestoes></div><h3>Equivalências cadastradas</h3><div class="prod-tabela tableWrap" data-equ-lista></div>';
  const form=host.querySelector('[data-equ-form]'),campos=form.elements,lista=host.querySelector('[data-equ-lista]'),sugestoes=host.querySelector('[data-equ-sugestoes]');
  let dados={grupos:[],componentes:[],registros:[]},original=null;
  function atualizarTipo(){
    const sku=campos.tipo.value==='SKU';
    host.querySelector('[data-equ-componente]').hidden=sku;
    host.querySelector('[data-equ-sku]').hidden=!sku;
    campos.sku.required=sku;campos.componente.required=!sku;
  }
  function limpar(){original=null;form.reset();campos.tipo.disabled=false;campos.sku.readOnly=false;campos.componente.disabled=false;host.querySelector('[data-equ-edicao]').textContent='Novo vínculo';atualizarTipo();}
  function editar(x){original=x;campos.tipo.value=x.tipo;campos.tipo.disabled=true;atualizarTipo();if(x.tipo==='SKU'){campos.sku.value=x.chave;campos.sku.readOnly=true;}else{if(!Array.from(campos.componente.options).some(o=>o.value===x.chave))campos.componente.append(new Option(x.chave,x.chave));campos.componente.value=x.chave;campos.componente.disabled=true;}campos.grupo.value=x.grupo;campos.unidade.value=dados.grupos.find(g=>g.nome===x.grupo)?.unidade||'G';campos.conteudo.value=x.conteudo;campos.ativo.value=String(x.ativo);host.querySelector('[data-equ-edicao]').textContent='Editando '+x.chave+' · versão '+x.versao;campos.grupo.focus();}
  function tabela(container,cabs,rows){container.replaceChildren();if(!rows.length){container.append(el('p','Nenhum registro.','nota'));return;}const t=el('table'),h=t.createTHead().insertRow(),b=t.createTBody();for(const c of cabs)h.append(el('th',c));for(const row of rows){const tr=b.insertRow();for(const v of row){const td=tr.insertCell();if(typeof v==='object'&&v!==null)td.append(v);else td.textContent=v??'—';}}container.append(t);}
  async function carregar(){
    const d=await rpc('bigmais_exp_composicao_equivalencias_v1',{p_acao:'listar',p_dados:{}});
    if(!ok())return;if(!Array.isArray(d?.registros)||!Array.isArray(d.componentes)||!Array.isArray(d.grupos))throw Error('Lista indisponível.');
    dados=d;campos.componente.replaceChildren(new Option('Selecione',''),...d.componentes.map(x=>new Option(x,x)));
    const dl=host.querySelector('#equGrupos');dl.replaceChildren(...d.grupos.map(g=>new Option(g.nome,g.nome)));
    tabela(lista,['Tipo','Chave','Grupo','Conteúdo','Unidade','Ativo','Ação'],d.registros.map(x=>{const b=el('button','Editar','sec');b.type='button';b.onclick=()=>editar(x);return [x.tipo,x.chave,x.grupo,String(x.conteudo),d.grupos.find(g=>g.nome===x.grupo)?.unidade,x.ativo?'Sim':'Não',b];}));
    limpar();
  }
  campos.tipo.onchange=atualizarTipo;
  campos.grupo.onchange=()=>{const g=dados.grupos.find(x=>x.nome===campos.grupo.value.trim().toLowerCase());if(g)campos.unidade.value=g.unidade;};
  host.querySelector('[data-equ-limpar]').onclick=limpar;
  form.onsubmit=e=>{e.preventDefault();if(!ok())return;const chave=original?.chave||(campos.tipo.value==='SKU'?campos.sku.value.trim():campos.componente.value);const x={tipo:original?.tipo||campos.tipo.value,chave,grupo:campos.grupo.value.trim(),unidade:campos.unidade.value,conteudo:campos.conteudo.value,ativo:campos.ativo.value==='true',versao:original?.versao||0};if(!chave)return msg('Selecione um componente ou informe o SKU.',true);executar(async()=>{const r=await rpc('bigmais_exp_composicao_equivalencias_v1',{p_acao:'salvar',p_dados:x});if(!ok())return;if(!r?.sucesso)throw Error('Gravação não confirmada.');await carregar();if(ok())msg('Equivalência salva.');});};
  const busca=host.querySelector('[data-equ-busca]');busca.onsubmit=e=>{e.preventDefault();const termo=busca.elements.busca.value.trim();if(!termo||!ok())return;executar(async()=>{const r=await rpc('bigmais_exp_consultar_catalogo_v2',{p_modo:'TODOS',p_busca:termo,p_departamento:null,p_unidade:null,p_limite:40,p_cursor_descricao:null,p_cursor_sku:null,p_cursor_id:null});if(!ok())return;if(!Array.isArray(r?.registros))throw Error('Busca indisponível.');tabela(sugestoes,['SKU','Descrição','Unidade','Ação'],r.registros.map(x=>{const b=el('button','Usar SKU','sec');b.type='button';b.onclick=()=>{limpar();campos.tipo.value='SKU';atualizarTipo();campos.sku.value=x.sku;campos.grupo.focus();};return [x.sku,x.descricao,x.unidade,b];}));});};
  atualizarTipo();executar(carregar);
}
