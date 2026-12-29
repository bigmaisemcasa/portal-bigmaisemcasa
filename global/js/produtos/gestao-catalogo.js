'use strict';
/** Cadastro de produtos do desenvolvimento: nenhuma composição altera pedidos ou itens faturados.
 * Seleção de produtos com marca existe apenas na memória até a janela ser fechada. */
function portalCriarGestaoProdutos({post,contexto,podeAcessar,ocupado}) {
  let dialog,corpo,aviso,aba='consulta',cesta=null,itens=[],marcas=new Map(),csv=[],executando=false,abertura=0;
  // Metadados leves reutilizados somente nesta abertura e por até um minuto.
  // Catálogo e pendências continuam consultados no servidor quando solicitados.
  let cacheFiltros=null;
  const invalidarFiltros=()=>{cacheFiltros=null;};
  const $=s=>dialog?.querySelector(s);
  const el=(tag,text,classe)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(classe)n.className=classe;return n;};
  const rpc=async(nome,dados)=>{
    try{
      const resultado=(await post('/rest/v1/rpc/'+nome,dados,true)).data;
      if(['bigmais_exp_produtos_cadastrar_v1','bigmais_exp_produto_atualizar_v1',
        'bigmais_exp_produto_excluir_v1','bigmais_exp_catalogo_departamento_criar_v1',
        'bigmais_exp_produto_pendente_concluir_v1'].includes(nome))invalidarFiltros();
      return resultado;
    }
    catch(e){
      if(e?.status===400||/HTTP 400/i.test(e?.message||'')){
        if(/consultar_catalogo|catalogo_filtros/.test(nome))
          throw Error('A consulta foi rejeitada: confira o termo, departamento e unidade selecionados.');
        if(/cestas_gravar/.test(nome))
          throw Error('A composição foi rejeitada: confira descrição, quantidades, pesos e versão da cesta.');
        throw Error('Os dados enviados foram rejeitados pelo banco experimental. Confira os campos antes de tentar novamente.');
      }
      throw e;
    }
  };
  // Cada ação segue a Administração > Acessos; Supabase também valida a autorização.
  const autorizado=acao=>!!podeAcessar()&&!!contexto()?.acoes?.includes('consultar_produtos')&&
    !!contexto()?.acoes?.includes(acao);
  const podeLer=()=>autorizado('consultar_produtos');
  async function carregarFiltrosCatalogo(){
    if(!podeLer())throw Error('Consulta de produtos não autorizada.');
    if(cacheFiltros&&cacheFiltros.abertura===abertura&&Date.now()-cacheFiltros.em<60000)
      return cacheFiltros.dados;
    const tokenAbertura=abertura;
    const dados=await rpc('bigmais_exp_catalogo_filtros_v1',{});
    if(tokenAbertura===abertura&&podeLer()&&
      Array.isArray(dados?.departamentos)&&Array.isArray(dados?.unidades))
      cacheFiltros={abertura:tokenAbertura,em:Date.now(),dados};
    return dados;
  }
  const podeCadastrar=()=>autorizado('cadastrar_produtos');
  const podeEditar=()=>autorizado('editar_produtos');
  const podeExcluir=()=>autorizado('excluir_produtos');
  const podeDept=()=>autorizado('gerenciar_departamentos');
  const podeCestas=()=>autorizado('gerenciar_cestas');
  // Equivalências conservam o contrato RPC: admin com leitura e gestão de cestas.
  const podeEquivalencias=()=>podeCestas()&&contexto()?.perfil==='admin';
  const podeImprimir=()=>autorizado('imprimir_cestas');
  const permissoesResumo=()=>{
    const lista=[['cadastrar_produtos','Cadastrar/importar'],['editar_produtos','Editar'],
      ['excluir_produtos','Excluir'],['gerenciar_departamentos','Departamentos'],
      ['gerenciar_cestas','Composições'],['imprimir_cestas','Impressão']]
      .filter(([acao])=>autorizado(acao)).map(([,nome])=>nome);
    return 'Consulta habilitada'+(lista.length?' · '+lista.join(' · '):' (somente leitura)')+
      '. Acesse Administração > Permissões para configurar.';
  };
  const msg=(s,erro=false)=>{if(aviso){aviso.textContent=s;aviso.dataset.erro=String(erro);}};
  const trim=x=>String(x??'').trim();
  // O campo de peso utiliza milésimos de quilo (gramas).
  // Digitação somente numérica: 150 => 0,150 kg; 1000 => 1,000 kg.
  // Digitação explícita com separador: 0,150 => 0,150 kg; 1,500 => 1,500 kg.
  const kg=x=>{const v=trim(x).replace(',','.');return v===''?NaN:Number(v);};
  const pesoDigitadoKg=texto=>{
    const v=trim(texto);
    if(v==='')return 0;
    if(/^\d{1,6}$/.test(v))return Number(v)/1000;
    if(/^\d{1,4}[,.]\d{0,3}$/.test(v))return Number(v.replace(',','.'));
    return NaN;
  };
  const pt=x=>Number(x||0).toLocaleString('pt-BR',{minimumFractionDigits:3,maximumFractionDigits:3});
  const escapar=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function executar(fn) {
    if(executando||ocupado()||!podeLer())return;
    executando=true;dialog.classList.add('prod-ocupado');
    try{await fn();}catch(e){msg(e.message||'Não foi possível concluir. Reconsulte antes de repetir.',true);}
    finally{executando=false;dialog.classList.remove('prod-ocupado');}
  }
  // Produtos é uma página interna do portal, como Agenda, Produção e Colaboradores.
  // Somente a área de conteúdo é criada sob demanda; nunca abrimos um modal.
  function prepararPainel() {
    dialog=document.getElementById('gestaoProdutosDialog');
    if(!dialog)throw Error('Área de Produtos não encontrada no portal.');
    dialog.setAttribute('aria-labelledby','prodTitulo');
    dialog.innerHTML='<div class="prod-topo"><div><h2 id="prodTitulo">Produtos</h2><p class="nota">Consulta e gestão do cadastro de produtos e composições de cestas.</p><p id="prodPermissoesResumo" class="nota"></p></div></div><nav class="prod-abas" aria-label="Cadastro de produtos"><button class="sec" type="button" data-prod-aba="consulta">Consultar</button><button class="sec" type="button" data-prod-aba="pendentes">Pendentes de cadastro</button><button class="sec" type="button" data-prod-aba="novo">Cadastrar / importar</button><button class="sec" type="button" data-prod-aba="cestas">Cestas e etiquetas</button><button class="sec" type="button" data-prod-aba="equivalencias">Equivalências</button></nav><div id="prodCorpo"></div><p id="prodAviso" class="prod-mensagem" role="status" aria-live="polite"></p>';
    corpo=$('#prodCorpo');aviso=$('#prodAviso');
    $('#prodPermissoesResumo').textContent=permissoesResumo();
    dialog.querySelectorAll('[data-prod-aba]').forEach(b=>b.onclick=()=>selecionar(b.dataset.prodAba));
  }
  function selecionar(tipo) {
    if(!podeLer())return;if((tipo==='novo'&&!podeCadastrar())||(tipo==='equivalencias'&&!podeEquivalencias()))tipo='consulta';
    aba=tipo;msg('');corpo.replaceChildren();
    atualizarIndicadorPendentes(null);
    dialog.querySelectorAll('[data-prod-aba]').forEach(b=>{b.hidden=(b.dataset.prodAba==='novo'&&!podeCadastrar())||(b.dataset.prodAba==='equivalencias'&&!podeEquivalencias());b.setAttribute('aria-pressed',String(b.dataset.prodAba===tipo));});
    if(tipo==='consulta')consulta();
    if(tipo==='pendentes')pendentes();
    if(tipo==='novo')cadastro();
    if(tipo==='cestas')composicoes();
    if(tipo==='equivalencias')portalEquivalencias({corpo,rpc,executar,msg,podeAcessar:()=>podeEquivalencias()&&aba==='equivalencias'});
  }
  function consulta() {
    // Filtros obtidos do banco real. A API retorna somente uma página em ordem alfabética.
    corpo.innerHTML='<form id="prodConsultaForm" class="prod-filtros prod-consulta-filtros"><label>Pesquisar por<select id="prodFiltro"><option value="TODOS">Nome, SKU ou EAN</option><option value="DESCRICAO">Nome / descrição</option><option value="SKU">SKU</option><option value="EAN">EAN</option></select></label><label class="prod-largo">Buscar<input id="prodBusca" maxlength="160" placeholder="Digite o nome ou código do produto" autocomplete="off"></label><label>Departamento<select id="prodDepartamento"><option value="">Todos os departamentos</option></select></label><label>Unidade<select id="prodUnidade"><option value="">Todas as unidades</option></select></label><button type="submit">Consultar</button><button type="button" id="prodLimpar" class="sec">Limpar</button></form><p id="prodResumo" class="nota">Consultando produtos em ordem alfabética…</p><div id="prodResultado" class="prod-tabela tableWrap"></div><section id="prodGestaoProduto" class="prod-gestao-registro" hidden aria-labelledby="prodGestaoTitulo"><h3 id="prodGestaoTitulo"></h3><p id="prodGestaoResumo" class="nota"></p><form id="prodEditarForm" class="prod-filtros prod-editar-form" hidden><label>SKU (identificador fixo)<input id="prodEditarSku" readonly></label><label>EAN<input name="ean" id="prodEditarEan" inputmode="numeric" maxlength="80" pattern="[0-9]*"></label><label class="prod-largo">Descrição *<input name="descricao" id="prodEditarDescricao" maxlength="240" required></label><label>Unidade *<select id="prodEditarUnidade" name="unidade" required><option value="UNIDADE">Unidade</option><option value="PESO">Kg</option></select></label><label>Departamento *<select name="departamento" id="prodEditarDepartamento" required></select></label><div class="prod-gestao-botoes"><button type="submit">Salvar alterações</button><button type="button" class="sec" id="prodEditarCancelar">Cancelar</button></div></form><div id="prodExcluirArea" hidden><p id="prodExcluirBloqueios" class="prod-excluir-aviso"></p><label class="prod-excluir-confirmacao">Confirme digitando o SKU do produto<input id="prodExcluirConfirmacao" autocomplete="off" spellcheck="false"></label><div class="prod-gestao-botoes"><button type="button" id="prodExcluirConfirmar" class="prod-perigo" disabled>Excluir produto</button><button type="button" class="sec" id="prodExcluirCancelar">Cancelar</button></div></div></section><div class="prod-rodape"><button class="sec" id="prodProximo" disabled type="button">Próxima página</button></div>';
    const form=$('#prodConsultaForm'),resumo=$('#prodResumo'),resultado=$('#prodResultado'),proximo=$('#prodProximo'),gestao=$('#prodGestaoProduto');
    const fecharGestao=()=>{gestao.hidden=true;$('#prodEditarForm').hidden=true;$('#prodExcluirArea').hidden=true;$('#prodExcluirConfirmacao').value='';};
    async function abrirGestaoProduto(id,acao){
      if(!(acao==='editar'?podeEditar():podeExcluir())||!id||!gestao.isConnected||aba!=='consulta')return;
      const r=await rpc('bigmais_exp_produto_detalhar_v1',{p_id:id});
      if(!r||!r.produto||!gestao.isConnected||aba!=='consulta')throw Error('Não foi possível abrir o cadastro atualizado.');
      const atual=r.produto;
      fecharGestao();
      gestao.hidden=false;
      $('#prodGestaoTitulo').textContent=acao==='excluir'?'Excluir produto':'Editar cadastro';
      $('#prodGestaoResumo').textContent='SKU '+atual.sku+' · '+atual.descricao+'. O SKU não pode ser alterado.';
      if(acao==='editar'){
        const f=$('#prodEditarForm');f.hidden=false;
        $('#prodEditarSku').value=atual.sku;
        $('#prodEditarEan').value=atual.ean||'';
        $('#prodEditarDescricao').value=atual.descricao||'';
        $('#prodEditarUnidade').value=/^(PESO|KG)$/i.test(atual.unidade||'')?'PESO':'UNIDADE';
        const dep=$('#prodEditarDepartamento');
        const op=await carregarFiltrosCatalogo();
        if(!f.isConnected||aba!=='consulta')return;
        const deps=[...new Set([...(Array.isArray(op?.departamentos)?op.departamentos:[]),atual.departamento]
          .filter(Boolean).map(x=>trim(x).toLocaleUpperCase('pt-BR')))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
        dep.replaceChildren(...deps.map(x=>new Option(x,x)));
        dep.value=trim(atual.departamento).toLocaleUpperCase('pt-BR');
        $('#prodEditarCancelar').onclick=fecharGestao;
        f.onsubmit=e=>{
          e.preventDefault();
          if(!podeEditar())return;
          let dados;
          try{dados=validarProduto({sku:atual.sku,ean:$('#prodEditarEan').value,
            descricao:$('#prodEditarDescricao').value,unidade:$('#prodEditarUnidade').value,
            departamento:dep.value});}catch(err){return msg(err.message,true);}
          if(!confirm('Salvar alterações no cadastro do SKU '+atual.sku+' no portal ativo?'))return;
          executar(async()=>{
            const salvo=await rpc('bigmais_exp_produto_atualizar_v1',{p_id:atual.id,p_original:atual,p_novos:dados});
            if(!salvo?.sucesso)throw Error('A alteração não foi confirmada.');
            fecharGestao();msg('Cadastro do SKU '+atual.sku+' atualizado. Os vínculos históricos foram preservados.');
            setTimeout(()=>{if(form.isConnected&&aba==='consulta')carregar();},0);
          });
        };
      }else{
        const excluir=$('#prodExcluirArea');excluir.hidden=false;
        const bloq=Array.isArray(r.bloqueios)?r.bloqueios:[];
        const campo=$('#prodExcluirConfirmacao'),botao=$('#prodExcluirConfirmar');
        const seguro=!!r.pode_excluir&&bloq.length===0;
        $('#prodExcluirBloqueios').textContent=seguro?
          'Exclusão permanente do cadastro oficial. Não há vínculos conhecidos. Esta ação será registrada na auditoria.':
          'Exclusão indisponível: produto vinculado a '+(bloq.join(', ')||'registros operacionais')+'. Os vínculos precisam ser preservados.';
        campo.disabled=!seguro;campo.maxLength=80;
        campo.value='';botao.disabled=true;
        campo.oninput=()=>{botao.disabled=!seguro||trim(campo.value)!==atual.sku;};
        $('#prodExcluirCancelar').onclick=fecharGestao;
        botao.onclick=()=>{
          if(!podeExcluir()||!seguro||trim(campo.value)!==atual.sku)return;
          if(!confirm('EXCLUSÃO DEFINITIVA do SKU '+atual.sku+' no banco de desenvolvimento. Confirmar?'))return;
          executar(async()=>{
            const salvo=await rpc('bigmais_exp_produto_excluir_v1',{
              p_id:atual.id,p_original:atual,p_sku_confirmacao:trim(campo.value)
            });
            if(!salvo?.sucesso)throw Error('Exclusão não confirmada.');
            fecharGestao();msg('Produto '+atual.sku+' excluído do cadastro oficial. Auditoria registrada.');
            setTimeout(()=>{if(form.isConnected&&aba==='consulta')carregar();},0);
          });
        };
      }
      gestao.scrollIntoView({block:'nearest',behavior:'smooth'});
    }
    let filtros={modo:'TODOS',busca:'',departamento:'',unidade:''},cursor=null,sequencia=0;
    async function carregar(avancar=false) {
      const termo=trim(filtros.busca);
      fecharGestao();
      if(filtros.modo!=='TODOS'&&!termo) {
        msg('Informe um nome, SKU ou EAN, ou selecione a busca por todos os campos.',true);
        return;
      }
      const seq=++sequencia,atual=abertura,alvoCursor=avancar?cursor:null;
      await executar(async()=>{
        msg('Consultando catálogo…');
        const r=await rpc('bigmais_exp_consultar_catalogo_v2',{
          p_modo:filtros.modo,p_busca:termo||null,
          p_departamento:filtros.departamento||null,p_unidade:filtros.unidade||null,
          p_limite:25,p_cursor_descricao:alvoCursor?.descricao||null,
          p_cursor_sku:alvoCursor?.sku||null,p_cursor_id:alvoCursor?.id||null
        });
        if(atual!==abertura||seq!==sequencia||aba!=='consulta'||!form.isConnected)return;
        if(!r||!Array.isArray(r.registros))throw Error('Não foi possível consultar o catálogo. Reabra a página e tente novamente.');
        cursor=r.proximoCursor||null;
        proximo.disabled=!cursor;
        resumo.textContent=r.total+' produto(s) encontrados · exibição alfabética · até 25 por página';
        const t=el('table'),h=t.createTHead().insertRow(),body=t.createTBody();
        for(const c of ['SKU','EAN','Descrição','Unidade','Departamento','Composição',...((podeEditar()||podeExcluir())?['Ações']:[])])h.append(el('th',c));
        for(const item of r.registros) {
          const tr=body.insertRow();
          for(const c of ['sku','ean','descricao','unidade','departamento'])tr.insertCell().textContent=item[c]||'—';
          const td=tr.insertCell();
          if(/\b(cesta|kit|combo)\b/i.test(item.descricao||'')) {
            const b=el('button','Compor','sec');
            b.type='button';b.onclick=()=>executar(()=>carregarCesta(item.id));td.append(b);
          } else td.textContent='—';
          if(podeEditar()||podeExcluir()){
            const acoes=tr.insertCell();acoes.className='prod-lista-acoes';
            if(podeEditar()){
              const editar=el('button','Editar','sec');
              editar.type='button';editar.onclick=()=>executar(()=>abrirGestaoProduto(item.id,'editar'));
              acoes.append(editar);
            }
            if(podeExcluir()){
              const excluir=el('button','Excluir','sec prod-perigo-link');
              excluir.type='button';excluir.onclick=()=>executar(()=>abrirGestaoProduto(item.id,'excluir'));
              acoes.append(excluir);
            }
          }
        }
        if(!r.registros.length) {
          const tr=body.insertRow();const td=tr.insertCell();td.colSpan=(podeEditar()||podeExcluir())?7:6;td.textContent='Nenhum produto encontrado com esses filtros.';
        }
        resultado.replaceChildren(t);
        msg('');
      });
    }
    form.onsubmit=e=>{
      e.preventDefault();
      filtros={modo:$('#prodFiltro').value,busca:trim($('#prodBusca').value),
        departamento:$('#prodDepartamento').value,unidade:$('#prodUnidade').value};
      cursor=null;
      carregar();
    };
    $('#prodLimpar').onclick=()=>{
      form.reset();filtros={modo:'TODOS',busca:'',departamento:'',unidade:''};
      cursor=null;carregar();
    };
    proximo.onclick=()=>carregar(true);
    // Não envie modo SKU sem termo: a RPC rejeita essa combinação com HTTP 400.
    carregar().then(()=>executar(async()=>{
      const opcoes=await carregarFiltrosCatalogo();
      if(!form.isConnected||aba!=='consulta'||!opcoes||!Array.isArray(opcoes.departamentos)||!Array.isArray(opcoes.unidades))return;
      for(const [id,valores] of [['prodDepartamento',opcoes.departamentos],['prodUnidade',opcoes.unidades]]) {
        const select=$('#'+id);
        for(const nome of valores) {
          if(typeof nome!=='string'||!nome||nome.length>120)continue;
          select.add(new Option(nome,nome));
        }
      }
    }));
  }
  function validarProduto(p) {
    if(!/^[0-9a-z._-]{1,80}$/i.test(trim(p.sku))||trim(p.descricao).length<2||trim(p.descricao).length>240||
       trim(p.ean).length>80||trim(p.unidade).length>80||trim(p.departamento).length>120)
      throw Error('SKU ou dados do produto inválidos. Confira descrição, EAN, unidade e departamento.');
    if(trim(p.ean)&&!/^[0-9]{1,80}$/.test(trim(p.ean)))throw Error('EAN deve conter apenas números, preservando zeros à esquerda.');
    // Os rótulos amigáveis não modificam os códigos canônicos existentes do banco.
    const u=trim(p.unidade).toLocaleUpperCase('pt-BR');
    const unidade=u==='KG'||u==='PESO'?'PESO':u==='UN'||u==='UNIDADE'?'UNIDADE':'';
    const departamento=trim(p.departamento).toLocaleUpperCase('pt-BR');
    if(!unidade||departamento.length<2||departamento==='__NOVO__')
      throw Error('Selecione Unidade ou Kg e informe um departamento válido.');
    return {sku:trim(p.sku),ean:trim(p.ean),descricao:trim(p.descricao),unidade,departamento};
  }
  function lerCSV(s) {
    s=String(s||'').replace(/^\uFEFF/,'');
    const cab=s.split(/\r?\n/,1)[0]||'',sep=(cab.match(/;/g)||[]).length>=(cab.match(/,/g)||[]).length?';':',';
    const linhas=[];let linha=[],campo='',aspas=false;
    for(let i=0;i<s.length;i++){
      const c=s[i];
      if(c==='"'&&aspas&&s[i+1]==='"'){campo+='"';i++;continue;}
      if(c==='"'){aspas=!aspas;continue;}
      if(!aspas&&c===sep){linha.push(campo);campo='';continue;}
      if(!aspas&&(c==='\n'||c==='\r')){if(c==='\r'&&s[i+1]==='\n')i++;linha.push(campo);if(linha.some(x=>trim(x)))linhas.push(linha);linha=[];campo='';continue;}
      campo+=c;
    }
    if(aspas)throw Error('Há aspas não fechadas no CSV.');
    linha.push(campo);if(linha.some(x=>trim(x)))linhas.push(linha);
    const cols=['sku','ean','descricao','unidade','departamento'];
    if(JSON.stringify((linhas.shift()||[]).map(x=>trim(x).toLowerCase()))!==JSON.stringify(cols))
      throw Error('Cabeçalho requerido: sku;ean;descricao;unidade;departamento');
    if(linhas.length<1||linhas.length>100)throw Error('Importe de 1 a 100 produtos por lote.');
    const regs=linhas.map((x,i)=>{if(x.length!==5)throw Error('Número de colunas incorreto na linha '+(i+2));
      return validarProduto(Object.fromEntries(cols.map((c,j)=>[c,x[j]])));
    });
    if(new Set(regs.map(x=>x.sku)).size!==regs.length)throw Error('SKUs duplicados dentro do arquivo.');
    return regs;
  }
  function cadastro() {
    if(!podeCadastrar())return;
    corpo.innerHTML='<p class="nota">O modelo do banco não muda: SKU, EAN, descrição, unidade e departamento. Nenhum produto existente será sobrescrito. Todo lote é confirmado por inteiro ou rejeitado por inteiro.</p><h3>Cadastro individual</h3><form id="prodNovo" class="prod-filtros"><label>SKU *<input name="sku" required maxlength="80"></label><label>EAN<input name="ean" maxlength="80" inputmode="numeric" pattern="[0-9]*" title="EAN numérico; zeros à esquerda são preservados"></label><label class="prod-largo">Descrição *<input name="descricao" required maxlength="240"></label><label>Unidade *<select id="prodUnidadeCadastro" name="unidade" required><option value="">Selecione a unidade</option><option value="UNIDADE">Unidade</option><option value="PESO">Kg</option></select></label><label>Departamento *<select id="prodDepartamentoCadastro" name="departamento" required disabled><option value="">Carregando departamentos…</option></select></label><div class="prod-cadastro-acoes"><button type="button" class="sec" id="prodDepartamentoNovoBtn">+ Novo departamento</button><button type="submit">Cadastrar produto</button></div><div class="prod-departamento-criar" id="prodDepartamentoCriar" hidden><label>Novo departamento<input id="prodDepartamentoNome" maxlength="120" autocomplete="off" placeholder="Nome do departamento"></label><button type="button" id="prodDepartamentoSalvar">Adicionar departamento</button><button type="button" class="sec" id="prodDepartamentoCancelar">Cancelar</button></div></form><h3>Cadastro em lote</h3><p class="nota">CSV UTF-8: sku;ean;descricao;unidade;departamento. Máximo de 100 linhas por envio. Confira a prévia antes de confirmar.</p><div class="prod-filtros"><button type="button" class="sec" id="prodModelo">Modelo CSV vazio</button><label>Selecionar arquivo<input type="file" id="prodArquivo" accept=".csv,text/csv"></label></div><div class="prod-tabela tableWrap" id="prodPrevia"></div><div class="prod-rodape"><button type="button" id="prodImportar" disabled>Confirmar importação</button></div>';
    const selecaoDepartamento=$('#prodDepartamentoCadastro');
    const areaNovo=$('#prodDepartamentoCriar');
    const entradaNome=$('#prodDepartamentoNome');
    function preencherDepartamentos(valores,selecionado=''){
      if(!selecaoDepartamento?.isConnected)return;
      const nomes=[...new Set(valores.map(x=>trim(x).toLocaleUpperCase('pt-BR')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
      selecaoDepartamento.replaceChildren(new Option('Selecione o departamento',''));
      for(const nome of nomes)selecaoDepartamento.add(new Option(nome,nome));
      if(selecionado&&nomes.includes(selecionado))selecaoDepartamento.value=selecionado;
      selecaoDepartamento.disabled=false;
    }
    let departamentosDisponiveis=[];
    executar(async()=>{
      const ambiente=abertura,lista=await carregarFiltrosCatalogo();
      if(ambiente!==abertura||aba!=='novo'||!selecaoDepartamento.isConnected)return;
      if(!Array.isArray(lista?.departamentos))throw Error('Não foi possível carregar os departamentos disponíveis.');
      departamentosDisponiveis=lista.departamentos;
      preencherDepartamentos(departamentosDisponiveis);
    });
    $('#prodDepartamentoNovoBtn').hidden=!podeDept();
    $('#prodDepartamentoNovoBtn').onclick=()=>{if(!podeDept())return;
      areaNovo.hidden=!areaNovo.hidden;
      if(!areaNovo.hidden)entradaNome.focus();
    };
    $('#prodDepartamentoCancelar').onclick=()=>{areaNovo.hidden=true;entradaNome.value='';};
    $('#prodDepartamentoSalvar').onclick=()=>{
      const nome=trim(entradaNome.value).replace(/\s+/g,' ').toLocaleUpperCase('pt-BR');
      if(!podeDept())return msg('Sem permissão para criar departamentos.',true);
      if(nome.length<2||nome.length>120)return msg('Informe de 2 a 120 caracteres para o departamento.',true);
      executar(async()=>{
        const r=await rpc('bigmais_exp_catalogo_departamento_criar_v1',{p_nome:nome});
        if(!r||typeof r.departamento!=='string')throw Error('Criação do departamento não confirmada.');
        departamentosDisponiveis=[...departamentosDisponiveis,r.departamento];
        preencherDepartamentos(departamentosDisponiveis,r.departamento);
        areaNovo.hidden=true;entradaNome.value='';
        msg(r.criado?'Departamento criado. Selecione o novo departamento no cadastro.':'Departamento já existente, selecionado para cadastro.');
      });
    };
    $('#prodNovo').onsubmit=e=>{e.preventDefault();let p;
      try{p=validarProduto(Object.fromEntries(new FormData(e.currentTarget).entries()));}catch(err){return msg(err.message,true);}
      if(!confirm('Cadastrar SKU '+p.sku+' no portal ativo?'))return;
      executar(async()=>{const r=await rpc('bigmais_exp_produtos_cadastrar_v1',{p_registros:[p]});
        if(r?.inseridos!==1)throw Error('Gravação não confirmada.');$('#prodNovo').reset();msg('Produto cadastrado no banco oficial.');});
    };
    $('#prodModelo').onclick=()=>{const u=URL.createObjectURL(new Blob(['\uFEFFsku;ean;descricao;unidade;departamento\r\n'],{type:'text/csv;charset=utf-8'}));
      const a=el('a');a.href=u;a.download='modelo-produtos.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
    $('#prodArquivo').onchange=async()=>{
      csv=[];$('#prodImportar').disabled=true;$('#prodPrevia').replaceChildren();const f=$('#prodArquivo').files?.[0];if(!f)return;
      try{if(f.size>250000)throw Error('Arquivo muito grande. Divida em lotes menores.');
        csv=lerCSV(await f.text());
        const t=el('table'),h=t.createTHead().insertRow(),b=t.createTBody();for(const c of ['SKU','EAN','Descrição','Unidade','Departamento'])h.append(el('th',c));
        for(const p of csv){const tr=b.insertRow();for(const c of ['sku','ean','descricao','unidade','departamento'])tr.insertCell().textContent=p[c];}
        $('#prodPrevia').append(t);$('#prodImportar').disabled=false;msg(csv.length+' registro(s) validados localmente, ainda não salvos.');
      }catch(err){msg(err.message,true);}
    };
    $('#prodImportar').onclick=()=>{if(!podeCadastrar()||!csv.length)return;
      if(!confirm('Cadastrar '+csv.length+' produtos no portal ativo?'))return;
      executar(async()=>{const n=csv.length,r=await rpc('bigmais_exp_produtos_cadastrar_v1',{p_registros:csv});
        if(r?.inseridos!==n)throw Error('Resultado diferente do lote enviado.');
        csv=[];$('#prodArquivo').value='';$('#prodPrevia').replaceChildren();$('#prodImportar').disabled=true;msg(n+' produto(s) cadastrados.');});
    };
  }

  // Os pedidos são a origem somente para SUGESTÃO. Não há cadastro incompleto salvo
  // na tabela oficial até a confirmação por usuário com cadastrar_produtos.
  // Indicador passivo: reaproveita o total da listagem sem disparar outra RPC.
  function atualizarIndicadorPendentes(total){
    const botao=dialog?.querySelector('[data-prod-aba="pendentes"]');
    if(!botao||!podeLer())return;
    botao.textContent='Pendentes de cadastro'+
      (Number.isFinite(total)&&total>0?' ('+total+')':'');
  }
  function pendentes(){
    corpo.innerHTML='<h3>Produtos pendentes de cadastro</h3>'+
      '<p class="nota">SKUs encontrados em pedidos dos últimos 90 dias e dos próximos 30 dias, mas ausentes do catálogo oficial. '+
      'Os dados dos pedidos são sugestões para conferência, não cadastros já salvos. Pedidos e designações permanecem inalterados.</p>'+
      '<form id="prodPendentesBusca" class="prod-filtros"><label class="prod-largo">Buscar SKU, EAN ou nome'+
      '<input name="busca" maxlength="120" autocomplete="off" placeholder="Digite um código ou nome"></label>'+
      '<button type="submit">Buscar pendências</button><button type="button" class="sec" id="prodPendentesLimpar">Limpar</button></form>'+
      '<p id="prodPendentesResumo" class="nota" aria-live="polite">Consultando pedidos…</p>'+
      '<div id="prodPendentesTabela" class="prod-tabela tableWrap"></div>'+
      '<div class="prod-rodape"><button id="prodPendentesAnterior" type="button" class="sec" disabled>Página anterior</button>'+
      '<button id="prodPendentesProximo" type="button" class="sec" disabled>Próxima página</button></div>'+
      '<section id="prodPendenteEditor" class="prod-gestao-registro" hidden aria-label="Completar cadastro"></section>';
    const form=$('#prodPendentesBusca'),resumo=$('#prodPendentesResumo'),
      tabela=$('#prodPendentesTabela'),editor=$('#prodPendenteEditor');
    let pagina=0,sequencia=0,total=0;
    async function consultar(){
      const tokenAbertura=abertura,seq=++sequencia;
      await executar(async()=>{
        const termo=trim(new FormData(form).get('busca'));
        const r=await rpc('bigmais_exp_produtos_pendentes_v1',{
          p_busca:termo||null,p_limite:25,p_pagina:pagina
        });
        if(tokenAbertura!==abertura||seq!==sequencia||aba!=='pendentes'||!form.isConnected)return;
        if(!r||!Array.isArray(r.registros)||!Number.isFinite(Number(r.total)))
          throw Error('Consulta de pendências indisponível.');
        total=Number(r.total);
        resumo.textContent=total?total+' produto(s) pendente(s) de cadastro · página '+(pagina+1)+
          ' · até 25 por página.':'Nenhum produto pendente encontrado para os filtros.';
        const t=el('table'),h=t.createTHead().insertRow(),body=t.createTBody();
        for(const coluna of ['SKU','EAN','Descrição do pedido','Unidade','Departamento','Pedidos','Situação','Ação'])
          h.append(el('th',coluna));
        for(const item of r.registros){
          const tr=body.insertRow();
          for(const v of [item.sku,item.ean,item.descricao,
            item.unidade==='KG'?'Kg':item.unidade==='UN'?'Unidade':(item.unidade||'—'),
            item.departamento||'Não informado',String(item.ocorrencias||1)])
            tr.insertCell().textContent=v||'—';
          tr.insertCell().textContent='Incompleto · não catalogado';
          const td=tr.insertCell();
          if(podeCadastrar()){
            const b=el('button','Completar cadastro','sec');b.type='button';
            b.onclick=()=>abrirPendencia(item);td.append(b);
          }else td.textContent='Aguardando responsável autorizado';
        }
        tabela.replaceChildren(t);
        $('#prodPendentesAnterior').disabled=pagina<=0;
        $('#prodPendentesProximo').disabled=(pagina+1)*25>=total;
        atualizarIndicadorPendentes(termo?null:total);
        msg('');
      });
    }
    async function abrirPendencia(item){
      if(!podeCadastrar()||aba!=='pendentes')return;
      editor.hidden=false;
      editor.innerHTML='<h4>Completar cadastro — SKU <span id="prodPendenteTituloSku"></span></h4>'+
        '<p class="nota">Dados sugeridos pelo pedido. Confira EAN, descrição, unidade e departamento antes de incluir no catálogo.</p>'+
        '<form id="prodPendenteCompletar" class="prod-filtros">'+
        '<label>SKU (fixo)<input name="sku" id="prodPendenteSku" readonly></label>'+
        '<label>EAN<input name="ean" maxlength="80" inputmode="numeric" pattern="[0-9]*"></label>'+
        '<label class="prod-largo">Descrição *<input name="descricao" maxlength="240" required></label>'+
        '<label>Unidade *<select name="unidade" required><option value="">Selecione</option>'+
        '<option value="UNIDADE">Unidade</option><option value="PESO">Kg</option></select></label>'+
        '<label>Departamento *<select name="departamento" id="prodPendenteDepartamento" required>'+
        '<option value="">Carregando departamentos…</option></select></label>'+
        '<div class="prod-cadastro-acoes"><button type="submit">Confirmar e cadastrar</button>'+
        '<button type="button" class="sec" id="prodPendenteCancelar">Cancelar</button>'+
        '<button type="button" class="sec" id="prodPendenteCriarDept">+ Novo departamento</button></div>'+
        '<div id="prodPendenteNovoDeptArea" hidden class="prod-departamento-criar">'+
        '<label>Novo departamento<input id="prodPendenteNovoDept" maxlength="120"></label>'+
        '<button type="button" id="prodPendenteSalvarDept">Adicionar departamento</button></div></form>';
      const f=$('#prodPendenteCompletar'),sel=$('#prodPendenteDepartamento'),
        novaArea=$('#prodPendenteNovoDeptArea');
      $('#prodPendenteTituloSku').textContent=item.sku;
      f.elements.sku.value=item.sku;
      f.elements.ean.value=/^\d{1,80}$/.test(trim(item.ean))?trim(item.ean):'';
      f.elements.descricao.value=trim(item.descricao);
      f.elements.unidade.value=item.unidade==='KG'||item.unidade==='PESO'?'PESO':
        item.unidade==='UN'||item.unidade==='UNIDADE'?'UNIDADE':'';
      $('#prodPendenteCancelar').onclick=()=>{editor.hidden=true;editor.replaceChildren();};
      $('#prodPendenteCriarDept').hidden=!podeDept();
      $('#prodPendenteCriarDept').onclick=()=>{if(podeDept())novaArea.hidden=!novaArea.hidden;};
      $('#prodPendenteSalvarDept').onclick=()=>{
        if(!podeDept())return msg('Não possui permissão para criar departamento.',true);
        const nome=trim($('#prodPendenteNovoDept').value).toLocaleUpperCase('pt-BR');
        if(nome.length<2||nome.length>120)return msg('Informe um departamento válido.',true);
        executar(async()=>{
          const dado=await rpc('bigmais_exp_catalogo_departamento_criar_v1',{p_nome:nome});
          if(!dado?.departamento)throw Error('Departamento não confirmado.');
          sel.add(new Option(dado.departamento,dado.departamento));
          sel.value=dado.departamento;
          novaArea.hidden=true;msg('Departamento incluído. Conclua o cadastro do produto.');
        });
      };
      f.onsubmit=e=>{
        e.preventDefault();if(!podeCadastrar())return;
        let dados;try{dados=validarProduto(Object.fromEntries(new FormData(f).entries()));}
        catch(err){return msg(err.message,true);}
        if(dados.sku!==item.sku)return msg('O SKU de origem não pode ser alterado.',true);
        if(!confirm('Cadastrar definitivamente o SKU '+dados.sku+' no catálogo oficial? Os pedidos existentes não serão alterados.'))return;
        executar(async()=>{
          const resultado=await rpc('bigmais_exp_produto_pendente_concluir_v1',{
            p_sku:dados.sku,p_ean:dados.ean,p_descricao:dados.descricao,
            p_unidade:dados.unidade,p_departamento:dados.departamento
          });
          if(!resultado?.sucesso||resultado.inseridos!==1)throw Error('Inclusão não confirmada.');
          editor.hidden=true;
          msg('SKU '+dados.sku+' cadastrado. A pendência será removida da lista.');
          setTimeout(()=>{if(aba==='pendentes'&&form.isConnected)consultar();},0);
        });
      };
      await executar(async()=>{
        const tokenAbertura=abertura;
        const dado=await carregarFiltrosCatalogo();
        if(tokenAbertura!==abertura||!editor.isConnected||editor.hidden||!f.isConnected)return;
        if(!Array.isArray(dado?.departamentos))throw Error('Departamentos indisponíveis.');
        sel.replaceChildren(new Option('Selecione o departamento',''));
        for(const dep of dado.departamentos)
          if(typeof dep==='string'&&dep.length>=2&&dep.length<=120)
            sel.add(new Option(dep,dep));
        const sugerido=trim(item.departamento).toLocaleUpperCase('pt-BR');
        if(sugerido&&[...sel.options].some(x=>x.value===sugerido))
          sel.value=sugerido;
        if(!sel.value)msg('Departamento ausente ou não reconhecido. Selecione o correto antes de salvar.');
      });
      editor.scrollIntoView({block:'nearest',behavior:'smooth'});
    }
    form.onsubmit=e=>{e.preventDefault();pagina=0;editor.hidden=true;consultar();};
    $('#prodPendentesLimpar').onclick=()=>{form.reset();pagina=0;editor.hidden=true;consultar();};
    $('#prodPendentesAnterior').onclick=()=>{if(pagina>0){pagina--;editor.hidden=true;consultar();}};
    $('#prodPendentesProximo').onclick=()=>{if((pagina+1)*25<total){pagina++;editor.hidden=true;consultar();}};
    consultar();
  }

  async function carregarCesta(id) {
    const r=await rpc('bigmais_exp_cestas_consultar_v1',{p_produto_id:id});
    if(!r||!Array.isArray(r.itens))throw Error('Cesta indisponível.');
    cesta=r;itens=r.itens.map(x=>({...x}));marcas.clear();
    aba='cestas';dialog.querySelectorAll('[data-prod-aba]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.prodAba==='cestas')));composicoes();msg('Composição de '+r.descricao+' carregada. Versão '+r.versao+'.');
  }
  function validarItens() {
    if(!cesta||!itens.length||itens.length>100)throw Error('Selecione uma cesta com até 100 itens.');
    return itens.map((x,i)=>{
      const descricao=trim(x.descricao_generica),q=Number(x.quantidade),p=kg(x.peso_individual_kg),v=Number(x.volumes_por_unidade);
      if(descricao.length<2||descricao.length>160||!Number.isInteger(q)||q<1||q>1000||!Number.isFinite(p)||
        p<0||p>1000||Math.abs(p*1000-Math.round(p*1000))>.000001||!Number.isInteger(v)||v<1||v>100)
        throw Error('Revise a linha '+(i+1)+': descrição, quantidade, peso unitário (kg) e volumes.');
      return {descricao_generica:descricao,quantidade:q,peso_individual_kg:p,volumes_por_unidade:v};
    });
  }
  // A capa-fardo é embalagem necessária à montagem, mas NÃO é produto/volume da cesta.
  // Mantemos a linha no cadastro legado e na impressão; apenas excluímos seus indicadores.
  const capaFardo=descricao=>/^capa\s+(?:(?:de|do)\s+)?fardo\b/i.test(trim(descricao));
  function resumoCesta(dados) {
    const produtos=dados.filter(x=>!capaFardo(x.descricao_generica));
    return {
      itens:produtos.length,
      volumes:produtos.reduce((a,x)=>a+(Number(x.quantidade)||0)*(Number(x.volumes_por_unidade)||0),0),
      peso:dados.reduce((a,x)=>a+(Number(x.quantidade)||0)*(kg(x.peso_individual_kg)||0),0),
      embalagens:dados.length-produtos.length
    };
  }
  function totais() {
    const r=resumoCesta(itens);
    return r.itens+' itens diferentes · '+r.volumes+' volumes · '+pt(r.peso)+' kg'+
      (r.embalagens?' · '+r.embalagens+' embalagem(ns) não contabilizada(s)':'');
  }
  function avisoComposicao(){
    if(!cesta)return '';
    const m=String(cesta.descricao||'').match(/\((\d+)\s*itens?\s*\/\s*(\d+)\s*volumes?\)/i);
    if(!m)return '';
    const previstosItens=Number(m[1]),previstosVol=Number(m[2]);
    const r=resumoCesta(itens);
    if(previstosItens===r.itens&&previstosVol===r.volumes)return '';
    return 'Atenção: a descrição da cesta informa '+previstosItens+' itens e '+previstosVol+
      ' volumes, mas a composição atual possui '+r.itens+' itens e '+r.volumes+
      ' volumes (capa-fardo não contabilizada). Confira antes de imprimir.';
  }
  function desenhoItens() {
    const host=$('#prodItens'),tot=$('#prodTotais');if(!host)return;
    const aviso=$('#prodRotuloDivergente');if(aviso)aviso.textContent=avisoComposicao();
    const t=el('table'),head=t.createTHead().insertRow(),body=t.createTBody();
    for(const x of ['Descrição genérica (sem marca)','Quantidade','Peso unit. kg','Volumes por unidade','Peso total kg',''])head.append(el('th',x));
    itens.forEach((x,i)=>{
      const tr=body.insertRow();
      if(capaFardo(x.descricao_generica)){tr.classList.add('prod-item-embalagem');tr.title='Embalagem: não conta como item nem volume';}
      for(const [c,type] of [['descricao_generica','text'],['quantidade','number'],['peso_individual_kg','text'],['volumes_por_unidade','number']]){
        const input=el('input');input.type=type;input.disabled=!podeCestas();
        input.value=c==='peso_individual_kg'?(kg(x[c])>0?pt(x[c]):''):x[c];
        if(type==='number'){input.min='1';input.step='1';input.max=c==='quantidade'?'1000':'100';input.inputMode='numeric';}
        if(c==='peso_individual_kg'){
          input.inputMode='decimal';input.maxLength=10;input.placeholder='0,000';
          input.className='prod-peso-editor';
          input.autocomplete='off';
          input.title='Vírgula móvel: 1 = 0,001 kg; 12 = 0,012 kg; 150 = 0,150 kg.';
          input.addEventListener('focus',()=>input.select());
          input.addEventListener('blur',()=>{
            const valor=pesoDigitadoKg(input.value);
            if(!Number.isFinite(valor)||valor<0||valor>1000){
              input.setAttribute('aria-invalid','true');
              return msg('Peso inválido: 150 = 0,150 kg; 1500 = 1,500 kg.',true);
            }
            input.removeAttribute('aria-invalid');
            input.value=valor===0?'':pt(valor);
            x[c]=valor;
            tot.textContent=totais();
            tr.querySelector('.prod-peso').textContent=pt((Number(x.quantidade)||0)*valor);
          });
        }
        input.setAttribute('aria-label',c+' do item '+(i+1));
        input.oninput=(evento)=>{
          if(c==='peso_individual_kg'){
            // Mesmo comportamento já homologado em Devolução/Troca:
            // 1 -> 0,001; 12 -> 0,012; 150 -> 0,150; 1500 -> 1,500 kg.
            // Aplica a máscara A CADA TECLA; não espera perder o foco.
            // Ao apagar o último dígito, permite limpar o campo (sem travar em 0,000).
            const digitado=evento?.inputType?.startsWith('delete')&&/^0,0{0,3}$/.test(input.value)
              ? '' : input.value;
            const formatado=portalQuantidadeDigitada(digitado,'Kg');
            const calculado=formatado===''?0:kg(formatado);
            const valido=Number.isFinite(calculado)&&calculado>=0&&calculado<=1000
              &&/^\d{1,6},\d{3}$/.test(formatado||'0,000');
            input.setAttribute('aria-invalid',String(!valido));
            if(!valido)return;
            input.value=formatado;
            // A edição de quantidade fracionada ocorre sempre da direita para a esquerda.
            if(input.value&&input.setSelectionRange)
              input.setSelectionRange(input.value.length,input.value.length);
            x[c]=calculado;
          } else x[c]=input.value;
          marcas.clear();
          tot.textContent=totais();
          tr.querySelector('.prod-peso').textContent=pt((Number(x.quantidade)||0)*(kg(x.peso_individual_kg)||0));
          const aviso=$('#prodRotuloDivergente');if(aviso)aviso.textContent=avisoComposicao();
        };
        tr.insertCell().append(input);
      }
      const peso=tr.insertCell();peso.className='prod-peso';peso.textContent=pt((Number(x.quantidade)||0)*(kg(x.peso_individual_kg)||0));
      const td=tr.insertCell();if(podeCestas()){const excluir=el('button','Remover','sec');excluir.type='button';excluir.onclick=()=>{itens.splice(i,1);marcas.clear();desenhoItens();};td.append(excluir);}
    });
    host.replaceChildren(t);tot.textContent=totais();
    desenhoMarcas();
  }
  function desenhoMarcas() {
    const host=$('#prodMarcas');if(!host)return;
    const t=el('table'),h=t.createTHead().insertRow(),body=t.createTBody();
    for(const x of ['Item genérico','Qtd.','SKU com marca para etiqueta','Descrição conferida'])h.append(el('th',x));
    itens.forEach((x,i)=>{
      const tr=body.insertRow();tr.insertCell().textContent=x.descricao_generica||'Item '+(i+1);
      tr.insertCell().textContent=x.quantidade;
      const input=el('input');input.maxLength=80;input.value=marcas.get(i)?.sku||'';input.setAttribute('aria-label','SKU com marca do item '+(i+1));
      input.oninput=()=>{marcas.delete(i);tr.lastChild.textContent='Pendente de conferência';};
      tr.insertCell().append(input);tr.insertCell().textContent=marcas.get(i)?.descricao||'Pendente de conferência';
    });
    host.replaceChildren(t);
  }
  function composicoes() {
    corpo.innerHTML='<form id="prodAbrirCesta" class="prod-filtros prod-busca-cesta"><label class="prod-largo">Buscar cesta pelo nome ou SKU<input id="prodCestaSku" maxlength="160" placeholder="Ex.: Cesta básica ou SKU cadastrado" autocomplete="off"></label><button type="submit">Buscar cesta</button></form><div id="prodResultadoCestas" class="prod-resultado-cestas" aria-live="polite"></div><div id="prodCestasLista" class="prod-cestas-existentes"></div><h3>Composição genérica da cesta</h3><div id="prodDetalhe"></div>';
    const form=$('#prodAbrirCesta'),resultados=$('#prodResultadoCestas');
    form.onsubmit=e=>{
      e.preventDefault();
      const termo=trim($('#prodCestaSku').value);
      if(!termo)return msg('Digite um nome ou SKU para encontrar a cesta.',true);
      executar(async()=>{
        const r=await rpc('bigmais_exp_consultar_catalogo_v2',{
          p_modo:'TODOS',p_busca:termo,p_departamento:null,p_unidade:null,p_limite:60,
          p_cursor_descricao:null,p_cursor_sku:null,p_cursor_id:null
        });
        if(!r||!Array.isArray(r.registros))throw Error('Busca de cestas indisponível.');
        // Não confundir um produto comum com uma cesta: composição só para cesta, kit ou combo.
        const candidatos=r.registros.filter(p=>/\b(cestas?|kits?|combos?)\b/i.test(p.descricao||''));
        resultados.replaceChildren();
        if(!candidatos.length){
          resultados.append(el('p','Nenhuma cesta encontrada. Pesquise por cesta, cestas, kit, combo ou pelo SKU exato.','nota'));
          msg('A busca por cesta também aceita nomes, não apenas números de SKU.');return;
        }
        const lista=el('div',null,'prod-cesta-resultados');
        lista.append(el('p',candidatos.length+' cesta(s) encontradas. Selecione a composição desejada.','nota'));
        const tabela=el('table'),head=tabela.createTHead().insertRow(),body=tabela.createTBody();
        for(const c of ['SKU','Descrição','Ação'])head.append(el('th',c));
        for(const item of candidatos) {
          const linha=body.insertRow();
          linha.insertCell().textContent=item.sku;
          linha.insertCell().textContent=item.descricao;
          const b=el('button','Abrir composição','sec');b.type='button';
          b.onclick=()=>executar(()=>carregarCesta(item.id));
          linha.insertCell().append(b);
        }
        lista.append(tabela);resultados.append(lista);
        msg(r.total>60?'Mostrando as primeiras 60 correspondências. Refine o nome para localizar outras.':'');
      });
    };
    if(!cesta){
      $('#prodDetalhe').textContent='Busque por nome ou SKU e selecione a cesta antes de cadastrar sua composição.';
      executar(async()=>{
        const d=await rpc('bigmais_exp_cestas_listar_v1',{p_busca:null});
        if(!Array.isArray(d))throw Error('Não foi possível consultar as composições cadastradas.');
        const box=$('#prodCestasLista');if(!box)return;
        box.replaceChildren(el('p',d.length?'Composições já cadastradas:':'Ainda não existem composições cadastradas. Busque uma cesta acima para criar a primeira.','nota'));
        for(const item of d.slice(0,60)){
          const b=el('button',item.sku+' · '+item.descricao,'sec');
          b.type='button';b.onclick=()=>executar(()=>carregarCesta(item.produto_id));
          box.append(b);
        }
      });
      return;
    }
    $('#prodCestaSku').value=cesta.descricao;
    const detalhe=$('#prodDetalhe');
    detalhe.innerHTML='<p class="prod-cesta-nome" id="prodNomeCesta"></p><p class="prod-totais" id="prodTotais"></p><p class="prod-alerta-composicao" id="prodRotuloDivergente" role="status"></p><div class="prod-tabela tableWrap" id="prodItens"></div><div class="prod-acoes"><button class="sec" type="button" id="prodAdicionar">+ Adicionar item</button><button type="button" id="prodSalvar">Salvar composição</button></div><h3>Etiquetas — produtos com marca apenas para impressão</h3><p class="nota">Após montar fisicamente as cestas, informe e confira o SKU da marca utilizada para cada componente. Esses SKUs não serão salvos na composição.</p><div class="prod-impressao" id="prodMarcas"></div><div class="prod-etiquetas-acoes"><label class="prod-qtd-etiquetas">Quantidade de cestas / etiquetas<input type="number" min="1" max="100" step="1" value="1" id="prodQtd"></label><label class="prod-modo-etiqueta">Conteúdo da impressão<select id="prodTipoImpressao"><option value="generica">Composição genérica — sem marcas</option><option value="marcas">Produtos efetivos — com marcas</option></select></label><div class="prod-etiquetas-botoes"><button type="button" id="prodConferir">Conferir SKUs</button><button type="button" class="sec" id="prodA4">Imprimir A4</button><button type="button" class="sec" id="prodArgox">Etiquetas Argox</button></div></div>';
    $('#prodNomeCesta').textContent=cesta.descricao+' · SKU '+cesta.sku+' · versão '+cesta.versao;
    $('#prodAdicionar').hidden=!podeCestas();$('#prodSalvar').hidden=!podeCestas();
    $('#prodAdicionar').onclick=()=>{itens.push({descricao_generica:'',quantidade:1,peso_individual_kg:0,volumes_por_unidade:1});marcas.clear();desenhoItens();};
    $('#prodSalvar').onclick=()=>{
      let dados;try{dados=validarItens();}catch(err){return msg(err.message,true);}
      if(!confirm('Atualizar composição genérica da cesta '+cesta.sku+'? Os pedidos existentes não serão alterados.'))return;
      executar(async()=>{
        const r=await rpc('bigmais_exp_cestas_gravar_v1',{p_produto_id:cesta.produto_id,p_versao:cesta.versao,p_itens:dados});
        if(!r?.sucesso)throw Error('Gravação não confirmada.');
        cesta.versao=r.versao;marcas.clear();desenhoMarcas();
        $('#prodNomeCesta').textContent=cesta.descricao+' · SKU '+cesta.sku+' · versão '+cesta.versao;
        const resumo=resumoCesta(dados);
        msg('Composição salva: '+resumo.itens+' itens · '+resumo.volumes+' volumes · '+pt(resumo.peso)+' kg. A capa-fardo é embalagem, não contabilizada.');
      });
    };
    $('#prodConferir').hidden=!podeImprimir();
    $('#prodA4').hidden=!podeImprimir();$('#prodArgox').hidden=!podeImprimir();
    $('#prodConferir').onclick=()=>executar(async()=>{
      const campos=[...$('#prodMarcas').querySelectorAll('input')],novos=new Map();
      if(!itens.length||campos.some(x=>!trim(x.value)))throw Error('Informe o SKU real de todos os itens.');
      for(let i=0;i<campos.length;i++){
        const sku=trim(campos[i].value),r=await rpc('bigmais_exp_buscar_produto',{p_tipo:'SKU',p_codigo:sku});
        if(!r?.encontrado||r.ambiguo||r.produto?.sku!==sku)throw Error('SKU inválido ou ambíguo na linha '+(i+1)+': '+sku);
        novos.set(i,{sku:r.produto.sku,descricao:r.produto.descricao});
      }
      marcas=novos;desenhoMarcas();
      msg('SKUs conferidos. A seleção de marcas vale somente para esta impressão.');
    });
    $('#prodA4').onclick=()=>imprimir(false);
    $('#prodArgox').onclick=()=>imprimir(true);
    desenhoItens();
  }
  function imprimir(argox) {
    if(!podeImprimir())return msg('Impressão não autorizada para este perfil.',true);
    let validos;try{validos=validarItens();}catch(e){return msg(e.message,true);}
    const quantidade=Number($('#prodQtd')?.value),modo=$('#prodTipoImpressao')?.value||'generica';
    if(!Number.isInteger(quantidade)||quantidade<1||quantidade>100)return msg('Informe de 1 a 100 cestas.',true);
    if(modo==='marcas'&&marcas.size!==validos.length)
      return msg('Para imprimir com marca, confira os SKUs efetivos de todos os produtos.',true);
    const conferido=modo==='marcas';
    const sortidos=validos.map((v,i)=>({
      quantidade:v.quantidade,
      sku:conferido?marcas.get(i).sku:'',
      descricao:conferido?marcas.get(i).descricao:v.descricao_generica,
      embalagem:capaFardo(v.descricao_generica)
    })).sort((a,b)=>a.descricao.localeCompare(b.descricao,'pt-BR',{sensitivity:'base'}));
    if(argox&&sortidos.length>36)return msg('Mais de 36 linhas não cabem nesta etiqueta. Utilize A4.',true);
    if(!argox&&sortidos.length>70)return msg('Mais de 70 linhas não cabem em uma folha A4.',true);
    const contagem=resumoCesta(validos),modelo=escapar(cesta.descricao),sku=escapar(cesta.sku);
    const unidade=contagem.itens+' itens · '+contagem.volumes+' volumes · '+pt(contagem.peso)+' kg por cesta';
    const lote=quantidade+' cestas · '+(contagem.volumes*quantidade)+' volumes no lote · '+pt(contagem.peso*quantidade)+' kg no lote';
    // A Argox usa linhas próprias, sem <table>/<thead>: assim os estilos
    // globais da tabela do portal (fundo alternado, cabeçalho e sombras)
    // não interferem no desenho monocromático nem repetem o cabeçalho.
    const linhasTermicas=argox?sortidos.map(x=>
      '<div class="prod-etiqueta-linha'+(x.embalagem?' prod-etiqueta-embalagem':'')+'">'+
      '<span>'+x.quantidade+'×</span>'+(conferido?'<span>'+escapar(x.sku)+'</span>':'')+
      '<span>'+escapar(x.descricao)+'</span></div>'
    ).join(''):'';
    const celulas=argox?'':sortidos.map(x=>
      '<tr'+(x.embalagem?' class="embalagem"':'')+'><td>'+x.quantidade+'×</td><td>'+
      (x.quantidade*quantidade)+'×</td><td>'+escapar(x.sku)+'</td><td>'+
      escapar(x.descricao)+'</td></tr>'
    ).join('');
    const tabela=argox?
      '<div class="prod-etiqueta-itens"><div class="prod-etiqueta-cabecalho">'+
      '<span>Qtd.</span>'+(conferido?'<span>SKU</span>':'')+'<span>Produto</span></div>'+linhasTermicas+'</div>':
      '<table class="tabela-a4"><thead><tr><th>Por cesta</th><th>Total do lote</th><th>SKU</th><th>Produto</th>'+
      '</tr></thead><tbody>'+celulas+'</tbody></table>';
    const etiqueta=n=>'<section class="prod-folha-cesta"><h1>'+modelo+'</h1><p class="prod-print-sub">'+
      (argox?'Cesta '+n+'/'+quantidade+' · SKU '+sku+' · '+(conferido?'Com marcas':'Genérica'):
        'Lista de separação · '+lote+' · SKU '+sku+' · '+(conferido?'Produtos com marca':'Composição genérica'))+
      '</p><p class="prod-print-resumo">'+(argox?
        (contagem.itens+' itens · '+contagem.volumes+' vol. · '+pt(contagem.peso)+' kg'):escapar(unidade))+'</p>'+
      tabela+(contagem.embalagens?'<p class="prod-print-nota">'+(argox?
        '* Capa-fardo: embalagem (fora dos itens e volumes).':
        '* Capa-fardo é embalagem: não integra a quantidade de itens ou volumes.')+'</p>':'')+'</section>';
    // Argox: uma etiqueta por cesta. A4: uma folha reunindo o lote inteiro.
    const tamanho=argox?'104.1mm 152.4mm':'A4';
    // Mais itens: preferir menos espaços e uma coluna SKU menor quando vazia.
    // A fonte do nome do produto nunca desce abaixo de 9pt.
    // O perfil é escolhido pela altura REAL renderizada, não pelo tamanho do texto.
    const perfis=argox?[
      {fonte:sortidos.length<=16?11.2:10.5,compacto:false},
      {fonte:10,compacto:true},
      {fonte:9.6,compacto:true},
      {fonte:9,compacto:true},
      {fonte:9,compacto:true,denso:true}
    ]:[{fonte:9.5,compacto:false}];
    function estiloDeImpressao(perfil){
      const fontePontos=perfil.fonte,fonte=fontePontos+'pt',compacto=perfil.compacto;
      const paddingLinha=perfil.denso?'0.16mm':compacto?'0.42mm':'0.65mm';
      const espacamentoLinha=perfil.denso?'1.14':compacto?'1.20':'1.24';
      const fonteTitulo=compacto?'12':'13';
      const fonteSub=compacto?'8.2':'9';
      const fonteResumo=compacto?'8.2':'9';
      const fonteNota=compacto?'7.5':'8';
      const colunas=conferido?'14% 20% minmax(0,1fr)':'14% minmax(0,1fr)';
      return '@media screen{#prodAreaImprimir{display:none!important}}'+
        '@media print{@page{size:'+tamanho+';margin:0}html,body{background:white!important;padding:0!important;margin:0!important}'+
        'body> :not(#prodAreaImprimir){display:none!important}#prodAreaImprimir{display:block!important;width:'+(argox?'104.1mm':'100%')+'!important;color:#000;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}'+
        '.prod-folha-cesta{box-sizing:border-box;width:100%;height:'+(argox?'152.4mm':'297mm')+';padding:'+(argox?(compacto?'3mm 4mm':'3.6mm 4mm'):'12mm')+';break-after:page;page-break-after:always;overflow:hidden}'+
        '.prod-folha-cesta:last-child{break-after:auto;page-break-after:auto}'+
        '.prod-folha-cesta h1{margin:0 0 '+(compacto?'0.7mm':'1.5mm')+';text-align:center;font-size:'+(argox?fonteTitulo:'17')+'pt;line-height:1.10;font-weight:800;color:#000}'+
        '.prod-print-sub{font-size:'+(argox?fonteSub:'10')+'pt;text-align:center;margin:0 0 '+(compacto?'0.4mm':'1mm')+';font-weight:700;color:#000}'+
        '.prod-print-resumo{font-size:'+(argox?fonteResumo:'9')+'pt;text-align:center;margin:0 0 '+(compacto?'0.8mm':'2mm')+';font-weight:700;color:#000}'+
        '.prod-print-nota{font-size:'+(argox?fonteNota:'8')+'pt;margin-top:'+(compacto?'0.8mm':'2mm')+';color:#000}'+
        '.prod-folha-cesta table{font-size:'+(argox?fonte:'9.5pt')+';line-height:'+(argox?'1.22':'1.17')+';border-collapse:collapse;width:100%;table-layout:fixed;color:#000}'+
        '.prod-folha-cesta :is(td,th){border-bottom:'+(argox?'0.25mm solid #000':'1px solid #ccc')+';text-align:left;vertical-align:top;padding:'+(argox?'0.45mm .45mm':'1.7mm 1mm')+';overflow-wrap:break-word;word-break:normal}'+
        '.prod-folha-cesta .tabela-argox tbody td{font-weight:600}'+
        '.prod-folha-cesta .tabela-argox th{font-weight:800;border-bottom:0.35mm solid #000}'+
        '.prod-folha-cesta .tabela-argox :is(td,th):first-child{width:12%;font-weight:800}'+
        '.prod-folha-cesta .tabela-argox :is(td,th):nth-child(2){width:18%;font-weight:800}'+
        '.prod-folha-cesta .tabela-a4 :is(td,th):first-child{width:13%;font-weight:700}'+
        '.prod-folha-cesta .tabela-a4 :is(td,th):nth-child(2){width:18%;font-weight:700}'+
        '.prod-folha-cesta .tabela-a4 :is(td,th):nth-child(3){width:16%;font-weight:700}'+
        '.prod-folha-cesta tr.embalagem{color:#4b5563}'+
        // Seletor exclusivo da Argox: monocromático, sem tabelas herdadas.
        (argox?
          '#prodAreaImprimir,#prodAreaImprimir *{background-color:#fff!important;background-image:none!important;color:#000!important;'+
          'text-shadow:none!important;box-shadow:none!important;filter:none!important;opacity:1!important;'+
          'border-radius:0!important;outline:none!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}'+
          '#prodAreaImprimir *::before,#prodAreaImprimir *::after{content:none!important;display:none!important}'+
          '#prodAreaImprimir .prod-etiqueta-itens{display:block!important;width:100%!important;border:0!important;margin:'+(compacto?'1.0mm':'2mm')+' 0 0!important;padding:0!important}'+
          '#prodAreaImprimir .prod-etiqueta-cabecalho,#prodAreaImprimir .prod-etiqueta-linha{'+
          'display:grid!important;grid-template-columns:'+colunas+'!important;'+
          'column-gap:0!important;align-items:start!important;break-inside:avoid!important;page-break-inside:avoid!important}'+
          '#prodAreaImprimir .prod-etiqueta-cabecalho{font-size:'+(compacto?'9':'9.5')+'pt!important;font-weight:800!important;'+
          'line-height:1.16!important;border:0!important;border-bottom:0.28mm solid #000!important;padding:0 0 '+(compacto?'0.35mm':'1mm')+'!important}'+
          '#prodAreaImprimir .prod-etiqueta-linha{font-size:'+fonte+'!important;line-height:'+espacamentoLinha+'!important;'+
          'font-weight:700!important;padding:'+paddingLinha+' 0!important;border:0!important;border-bottom:0.18mm solid #000!important}'+
          '#prodAreaImprimir .prod-etiqueta-cabecalho span,#prodAreaImprimir .prod-etiqueta-linha span{'+
          'display:block!important;min-width:0!important;max-width:100%!important;overflow-wrap:break-word!important;'+
          'white-space:normal!important;padding:0 0.8mm 0 0!important;margin:0!important;border:0!important}'+
          '#prodAreaImprimir .prod-etiqueta-linha span:first-child'+(conferido?',#prodAreaImprimir .prod-etiqueta-linha span:nth-child(2)':'')+'{'+
          'font-weight:800!important}'+
          '#prodAreaImprimir .prod-folha-cesta{background:#fff!important;border:0!important}'+
          '#prodAreaImprimir .prod-print-nota{font-size:'+fonteNota+'pt!important;font-weight:600!important;color:#000!important;'+
          'margin-top:'+(compacto?'0.8mm':'2mm')+'!important;line-height:1.15!important}'
         :'')+
        '.prod-folha-cesta thead{display:table-header-group}}';
    }
    // A aferição usa o próprio mecanismo de layout do navegador em um
    // documento temporário isolado, sem CSS das telas operacionais.
    // Confere o último elemento (incluindo a capa-fardo) contra a área
    // interna da etiqueta. Não imprime conteúdo truncado.
    function cabeNaEtiqueta(css){
      const frame=document.createElement('iframe');
      frame.setAttribute('aria-hidden','true');
      frame.setAttribute('tabindex','-1');
      frame.style.cssText='position:fixed;left:-12000px;top:0;width:104.1mm;height:152.4mm;'+
        'visibility:hidden;pointer-events:none;border:0;opacity:0';
      try{
        document.body.append(frame);
        const doc=frame.contentDocument;
        if(!doc)return false;
        const cssDeMedicao=css.replace('@media screen{#prodAreaImprimir{display:none!important}}','')
          .replace('@media print{','@media all{');
        doc.open();
        doc.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>'+
          cssDeMedicao+'</style></head><body><div id="prodAreaImprimir">'+
          etiqueta(quantidade)+'</div></body></html>');
        doc.close();
        const folha=doc.querySelector('.prod-folha-cesta');
        const ultimo=folha?.lastElementChild;
        if(!folha||!ultimo)return false;
        const estilo=frame.contentWindow.getComputedStyle(folha);
        const folhar=folha.getBoundingClientRect();
        const limite=folhar.bottom-parseFloat(estilo.paddingBottom)-2;
        return ultimo.getBoundingClientRect().bottom<=limite;
      }catch(_){
        return false;
      }finally{
        frame.remove();
      }
    }
    let cssFinal=estiloDeImpressao(perfis[0]);
    if(argox){
      cssFinal='';
      for(const perfil of perfis){
        const candidato=estiloDeImpressao(perfil);
        if(cabeNaEtiqueta(candidato)){cssFinal=candidato;break;}
      }
      if(!cssFinal)return msg(
        'A composição não cabe com legibilidade na etiqueta de 104,1 × 152,4 mm. '+
        'Use A4 ou reduza as descrições dos produtos antes de imprimir.',true);
    }
    const paginas=argox?Array.from({length:quantidade},(_,i)=>etiqueta(i+1)).join(''):etiqueta(1);
    const area=document.createElement('div');area.id='prodAreaImprimir';area.innerHTML=paginas;
    const estilo=document.createElement('style');estilo.id='prodEstiloImprimir';
    estilo.textContent=cssFinal;
    if(document.getElementById('prodAreaImprimir'))return msg('Há outra impressão em andamento.',true);
    document.head.append(estilo);document.body.append(area);
    let terminado=false;
    function limpar(){if(terminado)return;terminado=true;window.removeEventListener('afterprint',limpar);area.remove();estilo.remove();}
    window.addEventListener('afterprint',limpar,{once:true});
    try{window.print();}catch(e){limpar();return msg('Não foi possível imprimir: '+e.message,true);}
    setTimeout(limpar,45000);
    msg(argox?'Argox: '+quantidade+' etiquetas, uma por cesta. Imprima 1 página por folha, tamanho 104,1 × 152,4 mm, escala 100% e margens zero. Não use 2 páginas por folha.':
      'A4: uma folha para '+quantidade+' cestas, com quantidades por cesta e totais do lote.');
  }
  return {abrir(){
    if(!podeLer()||ocupado()||document.getElementById('painelProdutos')?.hidden)return false;
    if(!dialog)prepararPainel();
    // Recalcular o aviso se uma nova pessoa entrar no mesmo navegador.
    $('#prodPermissoesResumo').textContent=permissoesResumo();
    if(dialog.dataset.prodAtivo==='true')return true;
    abertura++;invalidarFiltros();cesta=null;itens=[];marcas.clear();csv=[];
    dialog.dataset.prodAtivo='true';
    selecionar('consulta');
    return true;
  },fechar(){
    if(!dialog||dialog.dataset.prodAtivo!=='true')return;
    // Invalida buscas antigas ao sair do módulo ou encerrar a sessão.
    abertura++;invalidarFiltros();dialog.dataset.prodAtivo='false';
    cesta=null;itens=[];marcas.clear();csv=[];
    if(corpo)corpo.replaceChildren();
    msg('');
  }};
}
