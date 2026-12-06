// 10.10B1. Nenhum cadastro, token adicional ou código é persistido nesta tela.
(() => {
 const reter=()=>typeof devAuthRetemTela==='function'&&devAuthRetemTela();
 let consultaPendente=false;
  const $=id=>document.getElementById(id), painel=$("painel"), status=$("status"), atualizar=$("atualizar"), codigo=$("codigo-valor");
  let ocupado=false, epoch=0, expira=0, admin=false, escrita=false, dados=null, montarPayload=null, tokenConsulta=null, pagina=1;
  function mensagem(t){status.textContent=t;if($("editor").open)$("retorno-editor-admin").textContent=t;if($("codigo-painel").open)$("retorno-codigo-admin").textContent=t;}
  function limparCodigo(){codigo.value="";$("codigo-info").textContent="";$("retorno-codigo-admin").textContent="";const d=$("codigo-painel");if(d.open)d.close();d.hidden=true;expira=0;}
  function fecharEditor(){montarPayload=null;const d=$("editor");if(d.open)d.close();$("campos").replaceChildren();$("retorno-editor-admin").textContent="";d.hidden=true;}
  function limparFila(){$("reset-painel").hidden=true;$("reset-lista").replaceChildren();$("reset-status").textContent="";}
  function ocultar(){limparFila();tokenConsulta=null;pagina=1;$("admin-kpis").replaceChildren();$("filtro-loja").replaceChildren();$("filtro-status").value="";$("filtro-busca").value="";$("usuarios-total").textContent="";$("usuarios-pagina").textContent="";$("tempo-consulta").textContent="";fecharEditor();dados=null;escrita=false;$("novos").hidden=true;admin=false;epoch++;painel.hidden=true;for(const id of ["usuarios","perfis","lojas"])$(id).replaceChildren();limparCodigo();}
  function linha(id,campos){const tr=document.createElement("tr");for(const v of campos){const td=document.createElement("td");td.textContent=String(v??"");tr.append(td);}$(id).append(tr);return tr;}
  function sessaoOk(){return admin&&dados&&(!document.hidden||reter())&&tokenConsulta&&devAuthLer()?.token===tokenConsulta;}
  function controles(){atualizar.disabled=ocupado;$("tentar-novamente-admin").disabled=ocupado;$("campos").disabled=ocupado;$("fechar-codigo-x").disabled=ocupado;$("fechar-codigo").disabled=ocupado;$("copiar").disabled=ocupado;for(const b of painel.querySelectorAll("button,input,select"))b.disabled=ocupado;$("campos").querySelector(".sol-permissoes-admin-dev")?.dispatchEvent(new Event("atualizar-permissoes"));$("usuarios-anterior").disabled=ocupado||pagina<=1;$("usuarios-proxima").disabled=ocupado||!sessaoOk()||pagina>=devCadastros.pagina(filtrados(),pagina).paginas;}
  function filtrados(){return devCadastros.usuarios(dados?.usuarios||[],{status:$("filtro-status").value,loja:$("filtro-loja").value,busca:$("filtro-busca").value});}
  function prepararFiltros(){for(const [label,v] of devCadastros.indicadores(dados)){const d=document.createElement("div"),l=document.createElement("span"),n=document.createElement("strong");l.textContent=label;n.textContent=String(v);d.append(l,n);$("admin-kpis").append(d);}for(const v of ["",...portalRotulosLojas(dados.lojas.filter(l=>/^\d{1,6}$/.test(l.numero)&&!/^admin/i.test(l.nome)).map(l=>/^loja\s/i.test(l.nome)?l.nome:"Loja "+l.numero+" - "+l.nome),devCadastros.unicas(dados.usuarios))]){const o=document.createElement("option");o.value=v;o.textContent=v||"Todas";$("filtro-loja").append(o);}}
  function renderUsuarios(){if(!sessaoOk())return;const ls=filtrados(),p=devCadastros.pagina(ls,pagina);pagina=p.atual;$("usuarios").replaceChildren();$("usuarios-total").textContent=ls.length+" usuário(s) no filtro";$("usuarios-pagina").textContent="Página "+p.atual+" de "+p.paginas;
      for(const u of p.itens){const tr=linha("usuarios",[u.usuarioId,u.nome,u.lojas,u.cargo,u.cadastrado?"Definida pelo usuário":"Sem senha",u.status]),td=document.createElement("td");if(u.status==="Ativo"){const b=document.createElement("button");b.type="button";b.textContent=u.cadastrado?"Liberar nova senha":"Primeiro acesso";b.className="btn-neutro-dev";b.addEventListener("click",()=>emitir(u));td.append(b);}else td.textContent="Inativo";if(escrita&&u.editavel)td.prepend(botao("Editar",()=>editor("usuario",u)));tr.append(td);for(const i of [2,4,5]){const cell=tr.children[i],valores=i===2?String(cell.textContent).split(',').map(v=>v.trim()).filter(Boolean):[cell.textContent];cell.replaceChildren();for(const v of valores){const tag=document.createElement("span");tag.className=i===5?"situacao-dev":"tag-admin-original";tag.dataset.situacao=i===5?u.status:"";tag.textContent=v;cell.append(tag);}}}
controles();}
  function mudarFiltro(){if(ocupado)return;pagina=1;renderUsuarios();}

  function atual(s,e){return epoch===e&&devAuthLer()?.token===s.token&&(!document.hidden||reter());}
  async function carregar(){
    if(ocupado)return;if(document.hidden){consultaPendente=reter();return;}consultaPendente=false;const manter=sessaoOk(),loja=manter?$("filtro-loja").value:"";if(!manter)ocultar();else{fecharEditor();limparCodigo();limparFila();}ocupado=true;controles();mensagem("Verificando autorização no servidor...");const s=devAuthLer(),e=epoch,inicio=performance.now();let falha=false;
    try{
      if(!s){location.replace("../index.html?sessao=encerrada");return;}
      // listarUsuarios valida token e Admin no servidor; não repetir sessaoAtual.
      atualizar.hidden=false;$("tentar-novamente-admin").hidden=true;
      const r=await devAuthPost({acao:"listarUsuarios",token:s.token},()=>{if(atual(s,e))mensagem(manter?"Consulta demorando. Exibindo os últimos dados confirmados; aguarde ou tente novamente após o limite de 20 s.":"Servidor demorando a responder. A consulta será encerrada após 20 s se não houver retorno.");});if(!atual(s,e))return;
      if(!r.sucesso||![r.usuarios,r.perfis,r.lojas].every(Array.isArray)){falha=true;ocultar();mensagem("Acesso negado ou administração indisponível. Confira sua sessão e a habilitação no Apps Script.");return;}
      for(const id of ["perfis","lojas","admin-kpis","filtro-loja"])$(id).replaceChildren();dados=r;escrita=r.escritasLiberadas===true;$("novos").hidden=!escrita;for(const id of ["novo-usuario","novo-perfil","nova-loja"])$(id).hidden=!escrita;$("escrita-status").textContent=escrita?"Edição liberada conforme as permissões administrativas.":"Edição desabilitada no servidor.";
      for(const f of r.perfis){const tr=linha("perfis",[f.nome,'Nível '+f.nivel,'']);const cel=tr.children[2];for(const [k,v] of [['solicitacoes','DEV / TRC / EST'],['entregas','Entregas'],['producao','Atividades operacionais'],['criarUsuarios','Usuários']])if(f[k]===true){const tag=document.createElement("span");tag.className="tag-admin-original";tag.textContent=v;cel.append(tag);}if(!cel.children.length)cel.textContent='—';if(f.solicitacoes&&f.permissoesSolicitacoes){const nota=document.createElement('small');nota.className='resumo-permissoes-admin-dev';nota.textContent='Solicitações: '+solPermRotulos.filter(([k])=>f.permissoesSolicitacoes[k]===true).map(([,t])=>t).join(' · ');if(!solPermRotulos.some(([k])=>f.permissoesSolicitacoes[k]===true))nota.textContent='Solicitações: somente consulta';cel.append(nota);}acoes(tr,f,"perfil");}
      for(const l of r.lojas){const tr=linha("lojas",[l.numero,l.nome,l.endereco||"—",portalFormatarDocumento(l.cnpj)||"—"]);acoes(tr,l,"loja");}
      admin=true;tokenConsulta=s.token;prepararFiltros();if([...$("filtro-loja").children].some(o=>o.value===loja))$("filtro-loja").value=loja;painel.hidden=false;renderUsuarios();mensagem("Cadastros conferidos no servidor.");$("tempo-consulta").textContent="Última consulta: "+((performance.now()-inicio)/1000).toFixed(2).replace(".",",")+" s"+(Number.isFinite(r.temposServidor?.total_ms)?" · servidor "+(r.temposServidor.total_ms/1000).toFixed(2).replace(".",",")+" s":"")+" (1 requisição).";$("tempo-consulta").textContent+=(r.temposServidor?.lote_ativo===1?" · leitura em lote":r.temposServidor?.lote_fallback===1?" · leitura convencional (retorno)":"");
    }catch(_){if(atual(s,e)){falha=true;ocultar();}mensagem("Não foi possível consultar a administração. Verifique a conexão e atualize.");atualizar.hidden=false;}
    finally{ocupado=false;$("tentar-novamente-admin").hidden=!falha;controles();if(!falha&&epoch!==e&&!document.hidden)carregar();}
  }
  function mostrarFila(r){
    limparFila();$("reset-painel").hidden=false;$("reset-status").textContent=r.solicitacoes.length+" pedido(s) pendente(s)";
    for(const p of r.solicitacoes){const cadastrado=dados.usuarios.find(x=>x.usuarioId===p.usuarioId);const tr=linha("reset-lista",[p.usuarioId,cadastrado?.nome||"—",cadastrado?.lojas||"—",new Date(p.solicitadoEm).toLocaleString("pt-BR")]),td=document.createElement("td");
      const u=cadastrado?.status==="Ativo"&&cadastrado?.cadastrado===true?cadastrado:null;
      if(u)td.append(botao("Emitir código",()=>emitir(u,true)));
      td.append(botao("Marcar atendida",()=>encerrarFila(p,"Atendida")),botao("Recusar",()=>encerrarFila(p,"Recusada")));tr.append(td);
    }
  }
  async function consultarFila(){if(ocupado||!sessaoOk())return;const s=devAuthLer(),e=epoch;limparFila();limparCodigo();ocupado=true;controles();$("reset-status").textContent="Consultando...";
    try{const r=await devAuthPost({acao:"listarRedefinicoesDev",token:s.token});if(!atual(s,e))return;if(r.sucesso&&Array.isArray(r.solicitacoes))mostrarFila(r);else $("reset-status").textContent="Fila indisponível. Confira a habilitação e a sessão.";}
    catch(_){if(atual(s,e))$("reset-status").textContent="Não foi possível consultar a fila.";}
    finally{ocupado=false;controles();if(epoch!==e&&(!document.hidden||reter())&&devAuthLer()?.token!==s?.token)carregar();}
  }
  async function encerrarFila(p,status){if(ocupado||!sessaoOk()||!window.confirm(status==="Atendida"?"Confirma que verificou o titular e entregou o código por canal confiável? Isso não confirma que a senha foi alterada.":"Recusar este pedido sem alterar a conta?"))return;
    const s=devAuthLer(),e=epoch;limparFila();limparCodigo();ocupado=true;controles();$("reset-status").textContent="Encerrando...";let recarregar=false;
    try{const r=await devAuthPost({acao:"encerrarRedefinicaoDev",token:s.token,id:p.id,status});if(!atual(s,e))return;recarregar=r.sucesso===true;if(!recarregar)$("reset-status").textContent="Não foi possível confirmar. Consulte a fila antes de repetir.";}
    catch(_){if(atual(s,e))$("reset-status").textContent="Resultado indeterminado. Consulte a fila antes de repetir.";}
    finally{ocupado=false;controles();if(epoch!==e&&(!document.hidden||reter())&&devAuthLer()?.token!==s?.token)carregar();else if(recarregar)consultarFila();}
  }
  $("reset-atualizar").addEventListener("click",consultarFila);$("reset-fechar").addEventListener("click",limparFila);
  function botao(txt,fn){const b=document.createElement("button");b.type="button";b.textContent=txt;b.className=["Excluir","Recusar"].includes(txt)?"acao-risco-dev":txt==="Marcar atendida"?"acao-confirmar-dev":"acao-auxiliar-dev";b.addEventListener("click",fn);return b;}
  function acoes(tr,obj,tipo){const td=document.createElement("td");if(escrita&&obj.editavel){td.append(botao("Editar",()=>editor(tipo,obj)),botao("Excluir",()=>gravar({acao:tipo==="perfil"?"excluirPerfil":"excluirLoja",id:obj.id},"Excluir este cadastro?")));}else td.textContent="Preservado";tr.append(td);}
  const slug=v=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
  function campo(nome,valor="",opts={}){const l=document.createElement("label"),e=document.createElement(opts.opcoes?"select":"input");l.textContent=nome+(opts.required&&!opts.fixo?" *":"");l.className="campo-admin-dev";if(opts.cheio||opts.multiple)l.className+=" campo-cheio-admin-dev";
    if(opts.opcoes){e.multiple=!!opts.multiple;for(const v of opts.opcoes){const o=document.createElement("option");o.value=v;o.textContent=v;o.selected=Array.isArray(valor)?valor.includes(v):v===valor;e.append(o);}}
    else{e.type=opts.tipo||"text";if(e.type==="checkbox"){l.className="check check-permissao-admin-dev";e.checked=!!valor;}else{e.value=valor;e.readOnly=!!opts.fixo;if(opts.pattern)e.pattern=opts.pattern;if(opts.pattern==="[1-5]"){e.inputMode="numeric";e.dataset.digitos="true";}if(opts.pattern==="[0-9]{1,6}"){e.inputMode="numeric";e.dataset.digitos="true";e.maxLength=6;}if(opts.max)e.maxLength=opts.max;if(opts.min!==undefined)e.min=opts.min;if(opts.limite!==undefined)e.max=opts.limite;}}
    e.required=!!opts.required;l.append(e);$("campos").append(l);return e;
  }
  const solPermRotulos=[['criar','Criar solicitações'],['editar','Editar solicitações e estornos'],['concluirDevTrc','Concluir devoluções e trocas'],['cancelar','Cancelar solicitações'],['criarEstorno','Criar estornos'],['encaminharFinanceiro','Encaminhar estornos ao Financeiro'],['concluirEstorno','Concluir estornos'],['reabrir','Reabrir solicitações'],['cancelarFinanceiro','Cancelar estornos aguardando Financeiro']];
  function editor(tipo,obj=null){if(ocupado||!sessaoOk()||!escrita)return;fecharEditor();limparCodigo();$("editor-titulo").textContent=(obj?"Editar ":tipo==="loja"?"Nova ":"Novo ")+({usuario:"usuário",perfil:"perfil",loja:"loja"}[tipo])+"";
    if(tipo==="usuario"){
      const id=campo("Login",obj?.usuarioId||"",{fixo:!!obj,required:true,pattern:"[a-z0-9][a-z0-9._@-]{0,119}"});
      const nome=campo("Nome",obj?.nome||"",{required:true,max:160});
      const perfis=dados.perfis.filter(f=>!['admin','administrador'].includes(slug(f.nome))).map(f=>f.nome);
      const cargo=campo("Perfil",obj?.cargo||"",{opcoes:perfis,required:true});
      const rotulos=dados.lojas.filter(l=>/^\d{1,6}$/.test(l.numero)&&!['admin','admin (geral)'].includes(l.nome.toLowerCase())).map(l=>/^loja\s/i.test(l.nome)?l.nome:"Loja "+l.numero+" - "+l.nome);
      const st=campo("Situação",obj?.status||"Ativo",{opcoes:["Ativo","Inativo"],required:true});
      const selecionadas=new Set(obj?obj.lojas.split(',').map(x=>x.trim()):[]), caixas=[];
      const grupo=document.createElement("fieldset");grupo.className="lojas-check-admin-dev campo-cheio-admin-dev";const legenda=document.createElement("legend");legenda.textContent="Lojas vinculadas (marque uma ou mais) *";grupo.append(legenda);
      for(const rotulo of rotulos){const l=document.createElement("label"),c=document.createElement("input"),texto=document.createElement("span");c.type="checkbox";c.value=rotulo;c.checked=[...selecionadas].some(l=>l===rotulo||(portalChaveLoja(l)&&portalChaveLoja(l)===portalChaveLoja(rotulo)));texto.textContent=rotulo;l.append(c,texto);grupo.append(l);caixas.push(c);}$('campos').append(grupo);
      montarPayload=()=>{const lojas=caixas.filter(c=>c.checked).map(c=>c.value);if(!lojas.length){mensagem("Marque pelo menos uma loja.");return null;}if(!nome.value.trim()){mensagem("Informe um nome.");nome.focus();return null;}if(!cargo.value){mensagem("Selecione um perfil.");cargo.focus();return null;}return {acao:"salvarUsuarioAdmin",modo:obj?"editar":"criar",usuario:{usuarioId:id.value.trim(),nome:nome.value.trim(),cargo:cargo.value,lojas,status:st.value}};};
    }else if(tipo==="perfil"){
      const nome=campo("Nome",obj?.nome||"",{fixo:!!obj,required:true,max:80});const nivel=campo("Nível (1 a 5)",obj?.nivel||1,{pattern:"[1-5]",max:1,required:true});
      const sol=campo("Solicitações",obj?.solicitacoes,{tipo:"checkbox"}),ent=campo("Entregas",obj?.entregas,{tipo:"checkbox"}),prod=campo("Atividades operacionais",obj?.producao,{tipo:"checkbox"});
      const grupo=document.createElement('fieldset');
      grupo.className='sol-permissoes-admin-dev campo-cheio-admin-dev';
      const legend=document.createElement('legend');legend.textContent='Permissões de solicitações';grupo.append(legend);
      const nota=document.createElement('p');nota.className='note';nota.textContent='O módulo Solicitações libera a consulta. Selecione abaixo as operações permitidas para este perfil.';grupo.append(nota);
      const caixas={}, grade=document.createElement('div');grade.className='sol-permissoes-grupos';grupo.append(grade);
      const financeiros=new Set(['criarEstorno','encaminharFinanceiro','concluirEstorno','cancelarFinanceiro']);
      for(const [titulo,financeiro] of [['Operações gerais',false],['Operações financeiras',true]]){
        const sub=document.createElement('div'),h=document.createElement('h3'),g=document.createElement('div');
        sub.className='sol-permissoes-subgrupo';h.textContent=titulo;g.className='sol-permissoes-grade';sub.append(h,g);grade.append(sub);
        for(const [k,t] of solPermRotulos.filter(([k])=>financeiros.has(k)===financeiro)){
          const l=document.createElement('label'),c=document.createElement('input'),span=document.createElement('span');
          l.className='check check-permissao-admin-dev';c.type='checkbox';c.checked=obj?.permissoesSolicitacoes?.[k]===true;span.textContent=t;l.append(c,span);g.append(l);caixas[k]=c;
        }
      }
      const ajuda=document.createElement('p');ajuda.className='note sol-permissoes-ajuda';ajuda.textContent='Para cancelar estornos aguardando Financeiro, habilite também Cancelar solicitações.';grade.append(ajuda);
      const atualizarPerm=()=>{grade.hidden=!sol.checked;caixas.cancelarFinanceiro.disabled=ocupado||!caixas.cancelar.checked;};
      sol.addEventListener('change',atualizarPerm);caixas.cancelar.addEventListener('change',atualizarPerm);grupo.addEventListener('atualizar-permissoes',atualizarPerm);$('campos').append(grupo);atualizarPerm();
      montarPayload=()=>{if(!nome.value.trim()||!Number.isInteger(Number(nivel.value))||Number(nivel.value)<1||Number(nivel.value)>5){mensagem("Informe nome e nível inteiro de 1 a 5.");return null;}return ({acao:"salvarPerfil",modo:obj?"editar":"criar",perfil:{id:obj?.id||slug(nome.value),nome:nome.value.trim(),nivel:Number(nivel.value),protegido:false,solicitacoes:sol.checked,entregas:ent.checked,producao:prod.checked,criarUsuarios:false,permissoesSolicitacoes:Object.fromEntries(solPermRotulos.map(([k])=>[k,sol.checked&&caixas[k].checked&&(k!=="cancelarFinanceiro"||caixas.cancelar.checked)]))}});};
    }else{
      const numero=campo("Número da loja",obj?.numero||"",{fixo:!!obj,pattern:"[0-9]{1,6}",required:true});const nome=campo("Nome",obj?.nome||"",{fixo:!!obj,required:true,max:120});const cnpj=campo("CNPJ (opcional)",obj?.cnpj||"",{max:18});cnpj.dataset.documento="cnpj";cnpj.placeholder="00.000.000/0000-00";portalMascaraCNPJ(cnpj);cnpj.addEventListener("input",()=>portalMascaraCNPJ(cnpj));const endereco=campo("Endereço (opcional)",obj?.endereco||"",{max:300,cheio:true});
      montarPayload=()=>{if(cnpj.value&&!portalValidarCNPJReal(cnpj.value)){cnpj.setCustomValidity("Informe um CNPJ válido.");cnpj.reportValidity();return null;}if(!nome.value.trim()||!/^\d{1,6}$/.test(numero.value)){mensagem("Informe número e nome da loja.");return null;}return ({acao:"salvarLoja",modo:obj?"editar":"criar",loja:{id:obj?.id||"loja-"+numero.value,numero:numero.value,nome:nome.value.trim(),endereco:endereco.value.trim(),cnpj:cnpj.value.trim()}});};
    }const d=$("editor");d.hidden=false;d.showModal();d.scrollTop=0;$("editor-titulo").focus();controles();
  }
  async function gravar(p,confirmacao){if(ocupado||!sessaoOk()||!escrita||(["excluirPerfil","excluirLoja"].includes(p.acao)&&!window.confirm(confirmacao)))return;const s=devAuthLer();if(!s){ocultar();location.replace("../index.html?sessao=encerrada");return;}limparCodigo();ocupado=true;controles();const e=epoch,inicio=performance.now();mensagem("Salvando no servidor...");let recarregar=false;
    try{const r=await devAuthPost({...p,token:s.token});if(!atual(s,e))return;if(r.sucesso){recarregar=true;$("tempo-gravacao").textContent="Última gravação: "+((performance.now()-inicio)/1000).toFixed(2).replace(".",",")+" s (sem a consulta seguinte).";mensagem("Cadastro salvo.");}else if(r.incerto){ocultar();mensagem("Resultado indeterminado. Atualize os cadastros antes de repetir.");}else mensagem("Operação recusada. Confira os campos, permissões e vínculos.");}
    catch(_){ocultar();mensagem("Não foi possível confirmar a gravação. Atualize os cadastros antes de repetir.");}
    finally{ocupado=false;controles();if(recarregar||(epoch!==e&&(!document.hidden||reter())&&admin))carregar();}
  }
  $("novo-usuario").addEventListener("click",()=>editor("usuario"));$("novo-perfil").addEventListener("click",()=>editor("perfil"));$("nova-loja").addEventListener("click",()=>editor("loja"));const cancelarEditor=()=>{if(!ocupado)fecharEditor();};$("cancelar-edicao").addEventListener("click",cancelarEditor);$("fechar-editor-admin").addEventListener("click",cancelarEditor);$("editor").addEventListener("cancel",e=>{e.preventDefault();cancelarEditor();});
  $("form-editor").addEventListener("submit",e=>{e.preventDefault();if(montarPayload){const p=montarPayload();if(p)gravar(p,"Salvar este cadastro?");}});
  async function emitir(u,daFila=false){
    if(ocupado||!sessaoOk())return;const s=devAuthLer();if(!s){ocultar();location.replace("../index.html?sessao=encerrada");return;}
    if(!window.confirm((daFila?"Você verificou a identidade do titular por canal conhecido? ":"")+"Gerar um código de uso único para "+u.usuarioId+"?"))return;
    limparCodigo();ocupado=true;controles();const e=epoch;mensagem("Emitindo código...");
    try{
      const r=await devAuthPost({acao:"emitirCodigoAcesso",token:s.token,usuarioId:u.usuarioId,finalidade:u.cadastrado?"redefinicao":"primeiro-acesso"});
      if(!atual(s,e))return;
      if(!r.sucesso){mensagem(r.incerto?"Resultado indeterminado. Confira antes de emitir outro código.":"Código não emitido ou operação indisponível. Atualize os cadastros.");return;}
      const fim=Date.parse(r.expiraEm);if(!devAuthTokenValido(r.codigo)||!(fim>Date.now())){mensagem("Resposta inválida. Confira antes de repetir.");return;}
      if(typeof devAuthModuloVisivel==='function'&&!devAuthModuloVisivel()){mensagem("Código emitido enquanto a tela estava oculta. Por segurança não foi exibido.");return;}expira=fim;codigo.value=r.codigo;$("codigo-info").textContent=u.usuarioId+" — válido até "+new Date(fim).toLocaleString("pt-BR");$("codigo-painel").hidden=false;$("codigo-painel").showModal();mensagem("Código emitido. Copie e entregue somente ao titular.");codigo.focus();codigo.select();
    }catch(_){mensagem("Não foi possível confirmar a emissão. Não repita automaticamente.");}
    finally{ocupado=false;controles();if(epoch!==e&&(!document.hidden||reter())&&devAuthLer()?.token!==s?.token)carregar();}
  }
  $("copiar").addEventListener("click",async()=>{if(!sessaoOk()||!codigo.value||Date.now()>=expira){limparCodigo();return;}try{await navigator.clipboard.writeText(codigo.value);mensagem("Código copiado. Não compartilhe com terceiros.");}catch(_){codigo.focus();codigo.select();mensagem("Selecione e copie o código manualmente.");}});
  $("fechar-codigo").addEventListener("click",limparCodigo);$("fechar-codigo-x").addEventListener("click",limparCodigo);$("codigo-painel").addEventListener("cancel",e=>{e.preventDefault();limparCodigo();});atualizar.addEventListener("click",carregar);$("tentar-novamente-admin").addEventListener("click",carregar);
  window.addEventListener("pagehide",ocultar);window.addEventListener("pageshow",e=>{if(e.persisted)carregar();});
  // Alternar de janela/aba não descarta rascunhos nem interrompe respostas em curso.
 document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(!devAuthLer()||(tokenConsulta&&devAuthLer()?.token!==tokenConsulta)){ocultar();location.replace('../index.html?sessao=encerrada');return;}if(!dados||consultaPendente)carregar();});
  setInterval(()=>{if(expira&&Date.now()>=expira)limparCodigo();if((!document.hidden||reter())&&(!devAuthLer()||(tokenConsulta&&devAuthLer()?.token!==tokenConsulta))){ocultar();location.replace("../index.html?sessao=encerrada");}},1000);
  for(const id of ["filtro-status","filtro-loja"])$(id).addEventListener("change",mudarFiltro);$("filtro-busca").addEventListener("input",mudarFiltro);$("limpar-filtros").addEventListener("click",()=>{for(const id of ["filtro-status","filtro-loja","filtro-busca"])$(id).value="";mudarFiltro();});$("usuarios-anterior").addEventListener("click",()=>{if(!ocupado){pagina--;renderUsuarios();}});$("usuarios-proxima").addEventListener("click",()=>{if(!ocupado){pagina++;renderUsuarios();}});
  $("versao").textContent="Portal Bigmais em Casa • "+VERSAO_PORTAL;carregar();
})();
