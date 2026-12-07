'use strict';
// Sessão por aba: somente token temporário e identificação mínima; nunca senha ou dados de operação.
const BASE = 'https://vhjmucuhtgljqskxuhim.supabase.co';
const $ = id => document.getElementById(id);
const histPeopleDev2=new Map();let rhPreviewDev2=null;
let funcaoEnt59='';
const atualizacao6={emCurso:false,ultimaTentativa:new Map(),ultimas:new Map(),sessao:null};
const labels = {DEV:'Devolução',TRC:'Troca',EST:'Estorno'};
let scopeCtx=null;
let doc53Ctx=null;
let func48Rows=[],func48Ctx=null,conta48Modelos=[],funcPageDev3=0;
let key = '', token = '', busy = false, email = '', filters = null, cursors = [null], next = null, expiryTimer, permissions = null, selected = null, fiscalSelected = null;
function msg(text='', error=false){const m=$('mensagem');if($('acesso').hidden)$('mensagemOrigem57').after(m);else $('login').before(m);m.textContent=text;m.classList.toggle('erro',error);}
function setBusy(v){busy=v;if($('atualizarDados6'))$('atualizarDados6').disabled=v||atualizacao6.emCurso;syncEstMenuDev5();syncDoc53();syncCad();syncAc();syncMinControls();syncEntControls();syncNewControls();syncEditControls();syncEstControls();for(const id of ['chave','email','senha','senhaVisivel609','entrar','sair','loja','tipo','status','busca-sol','solAtualizar59','solConsultar59','limpar-filtros','modo-acesso','pedir-reset-dev','entMes59']) $(id).disabled=v; $('filtros').querySelector('button').disabled=v;syncBuscaManual59();for(const b of document.querySelectorAll('.encaminhar,.editarFiscal,.converter,.editarCompleta,.criarEstorno,.pdfAcao,.comDev4')) b.disabled=v; $('confirmarEncaminhamento').disabled=v;for(const id of ['nfPedido','seqCliente','salvarFiscal','cancelarFiscal']) $(id).disabled=v;}
async function post(path,body,auth=false){
 const headers={'apikey':key,'Content-Type':'application/json'};
 if(auth) headers.Authorization='Bearer '+token;
 if(path.startsWith('/rest/')) {headers['Content-Profile']='public';headers['Accept-Profile']='public';}
 const start=performance.now();
 let response;try {response=await fetch(BASE+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(30000)});} catch {throw new Error('Não foi possível comunicar com o Supabase. Confira a rede e tente novamente.');}
 let data=null;try{data=await response.json();}catch{}
 if(!response.ok){let e=new Error('API retornou HTTP '+response.status+'. Confira a configuração ou suas permissões.'); e.status=response.status; e.code=typeof data?.code==='string'?data.code:null;const safe={'Chapa ou CPF ja cadastrado':'Chapa ou CPF já cadastrado em outro funcionário. Confira os dados.','Chapa ja usada como login':'Esta chapa já está vinculada a um login. Confira o cadastro existente.','Usuario ja utilizado':'Este usuário já está em uso. Confira a conta existente.','Funcionario indisponivel ou cadastro alterado':'Funcionário já vinculado ou alterado. Atualize a lista.','Devolucao vinculada a estorno: edicao e reabertura bloqueadas':'DEV vinculada a EST: edição e reabertura bloqueadas.'};if(Object.hasOwn(safe,data?.message))e.message=safe[data.message]; if(response.status===429)e.message='Limite temporário de requisições. Tente novamente mais tarde.';throw e;}
 return {data,ms:Math.round(performance.now()-start)};
}
function clearSession(){ocultarSenha609();$('sessaoAvisoFaixa606').hidden=true;encerrarEventos7();fecharHorasPortal();removerSessaoDev83();if($('escolherEstDev6').open)$('escolherEstDev6').close();fechaJanelasDev6();clearComDev4();$('painelHome54').hidden=true;$('homeCards54').replaceChildren();$('homeUsuario54').textContent='';clearDoc53();fecharSolicitar819();fecharRecuperacao819();fecharCodigo51();minDisponivel48=false;$('tabMinhas48').hidden=true;func48Clear();acClear();cadClear();adminStoreList=null;clearMinSession();resetEntregas();clearTimeout(expiryTimer);clearNewSession();clearEditSession();clearEstSession();clearPdfSession();resetFiscal();if($('fiscal').open)$('fiscal').close();permissions=null;selected=null;if($('confirmacao').open)$('confirmacao').close();key='';token='';email='';filters=null;cursors=[null];next=null;$('linhas').replaceChildren();$('chave').value='';$('senha').value='';$('identidade').textContent='';$('total').textContent='—';$('busca-sol').value='';for(const id of ['solAndamento59','solConcluidas59','solCanceladas59','solTotalFiltro59','pagina'])$(id).textContent='—';$('tempoLogin').textContent='—';$('tempoConsulta').textContent='—';$('portal').hidden=true;$('sair').hidden=true;$('acesso').hidden=false;syncAc();syncCad();}
async function logout(){removerSessaoDev83();let failed=false;try {if(token) await post('/auth/v1/logout?scope=local',{},true);}catch{failed=true;}finally{clearSession();}return failed;}
function contextoValido(d){
 const fail=reason=>{throw Error('Contexto de acesso inválido (55): '+reason+'.');};
 if(!d||typeof d!=='object'||Array.isArray(d))fail('resposta da API não é um objeto');
 if(!['admin','atendimento','financeiro'].includes(d.perfil))fail('perfil não reconhecido');
 if(!Array.isArray(d.acoes))fail('lista de permissões ausente');
 if(d.acoes.some(x=>typeof x!=='string'||!acKeys.includes(x)))fail('permissão não reconhecida nesta versão');
 if(new Set(d.acoes).size!==d.acoes.length)fail('permissões duplicadas');
 if(typeof d.escopo_global!=='boolean')fail('escopo global ausente; confira a função de contexto do SQL 46');
 if(!Array.isArray(d.lojas)||d.lojas.some(l=>!l||typeof l.id!=='string'||!l.id.trim()||typeof l.rotulo!=='string'||!l.rotulo.trim()))fail('lista de lojas inválida');
 if(new Set(d.lojas.map(l=>l.id)).size!==d.lojas.length||new Set(d.lojas.map(l=>l.rotulo)).size!==d.lojas.length)fail('lojas duplicadas');
 return {...d,gerenciar:d.perfil==='admin'&&d.acoes.includes('gerenciar_usuarios')};
}
function temAcao(acao){return !!permissions&&permissions.acoes.includes(acao);}
function podeLoja(acao,loja){return temAcao(acao)&&permissions.lojas.some(l=>l.rotulo===loja);}
function storeOptions(d,reset=true){const s=$('loja'),old=s.value;s.replaceChildren(new Option(d.perfil==='admin'?'Todas as lojas':'Minhas lojas autorizadas',''));for(const l of d.lojas)s.add(new Option(l.rotulo,l.rotulo));s.value=!reset&&d.lojas.some(l=>l.rotulo===old)?old:'';if(reset){$('tipo').value='';$('status').value='';}$('novaSolicitacao').hidden=!allowedCreationStores().length;}
function currentFilters(){return {p_loja:$('loja').value||null,p_tipo:$('tipo').value||null,p_status:$('status').value||null,p_limite:10,p_busca:$('busca-sol').value.trim()||null};}
function canForward(r){return !!r&&r.tipo==='EST'&&r.status==='Em andamento'&&podeLoja('encaminhar_financeiro',r.loja);}
function askForward(r){if(busy||!token||!canForward(r))return;selected=r;$('confirmRegistro').textContent=`${r.protocolo} · ${r.loja} · Pedido ${r.pedido??'—'}`;$('confirmacao').showModal();}
function render(data,ms){const frag=document.createDocumentFragment();for(const r of data.registros){const tr=document.createElement('tr');for(const field of ['protocolo','loja','tipo','data_solicitacao','cliente','pedido','itens','status']){const td=document.createElement('td');let val=r[field]==null?'—':String(r[field]);if(field==='itens')val=r.tipo==='EST'?(r.valor_estorno||'—'):r.compra_inteira&&!r.itens?'Compra inteira':`${r.itens??0} ${r.itens===1?'item':'itens'}`;if(field==='status'||field==='tipo'){const span=document.createElement('span');span.className=field==='status'?'status':'tipo-sol-dev';span.dataset.s=val;span.dataset.situacao=val;span.textContent=val;td.append(span);}else {td.textContent=val;if(field==='protocolo'){td.classList.add('protocolo-dev4');if(r.protocolo_devolucao){const ref=document.createElement('small');ref.textContent='Ref: '+r.protocolo_devolucao;td.append(ref);}if(r.entregue_em_loja===true){const badge=document.createElement('small');badge.className='entrega-loja-dev4';badge.textContent='ENTREGA EM LOJA';td.append(badge);}if(r.tipo==='DEV'&&r.dev_vinculada){const b=document.createElement('small');b.className='vinculo-dev5';b.textContent='DEV vinculada a EST';b.title=(r.estornos_vinculados||[]).join(', ');td.append(b);}}}tr.append(td);}const td=document.createElement('td');if(canForward(r)){const b=document.createElement('button');b.type='button';b.className='encaminhar';b.textContent='Encaminhar ao financeiro';b.disabled=busy;b.addEventListener('click',()=>askForward(r));td.append(b);}if(canConvert(r)){const edit=document.createElement('button');edit.type='button';edit.className='editarCompleta sec';edit.textContent='Editar solicitação';edit.disabled=busy;edit.addEventListener('click',()=>askEdit(r));td.append(edit);}if(canEditEstDev815(r)){const b=document.createElement('button');b.type='button';b.className='editarCompleta sec';b.textContent='Editar solicitação';b.disabled=busy;b.onclick=()=>askEditEstDev815(r);td.append(b);}if(canRequestEst(r)){const b=document.createElement('button');b.type='button';b.className='criarEstorno';b.textContent='Solicitar estorno';b.disabled=busy;b.addEventListener('click',()=>askEst(r));td.append(b);}if(canFinishPdf(r)||canDownloadPdf(r)){const b=document.createElement('button');b.type='button';b.className='pdfAcao';b.textContent=canFinishPdf(r)?'Concluir com PDF':'Comprovante e mensagem';b.disabled=busy;b.addEventListener('click',()=>openPdf(r));td.append(b);}appendActions53(td,r);appendComDev4(td,r);if(!td.hasChildNodes())td.textContent='—';tr.append(td);frag.append(tr);}$('linhas').replaceChildren(frag);$('vazio').textContent='Nenhuma solicitação encontrada.';$('vazio').hidden=data.registros.length!==0;$('pagina').textContent=`Página ${cursors.length} de ${Math.max(1,Math.ceil(data.total_filtrado/10))}`;$('solTotalFiltro59').textContent=`${data.total_filtrado.toLocaleString('pt-BR')} registro(s) no filtro`;$('tempoConsulta').textContent=`Consulta: ${ms} ms`;for(const [id,k] of [['total','total'],['solAndamento59','andamento'],['solConcluidas59','concluidas'],['solCanceladas59','canceladas']])$(id).textContent=data.indicadores[k].toLocaleString('pt-BR');}
async function page(newFilters,newCursors){const activeToken=token;const f={...newFilters,p_limite:10,p_busca:newFilters?.p_busca||null};const {data,ms}=await post('/rest/v1/rpc/bigmais_exp_historico_dev6',{...f,p_antes:newCursors.at(-1)},true);if(!token||token!==activeToken)throw Error('Sessão encerrada. Entre novamente.');if(!data||!Array.isArray(data.registros)||data.registros.length>10||!(data.proximo_cursor===null||typeof data.proximo_cursor==='string')||!Number.isSafeInteger(data.total_filtrado)||data.total_filtrado<0||!data.indicadores||!['total','andamento','concluidas','canceladas'].every(k=>Number.isSafeInteger(data.indicadores[k])&&data.indicadores[k]>=0))throw Error('Formato inesperado da consulta. Confira a função de histórico 59.');filters=f;cursors=newCursors;next=data.proximo_cursor;$('loja').value=filters.p_loja||'';$('tipo').value=filters.p_tipo||'';$('status').value=filters.p_status||'';$('busca-sol').value=filters.p_busca||'';render(data,ms);registrarAtualizacao6('sol');}
async function runQuery(f,c){if(busy||!token)return;setBusy(true);msg('Consultando...');try{await page(f,c);msg();}catch(e){if(e.status===401){clearSession();msg('Sessão encerrada ou inválida. Entre novamente.',true);}else{if(filters){$('loja').value=filters.p_loja||'';$('tipo').value=filters.p_tipo||'';$('status').value=filters.p_status||'';$('busca-sol').value=filters.p_busca||'';}msg(e.message,true);}}finally{setBusy(false);}}
const EDGE_PUBLIC_KEY = 'sb_publishable_VrgM4wlYYBrB48E6fAnHjw_8Qlgmc6d';
async function edgeDev(op,payload){
 const {token:jwt,...dados}=payload;
 const headers={'apikey':EDGE_PUBLIC_KEY,'Content-Type':'application/json'};
 if(jwt)headers.Authorization='Bearer '+jwt;
 const endpoint=op==='entrarUsuarioExperimental'?'bigmais-autenticacao':['concluirPortalExperimental','baixarPortalExperimental'].includes(op)?'bigmais-portal':['criarUsuarioExperimental','ativarFuncionarioExperimental','reemitirAtivacaoExperimental'].includes(op)?'bigmais-primeiro-acesso':null;
 if(!endpoint)throw Error('Operação de conta ainda não liberada nesta preparação.');
 let resp;try{resp=await fetch(BASE+'/functions/v1/'+endpoint,{method:'POST',headers,body:JSON.stringify({op,dados}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(90000)});}catch{throw Error('Não foi possível comunicar com o Supabase. Confira a conexão. Não repita gravações sem verificar o resultado.');}
 const r=await resp.json().catch(()=>null);
 if(op==='entrarUsuarioExperimental'&&resp.status===401)throw Error('Usuário ou senha inválidos. Confira os dados e se o navegador está usando uma senha antiga. Se necessário, solicite recuperação.');
 if(op==='entrarUsuarioExperimental'&&resp.status===429)throw Error('Muitas tentativas. Aguarde um momento antes de tentar novamente.');
 if(!resp.ok||!r||typeof r.ok!=='boolean')throw Error('Resposta do servidor não confirmada (HTTP '+resp.status+').');return r;
}
// Sessão por aba: renovação rotativa, limite local de jornada e inatividade.
const SESSAO_DEV83='bigmais:producao:vhjmucuhtgljqskxuhim:session:v1';
const JORNADA606=12*60*60*1000,INATIVIDADE606=60*60*1000,AVISO606=5*60*1000;
let sessaoDev83=null,sessaoRenovando606=false,sessaoRetry606=0;
function fecharAviso606(){const d=$('sessaoAviso606');if(d.open)d.close();}
function removerSessaoDev83(){clearTimeout(expiryTimer);expiryTimer=null;sessaoDev83=null;sessaoRetry606=0;fecharAviso606();try{sessionStorage.removeItem(SESSAO_DEV83);}catch{}}
function salvarSessaoDev83(){if(!sessaoDev83)return;try{sessionStorage.setItem(SESSAO_DEV83,JSON.stringify(sessaoDev83));}catch{}}
function tokenValido606(t){return typeof t==='string'&&t.length<=12000&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t);}
function refreshValido606(t){return typeof t==='string'&&t.length>=8&&t.length<=2048&&!/\s/.test(t);}
function claims606(t){try{const p=t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(p+'='.repeat((4-p.length%4)%4)));}catch{return null;}}
function dadosToken606(auth,now=Date.now()){
 if(!tokenValido606(auth?.access_token)||!Number.isFinite(auth.expires_in)||auth.expires_in<=0)throw Error('Resposta de autenticação inválida.');
 const exp=claims606(auth.access_token)?.exp;const ms=Math.min(auth.expires_in*1000,Number.isFinite(exp)?exp*1000-now:Infinity,8*60*60*1000)-10000;
 if(ms<=0)throw Error('Token indisponível.');
 return {token:auth.access_token,refresh:refreshValido606(auth.refresh_token)?auth.refresh_token:null,expira:Math.floor(now+ms),renovarEm:Math.floor(now+Math.max(1000,ms-Math.min(120000,ms/4)))};
}
function prazo606(v){return Math.min(v.inicio+JORNADA606,v.atividade+INATIVIDADE606,v.refresh?Infinity:v.expira);}
function lerSessaoDev83(){try{
 const raw=sessionStorage.getItem(SESSAO_DEV83);if(!raw)return null;const v=JSON.parse(raw),now=Date.now();
 if(!v||!tokenValido606(v.token)||typeof v.login!=='string'||!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(v.login)||!['interno','entregador'].includes(v.tipo)||!Number.isSafeInteger(v.expira)||v.expira>now+8*60*60*1000||!['home','sol','ent','ac','min'].includes(v.modulo)){removerSessaoDev83();return null;}
 const nova=refreshValido606(v.refresh)&&Number.isSafeInteger(v.inicio)&&Number.isSafeInteger(v.atividade)&&Number.isSafeInteger(v.renovarEm)&&v.inicio<=v.atividade&&v.atividade<=now&&v.renovarEm<=v.expira;
 const s={token:v.token,login:v.login,tipo:v.tipo,expira:v.expira,modulo:v.modulo,refresh:nova?v.refresh:null,inicio:nova?v.inicio:now,atividade:nova?v.atividade:now,renovarEm:nova?v.renovarEm:v.expira};
 if(prazo606(s)<=now){removerSessaoDev83();return null;}return s;
 }catch{removerSessaoDev83();return null;}}
function guardarModuloDev83(m){if(!sessaoDev83||!token)return;sessaoDev83.modulo=m===true?'ent':m===false?'sol':m==='ac'||m==='cad'?'ac':m==='min'?'min':'home';salvarSessaoDev83();}
function avisoSessao606(modo,prazo=0){
 const d=$('sessaoAviso606'),b=$('sessaoContinuar606'),texto=$('sessaoTexto606'),relogio=$('sessaoRelogio606');
 const restante=Math.max(0,Math.ceil((prazo-Date.now())/1000));
 $('sessaoTitulo606').textContent=modo==='rede'?'Conexão da sessão indisponível':modo==='renovando'?'Reconectando sua sessão':'Sua sessão está prestes a expirar';
 texto.textContent=modo==='inativo'?'Por segurança, a sessão será encerrada por inatividade. Continue conectado para retomar o trabalho.':modo==='jornada'?'O limite de 12 horas será atingido em breve. Salve o que estiver fazendo e entre novamente.':modo==='legado'?'Esta sessão ainda usa a autenticação anterior. Entre novamente para habilitar a renovação automática.':modo==='renovando'?'Restabelecendo a autenticação sem recarregar o portal.': 'Não foi possível renovar a autenticação. Tente novamente; seu formulário permanece aberto.';
 relogio.hidden=!['inativo','jornada','legado'].includes(modo);relogio.textContent=String(Math.floor(restante/60)).padStart(2,'0')+':'+String(restante%60).padStart(2,'0');
 b.hidden=modo==='jornada'||modo==='legado'||modo==='renovando';b.disabled=sessaoRenovando606;b.textContent=modo==='rede'?'Tentar novamente':'Continuar conectado';
 $('sessaoSair606').disabled=sessaoRenovando606;
 if(!d.open){try{d.showModal();}catch{}}
}
function agendarSessao606(ms){clearTimeout(expiryTimer);expiryTimer=setTimeout(verificarSessao606,Math.max(0,ms));}
function terminarSessao606(mensagem){
 const antigo=token,api=key;clearSession();setBusy(false);msg(mensagem,true);
 if(antigo&&api)fetch(BASE+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:api,Authorization:'Bearer '+antigo},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)}).catch(()=>{});
}
function atividadeSessao606(){
 const s=sessaoDev83,now=Date.now();if(!s||!token||$('sessaoAviso606').open||document.visibilityState==='hidden'||prazo606(s)<=now)return;
 // Uma escrita local por segundo no máximo; não transmite atividade ao servidor.
 if(now-s.atividade>=1000){s.atividade=now;salvarSessaoDev83();armarExpiracaoDev83();}
}
function armarExpiracaoDev83(){clearTimeout(expiryTimer);if(!sessaoDev83)return;const s=sessaoDev83,now=Date.now(),fim=prazo606(s);
 const proximo=s.refresh&&document.visibilityState!=='hidden'?Math.min(s.renovarEm>now?s.renovarEm:Math.max(now,sessaoRetry606),fim-AVISO606):fim-AVISO606;
 agendarSessao606(Math.max(0,Math.min(proximo,fim)-now));}
async function solicitarRenovacao606(s){
 const r=await fetch(BASE+'/functions/v1/bigmais-autenticacao',{method:'POST',headers:{apikey:EDGE_PUBLIC_KEY,'Content-Type':'application/json'},body:JSON.stringify({op:'renovarSessaoPortal',dados:{login:s.login,tipo:s.tipo,refresh_token:s.refresh}}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(30000)});
 if(r.status===400||r.status===401||r.status===403){const e=Error('Acesso ou sessão não está mais disponível. Entre novamente.');e.definitivo=true;throw e;}
 if(!r.ok)throw Error('Não foi possível renovar a autenticação.');
 const d=await r.json();if(!d?.ok||d.login!==s.login||d.tipo!==s.tipo||!refreshValido606(d.refresh_token))throw Error('Resposta de renovação inválida.');
 const anterior=claims606(s.token),novo=claims606(d.access_token);
 if(!anterior?.sub||!anterior.session_id||novo?.sub!==anterior.sub||novo?.session_id!==anterior.session_id){const e=Error('Identidade da sessão divergente. Entre novamente.');e.definitivo=true;throw e;}
 return dadosToken606(d);
}
function assinaturaAcesso606(p){return JSON.stringify([p?.perfil,!!p?.escopo_global,[...(p?.acoes||[])].sort(),(p?.lojas||[]).map(l=>l.id+'|'+l.rotulo).sort()]);}
async function conferirAcesso606(s,novo){
 if(s.tipo!=='interno')return;
 const r=await fetch(BASE+'/rest/v1/rpc/bigmais_exp_contexto_acesso',{method:'POST',headers:{apikey:EDGE_PUBLIC_KEY,Authorization:'Bearer '+novo.token,'Content-Type':'application/json','Content-Profile':'public','Accept-Profile':'public'},body:'{}',cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(r.status===401||r.status===403){const e=Error('Acesso revogado. Entre novamente.');e.definitivo=true;throw e;}
 if(!r.ok)throw Error('Não foi possível conferir as permissões.');
 const ctx=contextoValido(await r.json());if(assinaturaAcesso606(ctx)!==assinaturaAcesso606(permissions)){const e=Error('Suas permissões foram alteradas. Entre novamente para atualizar seu acesso.');e.definitivo=true;throw e;}
}
async function renovarSessao606(){
 const s=sessaoDev83;if(!s?.refresh||!token||busy||atualizacao6.emCurso||sessaoRenovando606||prazo606(s)<=Date.now())return false;
 const anterior=token,expirado=s.expira<=Date.now(),foco=document.activeElement;let nova=null;
 sessaoRenovando606=true;setBusy(true);
 if(expirado||$('sessaoAviso606').open)avisoSessao606('renovando');
 try{
  nova=await solicitarRenovacao606(s);
  if(sessaoDev83!==s||token!==anterior)return false;
  // Persiste a rotação imediatamente. O token em uso só muda depois de conferir o acesso.
  s.refresh=nova.refresh;salvarSessaoDev83();
  await conferirAcesso606(s,nova);
  if(sessaoDev83!==s||token!==anterior)return false;
  if(prazo606(s)<=Date.now()){terminarSessao606('Sessão encerrada por segurança. Entre novamente.');return false;}
  const pendentes=[...eventos7.pendentes];Object.assign(s,nova);token=nova.token;salvarSessaoDev83();
  atualizacao6.sessao=token;conectarEventos7();for(const m of pendentes)eventos7.pendentes.add(m);
  sessaoRetry606=0;fecharAviso606();return true;
 }catch(e){if(sessaoDev83===s&&token===anterior){
  if(e.definitivo){terminarSessao606(e.message);return false;}
  sessaoRetry606=Date.now()+30000;if(s.expira<=Date.now()||$('sessaoAviso606').open)avisoSessao606('rede');
 }return false;}finally{
  sessaoRenovando606=false;
  if(sessaoDev83===s){setBusy(false);$('sessaoContinuar606').disabled=false;$('sessaoSair606').disabled=false;if(!$('sessaoAviso606').open&&foco?.isConnected)foco.focus({preventScroll:true});verificarSessao606();}
 }
}
function verificarSessao606(){
 clearTimeout(expiryTimer);const s=sessaoDev83;if(!s||!token)return;const now=Date.now(),fim=prazo606(s);
 if(now>=fim){
  if(busy||atualizacao6.emCurso||sessaoRenovando606){agendarSessao606(1000);return;}
  terminarSessao606(s.atividade+INATIVIDADE606<=now?'Sessão encerrada por inatividade. Entre novamente.':'Sessão expirada. Entre novamente.');return;
 }
 if(document.visibilityState==='hidden'){agendarSessao606(fim-now);return;}
 if(busy||atualizacao6.emCurso||sessaoRenovando606){agendarSessao606(Math.min(1000,fim-now));return;}
 const restante=fim-now;
 if(restante<=AVISO606){
  const modo=!s.refresh&&fim===s.expira?'legado':fim===s.inicio+JORNADA606?'jornada':'inativo';
  // Aviso de jornada não bloqueia a edição enquanto o token ainda é válido.
  if(modo==='jornada'&&s.expira>now){$('sessaoAvisoFaixa606').hidden=false;$('sessaoAvisoFaixa606').textContent='Sua sessão termina em '+Math.ceil(restante/60000)+' min. Salve os dados antes de entrar novamente.';}
  else {avisoSessao606(modo,fim);agendarSessao606(Math.min(1000,restante));return;}
 }
 if(s.refresh&&now>=s.renovarEm&&now>=sessaoRetry606){void renovarSessao606();return;}
 if(s.refresh&&s.expira<=now){avisoSessao606('rede');}
 const prox=s.refresh?Math.max(s.renovarEm,sessaoRetry606):fim;
 agendarSessao606(Math.max(100,Math.min(fim,restante>AVISO606?fim-AVISO606:now+1000,prox)-now));
}
$('sessaoContinuar606').addEventListener('click',()=>{
 const s=sessaoDev83;if(!s||sessaoRenovando606||busy)return;
 if(prazo606(s)<=Date.now()){verificarSessao606();return;}
 s.atividade=Date.now();sessaoRetry606=0;salvarSessaoDev83();fecharAviso606();verificarSessao606();
});
$('sessaoSair606').addEventListener('click',async()=>{if(busy||sessaoRenovando606)return;setBusy(true);await logout();setBusy(false);msg('Sessão encerrada.');});
$('sessaoAviso606').addEventListener('cancel',e=>e.preventDefault());
// Reconfere os prazos no primeiro gesto após suspensão do navegador.
for(const nome of ['click','submit','keydown'])document.addEventListener(nome,e=>{
 const s=sessaoDev83;if(!s||!token)return;
 const now=Date.now(),fora=prazo606(s)<=now,semToken=s.expira<=now;
 if(!fora&&(!semToken||$('sessaoAviso606').contains(e.target)))return;
 e.preventDefault();e.stopImmediatePropagation();verificarSessao606();
},true);
for(const nome of ['pointerdown','keydown','input','wheel','touchstart'])document.addEventListener(nome,e=>{if(e.isTrusted)atividadeSessao606();},{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>{if(sessaoDev83)verificarSessao606();});
window.addEventListener('pageshow',()=>{if(sessaoDev83)verificarSessao606();});
window.addEventListener('online',()=>{if(sessaoDev83){sessaoRetry606=0;verificarSessao606();}});
function loginUsuarioExp(login,senha){return edgeDev('entrarUsuarioExperimental',{login,senha,renovacao:true});}
async function abrirSessaoDev83(tipo,ms){if(tipo==='entregador'){
 const expected=token;const own=await post('/rest/v1/rpc/bigmais_exp_minhas_disponiveis48',{},true);if(token!==expected||typeof own.data!=='boolean')throw Error('Contexto de entregas inválido.');if(!own.data){$('acesso').hidden=true;$('portal').hidden=true;$('painelMinhas').hidden=true;$('sair').hidden=false;msg('Ainda não existem lançamentos de entregas para sua chapa.');return;}minMode=true;const f=minPeriodo51();await minPage(f,[null]);if(token!==expected)throw Error('Sessão encerrada.');$('chave').value='';$('acesso').hidden=true;$('portal').hidden=true;$('painelMinhas').hidden=false;$('sair').hidden=false;msg();return;
 }const active=token;const context=await post('/rest/v1/rpc/bigmais_exp_contexto_acesso',{},true);if(token!==active)throw Error('Sessão encerrada.');permissions=contextoValido(context.data);storeOptions(permissions);const own=await post('/rest/v1/rpc/bigmais_exp_minhas_disponiveis48',{},true);if(token!==active||typeof own.data!=='boolean')throw Error('Contexto de entregas inválido.');minDisponivel48=own.data;$('tabMinhas48').hidden=!minDisponivel48;$('tempoLogin').textContent=`${ms} ms`;$('identidade').textContent=email;if(temAcao('consultar')){const diag=await post('/rest/v1/rpc/bigmais_exp_historico_dev6',{p_loja:null,p_tipo:null,p_status:null,p_limite:1,p_antes:null,p_busca:null,p_elegiveis:false},true);if(token!==active||!Number.isInteger(diag.data?.indicadores?.total)||diag.data.indicadores.total<0)throw Error('Contagem de solicitações inválida.');$('total').textContent=diag.data.indicadores.total.toLocaleString('pt-BR');}setModule('home');if(!permissions.acoes.length&&minDisponivel48){setModule('min');minMode=true;const f=minPeriodo51();await minPage(f,[null]);$('painelMinhas').hidden=false;}$('chave').value='';$('acesso').hidden=true;$('portal').hidden=false;$('sair').hidden=false;msg();}
function ocultarSenha609(){
 $('senha').type='password';$('senhaVisivel609').textContent='Mostrar senha';$('senhaVisivel609').setAttribute('aria-pressed','false');$('caps609').hidden=true;
}
$('senhaVisivel609').addEventListener('click',()=>{const mostrar=$('senha').type==='password';$('senha').type=mostrar?'text':'password';$('senhaVisivel609').textContent=mostrar?'Ocultar senha':'Mostrar senha';$('senhaVisivel609').setAttribute('aria-pressed',String(mostrar));});
for(const evento of ['keydown','keyup'])$('senha').addEventListener(evento,e=>{$('caps609').hidden=!e.getModifierState?.('CapsLock');});
$('senha').addEventListener('blur',()=>{$('caps609').hidden=true;});
$('login').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;email=$('email').value.trim().toLowerCase();if(!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(email)){msg('Informe um usuário válido.',true);return;}let password=$('senha').value;$('senha').value='';ocultarSenha609();removerSessaoDev83();setBusy(true);msg('Autenticando...');try{const started=performance.now();const auth=await loginUsuarioExp(email,password);password='';if(!auth?.ok)throw Error((auth?.mensagem||'Usuário ou senha inválidos.')+' Se seu acesso foi migrado ou você esqueceu a senha, utilize a opção de recuperação.');if(auth.login!==email||!['interno','entregador'].includes(auth.tipo)||typeof auth.access_token!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(auth.publishable||'')||!Number.isFinite(auth.expires_in)||auth.expires_in<=0)throw Error('Resposta de autenticação inválida.');key=auth.publishable;token=auth.access_token;const agora=Date.now(),dados=dadosToken606(auth,agora);await abrirSessaoDev83(auth.tipo,Math.round(performance.now()-started));sessaoDev83={...dados,login:email,tipo:auth.tipo,inicio:agora,atividade:Date.now(),modulo:auth.tipo==='entregador'||minMode?'min':'home'};armarExpiracaoDev83();salvarSessaoDev83();}catch(e){await logout();msg(e.message,true);}finally{password='';setBusy(false);}});
async function restaurarSessaoDev83(){const v=lerSessaoDev83();if(!v||busy||token)return;setBusy(true);msg('Restaurando sessão...');let ok=false;try{const inicio=performance.now();key=EDGE_PUBLIC_KEY;token=v.token;email=v.login;if(v.refresh&&v.expira<=Date.now()){Object.assign(v,await solicitarRenovacao606(v));token=v.token;try{sessionStorage.setItem(SESSAO_DEV83,JSON.stringify(v));}catch{}}await abrirSessaoDev83(v.tipo,Math.round(performance.now()-inicio));if(token!==v.token)throw Error('Sessão encerrada.');sessaoDev83={...v,modulo:v.tipo==='entregador'||minMode?'min':'home'};armarExpiracaoDev83();salvarSessaoDev83();ok=true;}catch(e){clearSession();msg(e.status===401||e.status===403||e.code==='42501'?'Sessão indisponível. Entre novamente.':(e.message||'Não foi possível restaurar a sessão.'),true);}finally{setBusy(false);}if(!ok||v.tipo!=='interno'||!token||minMode)return;if(v.modulo==='sol'&&temAcao('consultar'))$('tabSolicitacoes').click();else if(v.modulo==='ent'&&temAcao('consultar_entregas'))$('tabEntregas').click();else if(v.modulo==='ac'&&(acAdmin()||cadAdmin()))$('tabAcessos').click();else if(v.modulo==='min'&&minDisponivel48)$('tabMinhas48').click();}
$('filtros').addEventListener('submit',e=>{e.preventDefault();runQuery(currentFilters(),[null]);});
$('proxima').addEventListener('click',()=>{if(next)runQuery(filters,[...cursors,next]);});
$('anterior').addEventListener('click',()=>{if(cursors.length>1)runQuery(filters,cursors.slice(0,-1));});
$('sair').addEventListener('click',async()=>{if(busy)return;if(pendingCreate&&!window.confirm('Existe uma criação sem confirmação. Ao sair, a chave de reenvio será perdida. Confira o pedido antes de criar novamente. Sair?'))return;setBusy(true);const failed=await logout();setBusy(false);msg(failed?'Sessão local removida; não foi possível confirmar o encerramento no servidor.':'Sessão encerrada.');});

$('cancelarEncaminhamento').addEventListener('click',()=>{$('confirmacao').close();});
$('confirmacao').addEventListener('close',()=>{selected=null;});
$('confirmarEncaminhamento').addEventListener('click',async()=>{
 if(busy||!token||!selected||!canForward(selected))return;
 const r=selected, activeToken=token; $('confirmacao').close(); selected=null;
 setBusy(true);msg('Encaminhando estorno...');
 try{
   const {data}=await post('/rest/v1/rpc/bigmais_exp_encaminhar_financeiro',{p_protocolo:r.protocolo},true);
   if(!token||token!==activeToken)return;
   if(data?.sucesso!==true||data.protocolo!==r.protocolo||data.status!=='Aguardando Financeiro')throw new Error('Resposta inesperada.');
 }catch(e){
   if(!token||token!==activeToken)return;
   if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente e consulte o status antes de repetir.',true);}
   else{
     try{await page(filters,[null]);}catch{if(token===activeToken){$('linhas').replaceChildren();$('vazio').hidden=false;$('vazio').textContent='Atualize a consulta para conferir os registros.';next=null;cursors=[null];}}
     if(token===activeToken)msg('Não foi possível confirmar o encaminhamento. Consulte o status antes de repetir. '+(e.status===403?'Operação não autorizada ou estorno indisponível.':''),true);
   }
   setBusy(false);return;
 }finally{if(token!==activeToken)setBusy(false);}
 try{await page(filters,[null]);if(token===activeToken)msg('Estorno '+r.protocolo+' encaminhado com sucesso. Status: Aguardando Financeiro.');}
 catch{if(token===activeToken){$('linhas').replaceChildren();$('vazio').hidden=false;$('vazio').textContent='Atualize a consulta para conferir os registros.';next=null;cursors=[null];msg('Encaminhamento confirmado pelo servidor, mas a listagem não foi atualizada. Consulte novamente.',true);}}
 finally{setBusy(false);}
});

// Ações efetivas e lojas são fornecidas pelo contexto 040; o servidor revalida cada RPC.
function canEditFiscal(r){return !!r&&r.tipo==='DEV'&&r.dev_vinculada===false&&r.status==='Em andamento'&&podeLoja('editar_dev_trc',r.loja);}
function validFiscal(v){return typeof v==='string'&&/^[0-9]{0,12}$/.test(v);}
function fiscalData(d,p){return d&&d.protocolo===p&&validFiscal(d.nfPedido)&&validFiscal(d.sequenciaCliente)&&typeof d.revisao==='string'&&/^[a-f0-9]{32}$/.test(d.revisao);}
function fiscalMsg(t=''){const el=$('fiscalMsg');el.textContent=t;el.hidden=!t;}
function resetFiscal(){fiscalSelected=null;$('nfPedido').value='';$('seqCliente').value='';$('fiscalRegistro').textContent='';fiscalMsg();}
async function askFiscal(r){
 if(busy||!token||!canEditFiscal(r))return;
 const activeToken=token;setBusy(true);msg('Carregando dados fiscais...');resetFiscal();
 try{
  const {data}=await post('/rest/v1/rpc/bigmais_exp_ler_fiscal_devolucao',{p_protocolo:r.protocolo},true);
  if(!token||token!==activeToken)return;
  if(!fiscalData(data,r.protocolo))throw new Error('Resposta fiscal inválida. Confira o SQL 12.');
  fiscalSelected={r,revisao:data.revisao};$('nfPedido').value=data.nfPedido;$('seqCliente').value=data.sequenciaCliente;
  $('fiscalRegistro').textContent=`${r.protocolo} · ${r.loja} · Pedido ${r.pedido??'—'}`;
  $('fiscal').showModal();msg();
 }catch(e){if(token===activeToken){if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente.',true);}else msg(e.message,true);}}
 finally{setBusy(false);}
}
$('cancelarFiscal').addEventListener('click',()=>{if(!busy){resetFiscal();$('fiscal').close();}});
$('fiscal').addEventListener('cancel',e=>{if(busy)e.preventDefault();else resetFiscal();});
$('fiscalForm').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!token||!fiscalSelected||!canEditFiscal(fiscalSelected.r))return;
 const nf=$('nfPedido').value,seq=$('seqCliente').value;
 if(!validFiscal(nf)||!validFiscal(seq)){fiscalMsg('Use somente números, até 12 dígitos por campo.');return;}
 const {r,revisao}=fiscalSelected,activeToken=token;setBusy(true);fiscalMsg('Salvando...');
 try{
  const {data}=await post('/rest/v1/rpc/bigmais_exp_editar_fiscal_devolucao',{p_protocolo:r.protocolo,p_revisao:revisao,p_nf:nf,p_seq:seq},true);
  if(token!==activeToken)return;
  if(data?.sucesso!==true||!fiscalData(data,r.protocolo)||data.nfPedido!==nf||data.sequenciaCliente!==seq)throw new Error('Resposta inesperada.');
  resetFiscal();$('fiscal').close();msg('Dados fiscais de '+r.protocolo+' salvos com sucesso.');
 }catch(e){
  if(token!==activeToken)return;
  if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente e confira os dados antes de repetir.',true);}
  else{resetFiscal();$('fiscal').close();msg(e.code==='40001'?'Outro usuário alterou a devolução. Abra a edição novamente para conferir os dados atuais.':'Não foi possível confirmar a gravação. Abra a edição novamente para conferir os dados antes de repetir.',true);}
 }finally{setBusy(false);}
});

// SQL 14 v3: criação e alteração de modalidade. O servidor é a autoridade.
let pendingCreate=null, conversion=null;
const addressKeys=['rua','cep','numero','bairro','cidade','estado','complemento'];
function allowedCreationStores(){return temAcao('criar_dev_trc')?permissions.lojas.map(l=>l.rotulo):[];}
function canConvert(r){return !!r&&r.status==='Em andamento'&&['DEV','TRC'].includes(r.tipo)&&(r.tipo!=='DEV'||r.dev_vinculada===false)&&podeLoja('editar_dev_trc',r.loja);}
function syncNewControls(){ $('novaSolicitacao').disabled=busy; $('novaCampos').disabled=busy||!!pendingCreate; $('salvarNova').disabled=busy; $('cancelarNova').disabled=busy;for(const id of ['convNF','convSEQ','salvarConv','cancelarConv'])$(id).disabled=busy;}
function clearNewSession(){pendingCreate=null;conversion=null;for(const id of ['nova','conversao'])if($(id).open)$(id).close();$('novaForm').reset();$('convForm').reset();$('novaMsg').textContent='';$('convMsg').textContent='';$('novaSolicitacao').hidden=true;}
function updateNewFields(prefix=''){const el=id=>$(prefix+id);const fiscal=el('novaTipo').value==='DEV';el('novoFiscal').hidden=!fiscal;for(const id of ['novoNF','novoSEQ']){ el(id).disabled=!fiscal;if(!fiscal)el(id).value='';}const items=!el('compraInteira').checked;el('novoItens').hidden=!items;el('itensTexto').required=false;el('itensTexto').disabled=!items;const endereco=!el('entregueLoja').checked;el('novoEndereco').hidden=!endereco;for(const k of addressKeys){el('end_'+k).disabled=!endereco;el('end_'+k).required=endereco&&k!=='complemento';}}
for(const id of ['novaTipo','compraInteira','entregueLoja'])$(id).addEventListener('change',()=>updateNewFields());
function readNew(prefix=''){const el=id=>$(prefix+id);const val=id=>el(id).value.trim();const tipo=val('novaTipo'),loja=val('novaLoja'),compraInteira=el('compraInteira').checked,entregueEmLoja=el('entregueLoja').checked;const produtos=[];if(!compraInteira){(prefix==='ed_'?catResetEdit:catResetNew).validate();const lines=val('itensTexto').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(lines.length<1||lines.length>20)throw Error('Informe de 1 a 20 itens.');for(const line of lines){const parts=line.split(';').map(x=>x.trim());if(parts.length!==2||!parts[0]||parts[0].length>80||!/^\d{1,6}(,\d{3})?$/.test(parts[1])||Number(parts[1].replace(',','.'))<=0||produtos.some(x=>x.sku===parts[0]))throw Error('Confira SKU e quantidade. Não repita um SKU.');produtos.push({sku:parts[0],quantidade:parts[1]});}}
 if(!entregueEmLoja)validarCepDev8(prefix);const endereco={};if(!entregueEmLoja)for(const k of addressKeys){endereco[k]=val('end_'+k);if(k==='cep'&&!/^\d{5}-?\d{3}$/.test(endereco[k]))throw Error('Informe um CEP com 8 dígitos.');if(k!=='complemento'&&!endereco[k])throw Error('Preencha o endereço.');}
 const d={tipo,loja,numeroPedido:val('novoPedido'),cliente:{nome:val('novoCliente'),cpf:val('novoCpf').replace(/\D/g,''),telefone:val('novoTelefone').replace(/\D/g,'')},motivo:val('novoMotivo'),observacao:val('novaObs'),compraInteira,entregueEmLoja,endereco,produtos};
 if(!podeLoja(prefix==='ed_'?'editar_dev_trc':'criar_dev_trc',loja)||!['DEV','TRC'].includes(tipo)||!/^\d{1,20}$/.test(d.numeroPedido)||!d.cliente.nome||!/^\d{11}$|^\d{14}$/.test(d.cliente.cpf)||!/^\d{10,11}$/.test(d.cliente.telefone)||!d.motivo)throw Error('Confira os campos obrigatórios.');
 validarClienteDev8(d,prefix);if(tipo==='DEV'){d.nfPedido=val('novoNF');d.sequenciaCliente=val('novoSEQ');if(!validFiscal(d.nfPedido)||!validFiscal(d.sequenciaCliente))throw Error('NF e SEQ devem ter até 12 dígitos.');}return d;}
function openNew(){if(busy||!token||!allowedCreationStores().length)return;if(!pendingCreate){$('novaForm').reset();$('novaLoja').replaceChildren();for(const l of allowedCreationStores())$('novaLoja').add(new Option(l,l));if(allowedCreationStores().includes($('loja').value))$('novaLoja').value=$('loja').value;$('novaMsg').textContent='';$('salvarNova').textContent='Criar solicitação';updateNewFields();}else{$('novaMsg').textContent='Criação anterior sem confirmação. Reenvie exatamente os mesmos dados com a mesma chave.';$('salvarNova').textContent='Reenviar com segurança';}syncNewControls();$('nova').showModal();}
$('novaSolicitacao').addEventListener('click',openNew);
$('cancelarNova').addEventListener('click',()=>{if(!busy)$('nova').close();});
$('nova').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
async function refreshAfterWrite(loja,tipo,success,activeToken){
 const draft=currentFilters(),applied=filters?{...filters}:{p_loja:null,p_tipo:null,p_status:null,p_busca:null,p_limite:10};
 try{
  const ctx=await post('/rest/v1/rpc/bigmais_exp_contexto_acesso',{},true);
  if(token!==activeToken)return;
  permissions=contextoValido(ctx.data);storeOptions(permissions,false);
 }catch(e){if(token===activeToken){await logout();msg(success+' Não foi possível renovar as permissões. Entre novamente antes de repetir qualquer operação.',true);}return;}
 try{const {data}=await post('/rest/v1/rpc/bigmais_exp_historico_dev6',{p_loja:null,p_tipo:null,p_status:null,p_limite:1,p_antes:null,p_busca:null,p_elegiveis:false},true);if(token!==activeToken)return;if(Number.isInteger(data?.indicadores?.total))$('total').textContent=data.indicadores.total.toLocaleString('pt-BR');}catch{}
 if(token!==activeToken)return;
 try{await page(applied,cursors.slice());if(token===activeToken){for(const [id,k] of [['loja','p_loja'],['tipo','p_tipo'],['status','p_status'],['busca-sol','p_busca']])$(id).value=draft[k]||'';syncBuscaManual59();msg(success);}}catch{if(token===activeToken){$('linhas').replaceChildren();$('vazio').hidden=false;$('vazio').textContent='Atualize a consulta.';next=null;cursors=[null];msg(success+' Atualize a listagem manualmente.',true);}}
}
$('novaForm').addEventListener('submit',async e=>{e.preventDefault();if(busy||!token||!allowedCreationStores().length)return;try{if(!pendingCreate)pendingCreate={p_chave:crypto.randomUUID(),p_dados:readNew()};}catch(e){$('novaMsg').textContent=e.message;return;}const payload=pendingCreate,activeToken=token;setBusy(true);$('novaMsg').textContent='Gravando solicitação...';let result;try{result=(await post('/rest/v1/rpc/bigmais_exp_criar_dev_trc',payload,true)).data;if(token!==activeToken){setBusy(false);return;}if(result?.sucesso!==true||typeof result.protocolo!=='string'||! /^(DEV|TRC)-\d{6}-\d{4,9}$/.test(result.protocolo))throw Error('Resposta inesperada.');}catch(e){if(token!==activeToken){setBusy(false);return;}if(e.code==='22023'||e.code==='42501'){pendingCreate=null;$('salvarNova').textContent='Criar solicitação';$('novaMsg').textContent=e.code==='22023'?'O servidor rejeitou os dados. Confira SKU, quantidade, endereço e campos fiscais.':'Operação não autorizada.';}else{$('salvarNova').textContent='Reenviar com segurança';$('novaMsg').textContent='Gravação não confirmada. Reenvie os mesmos dados; a chave impede duplicação. Se sair ou recarregar, confira o pedido antes de criar novamente.';}setBusy(false);return;}if(token!==activeToken){setBusy(false);return;}pendingCreate=null;$('nova').close();$('novaForm').reset();await refreshAfterWrite(payload.p_dados.loja,result.protocolo.split('-')[0],'Solicitação '+result.protocolo+' confirmada pelo servidor.',activeToken);setBusy(false);});
async function askConversion(r){if(busy||!token||!canConvert(r))return;const activeToken=token;setBusy(true);conversion=null;msg('Carregando modalidade...');try{const {data}=await post('/rest/v1/rpc/bigmais_exp_ler_conversao',{p_protocolo:r.protocolo},true);if(token!==activeToken)return;if(!fiscalData(data,r.protocolo)||data.tipo!==r.tipo)throw Error('Resposta inesperada. Confira o SQL 14 v3.');const target=r.tipo==='DEV'?'TRC':'DEV';conversion={r,revisao:data.revisao,target};$('convRegistro').textContent=r.protocolo+' · '+r.loja+' · Pedido '+(r.pedido??'—');$('convDestino').textContent=labels[r.tipo]+' → '+labels[target]+(target==='TRC'?' — NF e SEQ sairão dos dados ativos.':' — preencha NF e SEQ se disponíveis.');$('convFiscal').hidden=target==='TRC';$('convNF').value='';$('convSEQ').value='';$('convMsg').textContent='';$('conversao').showModal();msg();}catch(e){if(token===activeToken)msg(e.message,true);}finally{setBusy(false);}}
$('cancelarConv').addEventListener('click',()=>{if(!busy){conversion=null;$('conversao').close();}});
$('conversao').addEventListener('cancel',e=>{if(busy)e.preventDefault();else conversion=null;});
$('convForm').addEventListener('submit',async e=>{e.preventDefault();if(busy||!token||!conversion||!canConvert(conversion.r))return;const {r,revisao,target}=conversion,activeToken=token,nf=target==='DEV'?$('convNF').value:'',seq=target==='DEV'?$('convSEQ').value:'';if(!validFiscal(nf)||!validFiscal(seq)){$('convMsg').textContent='Informe apenas até 12 dígitos.';return;}setBusy(true);$('convMsg').textContent='Convertendo...';try{const {data}=await post('/rest/v1/rpc/bigmais_exp_converter_dev_trc',{p_protocolo:r.protocolo,p_revisao:revisao,p_tipo:target,p_nf:nf,p_seq:seq},true);if(token!==activeToken)return;if(data?.sucesso!==true||data.tipo!==target||data.protocoloAnterior!==r.protocolo||typeof data.protocolo!=='string'||!data.protocolo.startsWith(target+'-'))throw Error('Resposta inesperada.');conversion=null;$('conversao').close();await refreshAfterWrite(r.loja,target,'Conversão confirmada: '+r.protocolo+' → '+data.protocolo,activeToken);}catch(e){if(token!==activeToken)return;conversion=null;$('conversao').close();try{await page(filters,[null]);}catch{}if(token===activeToken)msg(e.code==='40001'?'Registro alterado por outro usuário. Abra novamente.':e.code==='23514'?'Conversão bloqueada: existe estorno vinculado.':'Não foi possível confirmar a conversão. Confira a modalidade e o pedido na listagem antes de repetir.',true);}finally{setBusy(false);}});

// SQL 16: edição completa, com revisão otimista e identidade fixa.
let editSelected=null;
const ed=id=>$('ed_'+id);
function syncEditControls(){ed('novaCampos').disabled=busy;ed('salvarNova').disabled=busy;ed('cancelarNova').disabled=busy;ed('novaTipo').disabled=busy;ed('novaLoja').disabled=true;}
function clearEditSession(){editSelected=null;if(ed('nova').open)ed('nova').close();ed('novaForm').reset();ed('novaLoja').replaceChildren();ed('novaMsg').textContent='';$('edRegistro').textContent='';}
for(const id of ['novaTipo','compraInteira','entregueLoja'])ed(id).addEventListener('change',()=>updateNewFields('ed_'));
function fillEdit(r,data){
 if(!data||data.protocolo!==r.protocolo||data.tipo!==r.tipo||data.loja!==r.loja||! /^[a-f0-9]{32}$/.test(data.revisao??'')||!data.dados||typeof data.dados!=='object')throw Error('Resposta de edição inesperada. Confira o SQL 16.');
 const d=data.dados;
 if(!d.cliente||!Array.isArray(d.produtos)||typeof d.compraInteira!=='boolean'||typeof d.entregueEmLoja!=='boolean'||!d.endereco||[d.numeroPedido,d.cliente.nome,d.cliente.cpf,d.cliente.telefone,d.motivo,d.observacao].some(x=>typeof x!=='string')||d.produtos.some(x=>typeof x?.sku!=='string'||typeof x?.quantidade!=='string')||(r.tipo==='DEV'&&(!validFiscal(d.nfPedido)||!validFiscal(d.sequenciaCliente))))throw Error('Registro incompleto ou incompatível. Nenhum dado foi alterado.');
 ed('novaForm').reset();const motivo=ed('novoMotivo');for(const opt of motivo.querySelectorAll('[data-legado-dev813]'))opt.remove();if(d.motivo&&!Array.from(motivo.options).some(o=>o.value===d.motivo)){const opt=new Option(d.motivo,d.motivo);opt.dataset.legadoDev813='1';motivo.add(opt);}ed('novaTipo').value=r.tipo;ed('novaLoja').replaceChildren(new Option(r.loja,r.loja));
 for(const [id,val] of Object.entries({novoPedido:d.numeroPedido,novoCliente:d.cliente.nome,novoCpf:d.cliente.cpf,novoTelefone:d.cliente.telefone,novoMotivo:d.motivo,novaObs:d.observacao,novoNF:d.nfPedido??'',novoSEQ:d.sequenciaCliente??'',itensTexto:d.produtos.map(x=>x.sku+';'+x.quantidade).join('\n')}))ed(id).value=val;
 catResetEdit.seed(d.produtos);ed('compraInteira').checked=d.compraInteira;ed('entregueLoja').checked=d.entregueEmLoja;
 for(const k of addressKeys)ed('end_'+k).value=typeof d.endereco[k]==='string'?d.endereco[k]:'';
 updateNewFields('ed_');syncEditControls();$('edRegistro').textContent=r.protocolo+' · '+r.loja;ed('novaMsg').textContent='';editSelected={r,revisao:data.revisao};
}
function editPayload(){const d=readNew('ed_');if(!editSelected||d.loja!==editSelected.r.loja)throw Error('Identidade da solicitação divergente. Reabra a edição.');const tipo=d.tipo;delete d.loja;delete d.tipo;return {p_protocolo:editSelected.r.protocolo,p_revisao:editSelected.revisao,p_tipo:tipo,p_dados:d};}
async function askEdit(r){if(busy||!token||!canConvert(r))return;const activeToken=token;setBusy(true);msg('Carregando solicitação...');try{const {data}=await post('/rest/v1/rpc/bigmais_exp_ler_edicao_dev_trc',{p_protocolo:r.protocolo},true);if(token!==activeToken)return;fillEdit(r,data);ed('nova').showModal();msg();}catch(e){if(token===activeToken){clearEditSession();if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente.',true);}else msg(e.code==='42501'?'Edição indisponível: confira o status, a loja e se existe estorno vinculado.':e.message,true);}}finally{setBusy(false);}}
ed('cancelarNova').addEventListener('click',()=>{if(!busy)clearEditSession();});
ed('nova').addEventListener('cancel',e=>{e.preventDefault();if(!busy)clearEditSession();});
ed('novaForm').addEventListener('submit',async e=>{e.preventDefault();if(busy||!token||!editSelected||!canConvert(editSelected.r))return;let payload;try{payload=editPayload();}catch(e){ed('novaMsg').textContent=e.message;return;}const activeToken=token,r=editSelected.r;if(payload.p_tipo!==r.tipo&&!confirm('Alterar modalidade de '+labels[r.tipo]+' para '+labels[payload.p_tipo]+'? Um novo protocolo será gerado, mantendo o histórico da alteração.'))return;setBusy(true);ed('novaMsg').textContent='Salvando alterações...';try{const {data}=await post('/rest/v1/rpc/bigmais_exp_editar_solicitacao_dev813',payload,true);if(token!==activeToken)return;if(data?.sucesso!==true||(payload.p_tipo===r.tipo?data.protocolo!==r.protocolo:data.protocoloAnterior!==r.protocolo||typeof data.protocolo!=='string'||!data.protocolo.startsWith(payload.p_tipo+'-'))||typeof data.alterado!=='boolean'||! /^[a-f0-9]{32}$/.test(data.revisao??''))throw Error('Resposta inesperada.');clearEditSession();await refreshAfterWrite(r.loja,payload.p_tipo,data.alterado?'Alterações salvas: '+data.protocolo+'.':'Nenhuma alteração necessária.',activeToken);}catch(e){if(token!==activeToken)return;if(e.code==='22023'){ed('novaMsg').textContent='Dados rejeitados pelo servidor. Confira os campos, SKU e quantidades.';}else{clearEditSession();if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente e confira o registro antes de repetir.',true);}else{try{await page(filters,[null]);}catch{}if(token===activeToken)msg(e.code==='40001'?'Outro usuário alterou a solicitação. Abra novamente e confira os dados atuais.':e.code==='23514'||e.code==='42501'?'Edição bloqueada pelo servidor. Confira o status, vínculo com estorno e permissões.':'Não foi possível confirmar a gravação. Reabra e confira os dados antes de repetir.',true);}}}finally{setBusy(false);}});

// SQL 18: criação de EST exclusivamente a partir de DEV concluída.
let estSelected=null;
function canRequestEst(r){return !!r&&r.tipo==='DEV'&&r.status==='Concluída'&&r.estorno_ativo===false&&podeLoja('criar_estorno',r.loja);}
function canEditEstDev815(r){return !!r&&r.tipo==='EST'&&['Em andamento','Aguardando Financeiro'].includes(r.status)&&podeLoja('consultar',r.loja)&&podeLoja('editar_dev_trc',r.loja)&&podeLoja('criar_estorno',r.loja);}
function syncEstControls(){$('estCampos').disabled=busy;$('estSalvar').disabled=busy;$('estCancelar').disabled=busy;}
function clearEstSession(){estSelected=null;$('estTitulo').textContent='Novo estorno';$('estNotaDev815').textContent='Os dados do pedido e do cliente serão herdados da devolução. Nenhum pagamento será efetuado.';$('estSalvar').textContent='Salvar estorno';if($('estorno').open)$('estorno').close();$('estForm').reset();$('estMotivo').querySelectorAll('[data-herdado-dev7]').forEach(x=>x.remove());for(const id of ['estNF','estSEQ']){$(id).readOnly=false;$(id).value='';}for(const id of ['estRegistro','estNFNota','estSEQNota','estMsg'])$(id).textContent='';}
function estPaymentFields(){const unpaid=$('estNaoPago').checked;$('estFinanceiro').hidden=unpaid;$('estZeroNota').hidden=!unpaid;for(const id of ['estPagamento','estValorPedido','estValorDevolvido']){$(id).disabled=unpaid;$(id).required=!unpaid;}}
$('estNaoPago').addEventListener('change',estPaymentFields);
function fillEst(r,d){
 if(!d||d.protocoloDevolucao!==r.protocolo||d.loja!==r.loja||d.pedido!==r.pedido||! /^[a-f0-9]{32}$/.test(d.revisao??'')||typeof d.nfPedido!=='string'||typeof d.sequenciaCliente!=='string'||!validFiscal(d.nfPedido)||!validFiscal(d.sequenciaCliente)||d.nfPendente!==(d.nfPedido==='')||d.seqPendente!==(d.sequenciaCliente===''))throw Error('Resposta fiscal inesperada. Confira o SQL 18 e os dados da devolução.');
 clearEstSession();estSelected={r,d};$('estRegistro').textContent=r.protocolo+' · '+r.loja+' · Pedido '+(r.pedido??'—');
 for(const [id,value,pend] of [['estNF',d.nfPedido,d.nfPendente],['estSEQ',d.sequenciaCliente,d.seqPendente]]){$(id).value=value;$(id).readOnly=!pend;$(id+'Nota').textContent=pend?'Pendente — preenchimento obrigatório.':'Importado da devolução — protegido.';$(id+'Nota').classList.toggle('pendencia',pend);}
 $('estNaoPago').checked=false;$('estPagamento').value='';$('estValorPedido').value='';$('estValorDevolvido').value='';$('estNFDev').value='';$('estMotivo').value='Estorno de devolução';$('estObs').value='';estPaymentFields();
}
// Valores em centavos inteiros, sem erros de ponto flutuante; usa o formato aceito pelo SQL 18.
function parseEstMoney(raw){const s=String(raw).trim().replace(/^R\$\s*/, '');if(!/^(?:[0-9]{1,9}|[0-9]{1,3}(?:\.[0-9]{3}){1,2}),[0-9]{2}$/.test(s))throw Error('Informe os valores no formato 100,00 ou 1.234,56.');const normalized=s.replace(/\./g,'');const cents=Number(normalized.replace(',',''));if(!Number.isSafeInteger(cents)||cents<1||cents>99999999999)throw Error('Informe valores positivos dentro do limite permitido.');return {cents,text:'R$ '+normalized};}
function estPayload(){if(!estSelected)throw Error('Reabra a solicitação de estorno.');const {r,d}=estSelected,nf=$('estNF').value,seq=$('estSEQ').value,nfDev=$('estNFDev').value,unpaid=$('estNaoPago').checked,motivo=$('estMotivo').value.trim(),obs=$('estObs').value;
 if(![nf,seq,nfDev].every(v=>/^[0-9]{1,12}$/.test(v)))throw Error('NF do pedido, NF da devolução e SEQ são obrigatórias (até 12 dígitos).');
 if((!d.nfPendente&&nf!==d.nfPedido)||(!d.seqPendente&&seq!==d.sequenciaCliente))throw Error('Os dados herdados não podem ser alterados.');
 if(!motivo||motivo.length>500||obs.length>2000)throw Error('Confira motivo e observações.');
 let pag='Não pago (Compra cancelada)',vp='R$ 0,00 (Não pago)',vd=vp;
 if(!unpaid){pag=$('estPagamento').value;if(!['Crédito','PIX','PicPay','POS (Alimentação/Refeição)'].includes(pag))throw Error('Selecione a forma de pagamento.');const a=parseEstMoney($('estValorPedido').value),b=parseEstMoney($('estValorDevolvido').value);if(b.cents>a.cents)throw Error('O valor do estorno não pode superar o valor do pedido.');vp=a.text;vd=b.text;}
 return {p_protocolo:r.protocolo,p_revisao:d.revisao,p_dados:{nfPedido:nf,sequenciaCliente:seq,nfDevolucao:nfDev,pedidoNaoPago:unpaid,formaPagamento:pag,valorPedido:vp,valorDevolvido:vd,motivo,observacao:obs}};
}
async function askEditEstDev815(r){
 if(busy||!token||!canEditEstDev815(r))return;const active=token;setBusy(true);msg('Carregando estorno...');
 try{
  const {data:d}=await post('/rest/v1/rpc/bigmais_exp_ler_edicao_estorno_dev815',{p_protocolo:r.protocolo},true);
  if(token!==active)return;
  if(!d||d.protocolo!==r.protocolo||d.tipo!=='EST'||d.status!==r.status||d.loja!==r.loja||!devAuthTokenValido(d.revisao)||typeof d.pedidoNaoPago!=='boolean')throw Error('Registro alterado ou indisponível. Atualize a consulta.');
  clearEstSession();estOrigemDev6=false;
  const fiscal={...d,nfPedido:d.nfHerdada||'',sequenciaCliente:d.seqHerdada||'',nfPendente:!d.nfHerdada,seqPendente:!d.seqHerdada};
  estSelected={r,d:fiscal,editar:true};$('estTitulo').textContent='Editar solicitação de estorno';$('estSalvar').textContent='Salvar alterações';
  $('estRegistro').textContent=r.protocolo+' · '+r.loja+' · Pedido '+r.pedido+' · '+r.status+(d.protocoloDevolucao?' · Ref: '+d.protocoloDevolucao:'');
  $('estNotaDev815').textContent=r.status==='Aguardando Financeiro'?'O estorno já foi encaminhado. Se alterar os dados, informe o Financeiro e utilize a prévia de e-mail atualizada. O status será mantido.':'Edite os dados do estorno. O protocolo, a devolução vinculada e o status serão mantidos.';
  for(const [id,v,herdado] of [['estNF',d.nfPedido,d.nfHerdada],['estSEQ',d.sequenciaCliente,d.seqHerdada]]){$(id).value=herdado||v||'';$(id).readOnly=!!herdado;$(id+'Nota').textContent=herdado?'Importado da devolução — protegido.':'';$(id+'Nota').classList.remove('pendencia');}
  $('estNFDev').value=d.nfDevolucao||'';$('estNaoPago').checked=d.pedidoNaoPago;$('estPagamento').value=d.formaPagamento||'';
  $('estValorPedido').value=d.pedidoNaoPago?'':String(d.valorPedido||'').replace(/^R\$\s*/,'');$('estValorDevolvido').value=d.pedidoNaoPago?'':String(d.valorDevolvido||d.valorEstorno||'').replace(/^R\$\s*/,'');
  herdarEstDev7(d);estPaymentFields();previaEstDev6();$('estorno').showModal();msg();
 }catch(e){if(token===active){clearEstSession();if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente.',true);}else msg(e.code==='42501'?'Edição indisponível: confira as permissões e o status.':e.message,true);}}finally{setBusy(false);}
}
async function askEst(r,origem=false){if(busy||!token||!canRequestEst(r))return;const activeToken=token;setBusy(true);msg('Verificando elegibilidade da devolução...');try{const {data}=await post('/rest/v1/rpc/bigmais_exp_ler_criacao_estorno',{p_protocolo:r.protocolo},true);if(token!==activeToken)return;const {data:dev}=await post('/rest/v1/rpc/bigmais_exp_documento52',{p_protocolo:r.protocolo},true);if(token!==activeToken)return;if(!dev||dev.protocolo!==r.protocolo||dev.revisao!==data.revisao)throw Error('Devolução alterada. Atualize a consulta.');fillEst(r,data);herdarEstDev7(dev);estOrigemDev6=origem;$('estorno').showModal();previaEstDev6();msg();}catch(e){if(token!==activeToken)return;clearEstSession();if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente.',true);}else msg(e.code==='42501'?'Devolução indisponível: pode existir estorno ativo ou faltar permissão.':e.message,true);}finally{setBusy(false);}}
$('estCancelar').addEventListener('click',()=>{if(!busy){clearEstSession();if(estOrigemDev6){estOrigemDev6=false;abrirSeletorEstDev6();}}});$('estorno').addEventListener('cancel',e=>{e.preventDefault();if(!busy)clearEstSession();});
$('estForm').addEventListener('submit',async e=>{e.preventDefault();if(busy||!token||!estSelected||!(estSelected.editar?canEditEstDev815(estSelected.r):canRequestEst(estSelected.r)))return;let payload;try{payload=estPayload();}catch(e){$('estMsg').textContent=e.message;return;}const r=estSelected.r,activeToken=token,editar=estSelected.editar===true;if(editar){if(r.status==='Aguardando Financeiro'&&!confirm('Salvar alterações no estorno já encaminhado ao Financeiro? Informe o Financeiro sobre os dados atualizados antes do pagamento.'))return;setBusy(true);$('estMsg').textContent='Salvando alterações...';try{const {data}=await post('/rest/v1/rpc/bigmais_exp_editar_estorno_dev815',payload,true);if(token!==activeToken)return;if(data?.sucesso!==true||data.protocolo!==r.protocolo||data.status!==r.status||!devAuthTokenValido(data.revisao))throw Error('Resultado não confirmado.');clearEstSession();await refreshAfterWrite(r.loja,'EST',data.alterado?'Estorno atualizado.'+(r.status==='Aguardando Financeiro'?' Informe o Financeiro e utilize a prévia atualizada.':''):'Nenhuma alteração necessária.',activeToken);}catch(err){if(token===activeToken){if(err.code==='22023')$('estMsg').textContent='Confira NF, SEQ, motivo e valores.';else{clearEstSession();if(err.status===401){clearSession();msg('Sessão inválida. Entre novamente.',true);}else{try{await page(filters,[null]);}catch{}if(token===activeToken)msg(err.code==='40001'?'Registro alterado. Reabra a edição.':err.code==='42501'?'Edição não autorizada ou estorno já finalizado.':'Não foi possível confirmar a alteração. Confira o histórico.',true);}}}}finally{setBusy(false);}return;}setBusy(true);$('estMsg').textContent='Criando estorno...';try{const {data}=await post('/rest/v1/rpc/bigmais_exp_criar_estorno',payload,true);if(token!==activeToken)return;if(data?.sucesso!==true||data.status!=='Em andamento'||data.protocoloDevolucao!==r.protocolo||typeof data.protocolo!=='string'||!/^EST-\d{6}-\d{4,9}$/.test(data.protocolo))throw Error('Resposta inesperada.');clearEstSession();await refreshAfterWrite(r.loja,'EST','Estorno '+data.protocolo+' criado a partir de '+r.protocolo+'. Nenhum pagamento efetuado.',activeToken);}catch(e){if(token!==activeToken)return;if(e.code==='22023'){$('estMsg').textContent='Dados rejeitados pelo servidor. Confira NF, SEQ, forma de pagamento e valores.';}else{clearEstSession();if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente e confira o estorno antes de repetir.',true);}else{try{await page(filters,[null]);}catch{}if(token===activeToken)msg(e.code==='23505'?'Já existe estorno ativo para esta devolução. Consulte os estornos.':e.code==='40001'?'Devolução alterada. Abra novamente para conferir os dados.':e.code==='42501'?'Operação não autorizada ou devolução indisponível.':'Não foi possível confirmar a criação. Confira os estornos antes de tentar novamente.',true);}}}finally{setBusy(false);}});

// Integracao com servidor Google: nunca envia chave elevada ao navegador.
let pdfSelected=null,pdfRevision=null,pdfUrl=null;
function canFinishPdf(r){return !!r&&r.tipo==='EST'&&r.status==='Aguardando Financeiro'&&podeLoja('concluir_estorno',r.loja);}
function canDownloadPdf(r){return !!r&&r.tipo==='EST'&&r.status==='Concluída'&&r.comprovante_disponivel===true&&podeLoja('consultar',r.loja);}
function clearPdfSession(){limparWhatsDev8('pdf');pdfArquivoDev8=null;pdfSelected=null;pdfRevision=null;if(pdfUrl){URL.revokeObjectURL(pdfUrl);pdfUrl=null;}$('pdfLink').removeAttribute('href');$('pdfLink').removeAttribute('download');$('pdfTexto').value='';$('pdfForm').reset();$('pdfResultado').hidden=true;if($('pdfDialog').open)$('pdfDialog').close();}
function pdfMsg(t,e=false){$('pdfMsg').textContent=t;$('pdfMsg').classList.toggle('erro',e);}
function pdfRpc(method,payload){return edgeDev(method==='finish'?'concluirPortalExperimental':'baixarPortalExperimental',payload);}
async function openPdf(r){
 if(busy||!token||(!canFinishPdf(r)&&!canDownloadPdf(r)))return;
 clearPdfSession();pdfSelected=r;const active=token;
 $('pdfTitulo').textContent=canFinishPdf(r)?'Concluir estorno com PDF':'Comprovante e mensagem';$('pdfRegistro').textContent=`${r.protocolo} · ${r.loja} · Pedido ${r.pedido??'—'}`;$('pdfForm').hidden=!canFinishPdf(r);pdfMsg('Verificando permissões...');$('pdfDialog').showModal();setBusy(true);$('pdfFechar').disabled=true;$('pdfSalvar').disabled=true;
 try{
  if(canFinishPdf(r)){const {data}=await post('/rest/v1/rpc/bigmais_exp_preparar_comprovante',{p_protocolo:r.protocolo},true);if(token!==active||pdfSelected!==r)return;if(data?.protocolo!==r.protocolo||data.status!=='Aguardando Financeiro'||!(/^[a-f0-9]{32}$/).test(data.revisao||''))throw new Error('Estorno indisponível.');pdfRevision=data.revisao;pdfMsg(r.estorno_historico?'Confira os dados originais do estorno e o comprovante antes de concluir. Nenhum pagamento será efetuado.':'Selecione o comprovante PDF. Nenhum pagamento será efetuado.');}
  else {const data=await pdfRpc('download',{token:active,protocolo:r.protocolo});if(token!==active||pdfSelected!==r)return;if(!data?.ok)throw new Error(data?.mensagem||'Acesso não confirmado.');if(data.protocolo!==r.protocolo||data.nome!==r.protocolo+'.pdf'||typeof data.pdf!=='string'||data.pdf.length>13981016||!Number.isSafeInteger(data.bytes)||data.bytes<16||data.bytes>10485760)throw new Error('Resposta inválida.');const raw=atob(data.pdf);if(raw.length!==data.bytes)throw new Error('Tamanho inválido.');pdfUrl=URL.createObjectURL(new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:'application/pdf'}));$('pdfLink').href=pdfUrl;$('pdfLink').download=data.nome;pdfArquivoDev8=new File([Uint8Array.from(raw,c=>c.charCodeAt(0))],data.nome,{type:'application/pdf'});$('pdfTexto').value=data.mensagem;$('pdfResultado').hidden=false;pdfMsg('Comprovante privado validado.');try{const {data:o}=await post('/rest/v1/rpc/bigmais_exp_documento52',{p_protocolo:r.protocolo},true);if(token!==active||pdfSelected!==r)return;if(o?.protocolo!==r.protocolo||o.tipo!=='EST'||o.status!=='Concluída'||o.loja!==r.loja||!devAuthTokenValido(o.revisao))throw Error('Dados da mensagem não confirmados.');const m=devComMontar(o,'whatsapp');if(!m)throw Error('Mensagem indisponível.');$('pdfTexto').value=m.texto+'\n\nSegue o comprovante em PDF.';prepararWhatsDev8('pdf',o,active);}catch(e){if(token===active&&pdfSelected===r)pdfMsg('PDF disponível. Não foi possível preparar a mensagem: '+e.message,true);}}
 }catch(e){if(token===active)pdfMsg(e.message,true);}finally{setBusy(false);$('pdfFechar').disabled=false;syncPdfDev8();}
}
$('pdfForm').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!token||!pdfSelected||!pdfRevision||!canFinishPdf(pdfSelected))return;const r=pdfSelected,active=token,rev=pdfRevision,file=$('pdfArquivo').files[0];let concluido=false;if(!file||!(/\.pdf$/i).test(file.name)||file.size<16||file.size>10485760||!$('pdfAceiteDev8').checked){pdfMsg('Selecione um PDF de até 10 MiB e confirme que a operação não poderá ser desfeita.',true);return;}setBusy(true);$('pdfFechar').disabled=true;$('pdfSalvar').disabled=true;pdfMsg('Validando e armazenando o comprovante...');
 try{const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Falha na leitura do arquivo.'));reader.readAsDataURL(file);});if(token!==active||pdfSelected!==r)return;const data=await pdfRpc('finish',{token:active,protocolo:r.protocolo,revisao:rev,confirmacao:'PROD',pdf:encoded});if(token!==active||pdfSelected!==r)return;if(!data?.ok||data.protocolo!==r.protocolo)throw new Error(data?.mensagem||'Conclusão não confirmada.');concluido=true;clearPdfSession();try{await page(filters||currentFilters(),[null]);msg('Estorno concluído e PDF registrado: '+r.protocolo);}catch(_){msg('Conclusão confirmada. Atualize a consulta para ver o novo status.');}}
 catch(e){if(token===active)pdfMsg(e.message+' Confira o status antes de repetir.',true);}finally{setBusy(false);$('pdfFechar').disabled=false;syncPdfDev8();}if(concluido&&token===active&&!busy)await openPdf({...r,status:'Concluída',comprovante_disponivel:true});
});
$('pdfFechar').addEventListener('click',()=>{if(!busy)clearPdfSession();});$('pdfDialog').addEventListener('cancel',e=>{e.preventDefault();if(!busy)clearPdfSession();});$('pdfCopiar').addEventListener('click',async()=>{if(!pdfUrl)return;try{await navigator.clipboard.writeText($('pdfTexto').value);pdfMsg('Prévia de mensagem copiada.');}catch(_){$('pdfTexto').focus();$('pdfTexto').select();pdfMsg('Pressione Ctrl+C para copiar.');}});window.addEventListener('pagehide',()=>{if(pdfUrl)URL.revokeObjectURL(pdfUrl);});

// 027: consulta de entregas. O servidor 026 decide todas as permissoes.
let entFilters=null,entCursors=[null],entNext=null,entLojas=[],entAcesso=null;
const entInt=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0});
const entMoney=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const entFields=['entInicio','entFim','entLoja','entId','entBuscaHistoricoDev2','entConsultar','entLimpar'];
function entMsg(t='',error=false){$('entMensagem').textContent=t;$('entMensagem').classList.toggle('erro',error);}
function syncEntControls(){syncDoc53();if(!$('painelHome54').hidden)renderHome54();$('semModulos48').hidden=!token||!!permissions?.acoes?.length||minDisponivel48;$('tabSolicitacoes').hidden=!temAcao('consultar');$('tabEntregas').hidden=!temAcao('consultar_entregas');for(const id of ['tabSolicitacoes','tabEntregas','tabMinhas48'])$(id).disabled=busy;for(const id of entFields)$(id).disabled=busy||entAcesso===false;$('entAnterior').disabled=busy||entAcesso===false||entCursors.length<2||!entFilters;$('entProxima').disabled=busy||entAcesso===false||!entNext||!entFilters;for(const b of $('entLinhas').querySelectorAll('button'))b.disabled=busy;syncEntEditor();syncEnt31();}
function setModule(deliveries){guardarModuloDev83(deliveries);if(deliveries!==true)limpaRelDev2();if(deliveries!=='min')clearMinSession();$('painelHome54').hidden=deliveries!=='home';$('tabHome54').classList.toggle('sec',deliveries!=='home');$('tabHome54').setAttribute('aria-pressed',String(deliveries==='home'));if(deliveries==='home')renderHome54();const ac=deliveries==='ac'||deliveries==='cad',cad=ac&&cadAdmin();if(!cad)cadClear();if(!ac)acClear();$('painelAcessos').hidden=!ac;cadSyncPanels();$('painelEntregas').hidden=deliveries!==true;$('painelSolicitacoes').hidden=deliveries!==false||!temAcao('consultar');for(const [id,active] of [['tabSolicitacoes',deliveries===false],['tabEntregas',deliveries===true],['tabCadastros',cad],['tabAcessos',ac],['tabMinhas48',deliveries==='min']]){$(id).classList.toggle('sec',!active);$(id).setAttribute('aria-pressed',String(active));}}
function entDefaultDates(){// Periodo conhecido da massa ficticia; livremente editavel.
 const hoje=hoje59();$('entInicio').value=hoje.slice(0,8)+'01';$('entFim').value=hoje;}
function entClearRows(){entFilters=null;entCursors=[null];entNext=null;$('entLinhas').replaceChildren();$('entTabela').hidden=true;$('entResumoFiltro').textContent='Consulte o histórico para exibir os totais.';$('entQuantidadeRotulo').textContent='Quantidade de entregas';$('entQuantidadeRotulo').title='Soma das entregas dos motoristas, sem duplicar a participação dos ajudantes';for(const id of ['entTotal','entQuantidade','entComissao','entTempo','entPagina'])$(id).textContent='—';}
function resetEntregas(){clearEnt31();clearEntEditor();entClearRows();entLojas=[];entAcesso=null;$('entLoja').replaceChildren(new Option('Minhas lojas',''));$('entId').value='';$('entBuscaHistoricoDev2').value='';histPeopleDev2.clear();$('entPessoasDev2').replaceChildren();for(const id of ['pdf-loja','rh-loja','pdf-entregador'])$(id).replaceChildren();for(const id of ['pdf-inicio','pdf-fim','rh-mes'])$(id).value='';limpaRelDev2();entDefaultDates();entMsg();setModule(false);syncEntControls();}
function entReadFilters(){const inicio=$('entInicio').value,fim=$('entFim').value,loja=$('entLoja').value||null,id=$('entId').value.trim()||null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(inicio)||!/^\d{4}-\d{2}-\d{2}$/.test(fim)||inicio<'2000-01-01'||fim>'2100-12-31'||fim<inicio||(Date.parse(fim)-Date.parse(inicio))/86400000>365)throw new Error('Informe um período válido de até 366 dias.');
 return {p_inicio:inicio,p_fim:fim,p_loja:loja,p_entregador_id:id,p_limite:10};}
function entValidNumber(v,integer=false){return (typeof v==='number'||(typeof v==='string'&&/^\d+(\.\d+)?$/.test(v)))&&Number.isFinite(Number(v))&&Number(v)>=0&&(!integer||Number.isSafeInteger(Number(v)));}
function entValidate(d){if(!d||!Array.isArray(d.registros)||d.registros.length>10||!Array.isArray(d.lojas)||!d.lojas.every(x=>typeof x==='string')||!entValidNumber(d.totalLancamentos,true)||!entValidNumber(d.totalEntregas,true)||!entValidNumber(d.totalMotoristas,true)||!entValidNumber(d.totalComissao)||!(d.proximoCursor===null||(typeof d.proximoCursor?.id==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d.proximoCursor?.data||'')))||d.registros.some(r=>!r||typeof r.id!=='string'||typeof r.entregador_id!=='string'||typeof r.loja!=='string'||!d.lojas.includes(r.loja)||!/^\d{4}-\d{2}-\d{2}$/.test(r.data||'')||!entValidNumber(r.quantidade,true)||!entValidNumber(r.tarifa_unitaria)||!entValidNumber(r.valor_comissao)))throw new Error('Resposta de entregas inválida. Confira o SQL 26.');}
function entResumo(d,f){const individual=!!f.p_entregador_id;return {quantidade:Number(individual?d.totalEntregas:d.totalMotoristas),rotulo:individual?'Entregas do entregador':'Quantidade de entregas',descricao:individual?'Soma das quantidades lançadas para o entregador selecionado.':'Soma das entregas dos motoristas, sem duplicar a participação dos ajudantes',escopo:'Totais de '+f.p_inicio.split('-').reverse().join('/')+' a '+f.p_fim.split('-').reverse().join('/')+' · '+(f.p_loja||'Todas as lojas autorizadas')+(individual?' · '+(histPeopleDev2.get(f.p_entregador_id)||f.p_entregador_id):'')};}
function entFiltroInclui(f,p,loja){return p.p_data>=f.p_inicio&&p.p_data<=f.p_fim&&(!f.p_loja||f.p_loja===loja)&&(!f.p_entregador_id||f.p_entregador_id===p.p_entregador_id);}
function entRender(d,ms){const resumo=entResumo(d,entFilters);$('entResumoFiltro').textContent=resumo.escopo;$('entQuantidadeRotulo').textContent=resumo.rotulo;$('entQuantidadeRotulo').title=resumo.descricao;$('entTotal').textContent=entInt.format(Number(d.totalLancamentos));$('entQuantidade').textContent=entInt.format(resumo.quantidade);$('entComissao').textContent=entMoney.format(Number(d.totalComissao));$('entTempo').textContent=ms+' ms';
 const frag=document.createDocumentFragment();for(const r of d.registros){const tr=document.createElement('tr');for(const [field,val] of [['data',r.data.split('-').reverse().join('/')],['loja',r.loja],['entregador_nome',r.entregador_nome],['entregador_chapa',r.entregador_chapa],['funcao',r.funcao],['tarifa_unitaria',entMoney.format(Number(r.tarifa_unitaria))],['quantidade',entInt.format(Number(r.quantidade))],['valor_comissao',entMoney.format(Number(r.valor_comissao))]]){const td=document.createElement('td');if(field==='entregador_nome'){const b=document.createElement('button');b.type='button';b.className='entFiltroNome';b.textContent=val||r.entregador_id;b.title='Filtrar por '+r.entregador_id;b.addEventListener('click',()=>{if(busy||!entFilters)return;$('entId').value=r.entregador_id;$('entBuscaHistoricoDev2').value=histLabelDev2(r);entSubmit();});td.append(b);}else{td.textContent=val??'—';if(['tarifa_unitaria','quantidade','valor_comissao'].includes(field))td.className='entNumerico';}tr.append(td);}const actions=document.createElement('td');const edit=document.createElement('button');edit.type='button';edit.className='sec';edit.textContent='Editar lançamento';edit.addEventListener('click',()=>openEntEditor(r));if(podeLoja('editar_entregas',r.loja))actions.append(edit);const del=document.createElement('button');del.type='button';del.className='sec';del.textContent='Excluir lançamento';del.addEventListener('click',()=>openEntDelete(r));if(podeLoja('excluir_entregas',r.loja))actions.append(del);if(!actions.hasChildNodes())actions.textContent='—';tr.append(actions);frag.append(tr);}$('entLinhas').replaceChildren(frag);$('entTabela').hidden=d.registros.length===0;$('entPagina').textContent=`Página ${entCursors.length} · ${d.registros.length} registros`;entMsg(d.registros.length?'':'Nenhum lançamento encontrado no período e filtros selecionados.');}
async function entQuery(f,cs,editorDefaults=null,refresh=false){if(busy||!token||entAcesso===false)return;const active=token,cur=cs.at(-1);setBusy(true);if(!refresh)entClearRows();if(!refresh)entMsg('Consultando entregas...');try{const {data,ms}=await post('/rest/v1/rpc/bigmais_exp_consultar_entregas',{...f,p_cursor_data:cur?.data??null,p_cursor_id:cur?.id??null},true);if(token!==active)return;entValidate(data);entAcesso=true;entLojas=data.lojas.slice();entFilters=f;entCursors=cs;entNext=data.proximoCursor;$('entLoja').replaceChildren(new Option(entLojas.length>1?'Todas as lojas autorizadas':'Minhas lojas',''));for(const l of entLojas)$('entLoja').add(new Option(l,l));$('entInicio').value=f.p_inicio;$('entFim').value=f.p_fim;$('entId').value=f.p_entregador_id||'';$('entLoja').value=f.p_loja||'';addHistDev2(data.registros);entRender(data,ms);syncRelDev2();registrarAtualizacao6('ent');if(refresh)return true;}catch(e){if(token!==active)return; if(!refresh||e.status===401||e.status===403||e.code==='42501')entClearRows();if(e.status===401){clearSession();msg('Sessão encerrada ou inválida. Entre novamente.',true);}else if(e.code==='42501'||e.status===403){entAcesso=false;entLojas=[];$('entLoja').replaceChildren(new Option('Sem acesso',''));entMsg('Seu perfil não possui autorização para consultar entregas. Nenhum dado foi exibido.',true);}else entMsg(e.message||'Falha na consulta de entregas.',true);if(refresh)return false;}finally{setBusy(false);}if(token===active&&!$('painelEntregas').hidden&&entAcesso===true&&entFilters&&!entEditor&&temAcao('criar_entregas'))await openEntEditor(null,editorDefaults);}
function entSubmit(){if(busy||!token||entAcesso===false)return;try{resolveHistDev2();entQuery(entReadFilters(),[null]);}catch(e){entMsg(e.message,true);syncEntControls();}}
$('tabSolicitacoes').addEventListener('click',async()=>{if(!busy&&token&&temAcao('consultar')){setModule(false);msg();if(!filters){setBusy(true);try{await page(currentFilters(),[null]);}catch(e){msg(e.message,true);}finally{setBusy(false);}}}});
$('tabEntregas').addEventListener('click',()=>{if(busy||!token)return;const fromCad=!$('painelCadastros').hidden||!$('painelAcessos').hidden;setModule(true);msg();if(!$('entInicio').value)entDefaultDates();if(fromCad||(entAcesso===null&&!entFilters))entSubmit();else if(entAcesso===true&&entFilters&&!entEditor&&temAcao('criar_entregas'))openEntEditor();});
$('entForm').addEventListener('submit',e=>{e.preventDefault();entSubmit();});
$('entLimpar').addEventListener('click',()=>{if(busy||entAcesso===false)return;entDefaultDates();$('entLoja').value='';$('entId').value='';$('entBuscaHistoricoDev2').value='';entSubmit();});
$('entAnterior').addEventListener('click',()=>{if(entFilters&&entCursors.length>1)entQuery(entFilters,entCursors.slice(0,-1));});
$('entProxima').addEventListener('click',()=>{if(entFilters&&entNext)entQuery(entFilters,[...entCursors,entNext]);});
entDefaultDates();

// 029: gravacoes de entregas. Todas as permissoes e valores definitivos sao do SQL 28.
let entEditor=null,entCatalog=[],entCatalogReady=false;
function entEdMsg(t='',error=false){$('entEdMsg').textContent=t;$('entEdMsg').classList.toggle('erro',error);}
function syncEntEditor(){const b=$('entNovoFuncionarioDev3');b.hidden=!podeCadastrarEntDev7()||!temAcao('criar_entregas')||$('painelEntregas').hidden||$('portal').hidden;b.disabled=busy||!!entEditor?.uncertain||!!entEditor?.closed||!!entEditor?.original;
 $('entNova').hidden=entAcesso!==true||!entLojas.length||!temAcao('criar_entregas')||!!entEditor;
 $('entNova').disabled=busy||!entFilters;
 $('entEditorCampos').disabled=busy||!!entEditor?.uncertain||!!entEditor?.closed;
 $('entEdLoja').disabled=busy||!!entEditor?.original||!!entEditor?.uncertain;
 $('entEdSalvar').disabled=busy||!entEditor||!entCatalogReady||!!entEditor?.uncertain||!!entEditor?.closed;
 $('entEdCancelar').disabled=busy;$('rh57').hidden=!temAcao('emitir_relatorios')||!temAcao('consultar_entregas');$('rh57').disabled=busy||!entFilters||entAcesso!==true;
}
function clearEntEditor(){
 entEditor=null;entCatalog=[];entCatalogReady=false;resetEntBusca59();
 if($('entEditor').open)$('entEditor').close();$('entEditorOrigem57').after($('entEditor'));$('entEditor').classList.remove('inline57');
 $('entEditorForm').reset();$('entEdLoja').replaceChildren();$('entEdPessoa').replaceChildren(new Option('Selecione',''));
 for(const id of ['entEditorRegistro','entEdMsg'])$(id).textContent='';
 for(const id of ['entEdTarifa','entEdComissao'])$(id).textContent='—';
 $('entEdCancelar').textContent='Cancelar';$('entEdAutorDev2').value='';$('entEdAutorDev2').placeholder='';
}
function validEntId(v){return typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(v);}
function entTarifaPreview(){
 const selected=entCatalog.find(x=>entKey48(x)===$('entEdPessoa').value);
 const original=entEditor?.original;
 if(!selected)return null;
 const tarifa=Number(original&&original.entregador_id===selected.id&&original.funcao===selected.funcao?original.tarifa_unitaria:selected.tarifa);
 return Number.isFinite(tarifa)&&tarifa>0&&tarifa<=10000?tarifa:null;
}
function entPreview(){
 const t=entTarifaPreview(),q=Number($('entEdQtd').value);
 $('entEdTarifa').textContent=t===null?'—':entMoney.format(t);
 $('entEdComissao').textContent=t===null||!Number.isInteger(q)||q<1||q>10000?'—':entMoney.format(Math.round(t*100)*q/100);$('entEdComissaoVisDev2').value=$('entEdComissao').textContent==='—'?'R$ 0,00':$('entEdComissao').textContent;
}
async function entLoadCatalog(context,preferred=''){
 entCatalog=[];entCatalogReady=false;$('entEdPessoa').replaceChildren(new Option('Selecione',''));entPreview();
 const loja=$('entEdLoja').value,active=token;
 if(!entLojas.includes(loja))throw Error('Selecione uma loja autorizada.');
 const {data}=await post('/rest/v1/rpc/bigmais_exp_entregadores_atuacao48',{p_loja:loja},true);
 if(token!==active||entEditor!==context)return false;
 if(!Array.isArray(data)||data.some(x=>!x||!validEntId(x.id)||typeof x.nome!=='string'||!entValidNumber(x.tarifa)||Number(x.tarifa)<=0||Number(x.tarifa)>10000)||new Set(data.map(entKey48)).size!==data.length||data.some(x=>!['Motorista','Ajudante'].includes(x.funcao)))throw Error('Catálogo inválido. Confira o SQL 48.');
 entCatalog=data;addHistDev2(data.map(x=>({entregador_id:x.id,entregador_nome:x.nome,entregador_chapa:x.chapa}))); 
 for(const x of data)$('entEdPessoa').add(new Option(`${x.nome} · ${x.chapa??'—'} · ${x.funcao??'—'}`,entKey48(x)));
 if(preferred){const choices=data.filter(x=>x.id===preferred&&(!context.original||x.funcao===context.original.funcao));if(choices.length===1)$('entEdPessoa').value=entKey48(choices[0]);}
 entCatalogReady=data.length>0;filtraEnt59();entPreview();
 if(!data.length)entEdMsg('Nenhum entregador ativo autorizado para esta loja.',true);
 else if(preferred&&!$('entEdPessoa').value)entEdMsg('Entregador original indisponível. Selecione outro autorizado.',true);
 else entEdMsg();
 return true;
}
async function openEntEditor(row=null,defaults=null){
 if(busy||!token||entAcesso!==true||!entFilters||!entLojas.length||!(row?podeLoja('editar_entregas',row.loja):temAcao('criar_entregas')))return;
 if(entEditor?.uncertain&&!window.confirm('Gravação anterior sem confirmação. Confira o registro antes de abrir outro. Continuar?'))return;const active=token;clearEntEditor();const ctx={original:null,key:crypto.randomUUID(),uncertain:false,closed:false};entEditor=ctx;
 $('entEditorTitulo').textContent=row?'Editar lançamento':'Lançamento de Entregas';$('entEdSalvar').textContent=row?'Salvar alterações':'+ Lançar Entregas';resetEntBusca59();
 $('entEdSalvar').textContent=row?'Salvar alterações':'+ Lançar Entregas';$('entEdCancelar').textContent=row?'Cancelar':'Limpar seleção';$('entEdAutorDev2').value=row?'':(permissions?.nome?.trim()||'Não disponível');$('entEdAutorDev2').placeholder=row?'Carregando responsável...':'';
 $('entEditorRegistro').textContent=row?row.id+' · '+row.loja:'';
 for(const l of entLojas)$('entEdLoja').add(new Option(l,l));
 $('entEdLoja').value=row?.loja||(entLojas.includes(defaults?.loja)?defaults.loja:null)||entFilters.p_loja||entLojas[0];
 $('entEdData').value=defaults?.data||hoje59();$('entEdQtd').value='';$('entEdObs').value='';
 const editor=$('entEditor');if(row){$('entEditorOrigem57').after(editor);editor.classList.remove('inline57');editor.showModal();}else{$('entInline57').append(editor);editor.classList.add('inline57');editor.show();}setBusy(true);entEdMsg('Carregando dados...');
 try{
  if(row){
   const {data:r}=await post('/rest/v1/rpc/bigmais_exp_ler_entrega_edicao',{p_id:row.id},true);
   if(token!==active||entEditor!==ctx)return;
   if(!r||r.id!==row.id||r.loja!==row.loja||!validEntId(r.entregador_id)||! /^\d{4}-\d{2}-\d{2}$/.test(r.data)||! /^[a-f0-9]{32}$/.test(r.revisao??'')||typeof r.competenciaFechada!=='boolean'||!entValidNumber(r.quantidade,true)||!entValidNumber(r.tarifa_unitaria))throw Error('Resposta de edição inválida.');
   ctx.original=r;ctx.closed=r.competenciaFechada;
   $('entEdLoja').value=r.loja;$('entEdData').value=r.data;$('entEdQtd').value=String(r.quantidade);$('entEdObs').value=r.observacao??'';$('entEdAutorDev2').value=r.lancado_por||'Não disponível';$('entEdAutorDev2').placeholder='';
   if(ctx.closed){entEdMsg('Competência fechada. Alterações bloqueadas.',true);return;}
  }
  await entLoadCatalog(ctx,ctx.original?.entregador_id||'');
 }catch(e){
  if(token!==active||entEditor!==ctx)return;
  if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente.',true);}
  else {ctx.closed=true;entEdMsg(e.code==='42501'?'Operação não autorizada.':e.message,true);}
 }finally{setBusy(false);}
}
$('entNova').addEventListener('click',()=>openEntEditor());
$('entEdPessoa').addEventListener('change',()=>{entPreview();if($('entEdPessoa').value&&!$('entEdQtd').disabled){$('entEdQtd').focus();$('entEdQtd').select();}});$('entEdQtd').addEventListener('input',entPreview);
$('entEdLoja').addEventListener('change',async()=>{
 const ctx=entEditor,active=token;if(busy||!ctx||ctx.original||ctx.uncertain)return;
 setBusy(true);entEdMsg('Consultando entregadores...');
 try{await entLoadCatalog(ctx);}catch(e){if(token===active&&entEditor===ctx){if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente.',true);}else entEdMsg(e.message,true);}}finally{setBusy(false);}
});
function entEdPayload(ctx){
 const data=$('entEdData').value,loja=$('entEdLoja').value,choice=entCatalog.find(x=>entKey48(x)===$('entEdPessoa').value),id=choice?.id,q=Number($('entEdQtd').value),obs=$('entEdObs').value;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(data)||data<'2000-01-01'||data>'2100-12-31'||!entLojas.includes(loja)||!entCatalog.some(x=>x.id===id)||!Number.isInteger(q)||q<1||q>10000||obs.length>1000||/[\x00-\x1f\x7f<>]/.test(obs)||/^[=+@-]/.test(obs.trim()))throw Error('Confira os dados. Quantidade inteira de 1 a 10.000; observação sem fórmulas, controles ou HTML.');
 const p={p_data:data,p_entregador_id:id,p_quantidade:q,p_observacao:obs,p_atuacao:choice.funcao};
 if(ctx.original){if(loja!==ctx.original.loja)throw Error('A loja não pode ser alterada.');return {...p,p_id:ctx.original.id,p_revisao:ctx.original.revisao};}
 return {...p,p_chave:ctx.key,p_loja:loja};
}
function entCancelEditor(){
 if(busy)return;
 const ctx=entEditor;
 if(ctx?.uncertain&&!window.confirm('Gravação sem confirmação. Consulte o registro '+(ctx.original?.id||'exp-lanc-rpc-'+ctx.key)+' antes de criar outro lançamento. Fechar?'))return;
 if(ctx&&!ctx.original&&!ctx.uncertain&&!ctx.closed){$('entEdPessoa').value='';$('entEdBusca59').value='';$('entEdQtd').value='';$('entEdObs').value='';filtraEnt59();entPreview();return;}
 clearEntEditor();syncEntEditor();
}
$('entEdCancelar').addEventListener('click',entCancelEditor);
$('entEditor').addEventListener('cancel',e=>{e.preventDefault();entCancelEditor();});
$('entEditorForm').addEventListener('submit',async e=>{
 e.preventDefault();const ctx=entEditor,active=token;
 if(busy||!active||!ctx||ctx.uncertain||ctx.closed||!entCatalogReady)return;
 let payload;try{payload=entEdPayload(ctx);}catch(e){entEdMsg(e.message,true);return;}
 const expected=ctx.original?.id||'exp-lanc-rpc-'+ctx.key,loja=ctx.original?.loja||payload.p_loja;
 const filtroAnterior=entFilters?{...entFilters}:entReadFilters(),paginaAnterior=entCursors.slice();
 setBusy(true);entEdMsg('Salvando lançamento...');
 let success=false,result;
 try{
  const {data}=await post('/rest/v1/rpc/'+(ctx.original?'bigmais_exp_editar_entrega48':'bigmais_exp_criar_entrega48'),payload,true);
  if(token!==active||entEditor!==ctx)return;
  if(data?.sucesso!==true||data.id!==expected||!entValidNumber(data.tarifa)||!entValidNumber(data.comissao)||! /^[a-f0-9]{32}$/.test(data.revisao??''))throw Error('Resposta inesperada.');
  success=true;result=data;clearEntEditor();
 }catch(e){
  if(token!==active||entEditor!==ctx)return;
  if(e.status===401){clearSession();msg('Sessão inválida. Confira o registro antes de repetir: '+expected,true);}
  else if(e.code==='22023')entEdMsg('Dados rejeitados pelo servidor. Confira os campos e o entregador.',true);
  else if(['40001','23514','42501'].includes(e.code)){ctx.closed=true;entEdMsg(e.code==='40001'?'Outro usuário alterou o lançamento. Feche e abra novamente.':e.code==='23514'?'Competência fechada ou regra de integridade. Alteração bloqueada.':'Operação não autorizada.',true);}
  else{ctx.uncertain=true;$('entEdCancelar').textContent='Fechar';entEdMsg('Gravação não confirmada. Não repita antes de consultar o registro '+expected+'.',true);}
 }finally{setBusy(false);}
 if(success&&token===active){
  const f=filtroAnterior;
  await entQuery(f,paginaAnterior,ctx.original?null:{loja,data:payload.p_data});
  if(token===active&&!ctx.original&&entEditor){$('entEdPessoa').value='';$('entEdQtd').value='';$('entEdObs').value='';$('entEdData').value=payload.p_data;resetEntBusca59();filtraEnt59();entPreview();$('entEdBusca59').focus();}if(token===active)entMsg('Lançamento confirmado: '+expected+' · Comissão '+entMoney.format(Number(result.comissao))+(entFilters?(entFiltroInclui(f,payload,loja)?'':' · Registro fora do filtro atual do histórico. Altere o filtro para visualizá-lo.'):' · Atualize a consulta para conferir.'));
 }
});

// 031: exclusao arquivada e fechamento mensal. Autorizacao definitiva sempre no SQL 30.
let entDeleteCtx=null,entCompCtx=null;
const entMonthValid=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m)&&m>='2000-01'&&m<='2100-12';
function ent31Admin(){return (permissions?.perfil==='admin'||permissions?.escopo_global===true)&&temAcao('fechar_competencias')&&temAcao('consultar_entregas');}
function ent31Msg(id,t='',error=false){$(id).textContent=t;$(id).classList.toggle('erro',error);}
function ent31Error(e){return e.code==='42501'?'Operação não autorizada ou registro indisponível.':e.code==='40001'?'Os dados mudaram. Consulte novamente antes de confirmar.':e.code==='23514'?'Competência fechada, vazia ou inconsistente. Operação bloqueada.':e.message||'Falha na comunicação.';}
function syncEnt31(){
 $('entCompetencia').hidden=entAcesso!==true;$('entCompetencia').disabled=busy;
 $('entExCancelar').disabled=busy;$('entExConfirmar').disabled=busy||!entDeleteCtx?.ready||!!entDeleteCtx?.uncertain;
 $('entCompMes').disabled=busy;$('entCompConsultar').disabled=busy;$('entCompCancelar').disabled=busy;$('entCompAceite').disabled=busy;
 const can=ent31Admin()&&!!entCompCtx?.ready&&!entCompCtx?.uncertain&&entCompCtx.mes===$('entCompMes').value+'-01';
 $('entCompFechar').hidden=!ent31Admin();$('entCompFechar').disabled=busy||!can||!$('entCompAceite').checked;
 $('entCompAceiteWrap').hidden=!can;
}
function clearEntDelete(){entDeleteCtx=null;if($('entExcluirDialog').open)$('entExcluirDialog').close();$('entExRegistro').textContent='';ent31Msg('entExMsg');}
function clearEntComp(){entCompCtx=null;if($('entCompDialog').open)$('entCompDialog').close();$('entCompMes').value='';resetEntCompResult();}
function resetEntCompResult(){entCompCtx=null;$('entCompEstado').hidden=true;$('entCompEstado').textContent='';$('entCompResumo').hidden=true;$('entCompAceite').checked=false;for(const k of ['entCompTotal','entCompQtd','entCompValor'])$(k).textContent='—';ent31Msg('entCompMsg');}
function clearEnt31(){clearEntDelete();clearEntComp();}
function ent31SessionError(e){if(e.status===401){clearSession();msg('Sessão inválida. Entre novamente e confira o registro antes de repetir.',true);return true;}return false;}
async function openEntDelete(row){
 if(busy||!token||entAcesso!==true||!entFilters||!podeLoja('excluir_entregas',row.loja))return;
 clearEntDelete();const active=token,ctx={id:row.id,ready:false,uncertain:false};entDeleteCtx=ctx;
 $('entExRegistro').textContent=row.id+' · '+row.loja;$('entExcluirDialog').showModal();setBusy(true);ent31Msg('entExMsg','Consultando lançamento...');
 try{const {data:d}=await post('/rest/v1/rpc/bigmais_exp_ler_exclusao_entrega',{p_id:row.id},true);
 if(token!==active||ctx!==entDeleteCtx)return;
 if(!d||d.id!==row.id||d.loja!==row.loja||!/^\d{4}-\d{2}-\d{2}$/.test(d.data??'')||! /^[a-f0-9]{32}$/.test(d.revisao??'')||typeof d.competenciaFechada!=='boolean'||!entValidNumber(d.quantidade,true)||!entValidNumber(d.comissao))throw Error('Resposta de exclusão inválida.');
 $('entExRegistro').textContent=d.id+' · '+d.data.split('-').reverse().join('/')+' · '+d.loja+' · '+d.entregador_nome+' · '+entInt.format(Number(d.quantidade))+' entregas · '+entMoney.format(Number(d.comissao));
 ctx.revisao=d.revisao;ctx.ready=!d.competenciaFechada;ent31Msg('entExMsg',ctx.ready?'Confira os dados antes de confirmar.':'Competência fechada. Exclusão bloqueada.',!ctx.ready);
 }catch(e){if(token===active&&ctx===entDeleteCtx&&!ent31SessionError(e))ent31Msg('entExMsg',ent31Error(e),true);}finally{setBusy(false);}
}
function cancelEntDelete(){if(busy)return;clearEntDelete();syncEnt31();}
$('entExCancelar').addEventListener('click',cancelEntDelete);$('entExcluirDialog').addEventListener('cancel',e=>{e.preventDefault();cancelEntDelete();});
$('entExConfirmar').addEventListener('click',async()=>{
 const ctx=entDeleteCtx,active=token,f=entFilters,cs=entCursors.slice();if(busy||!active||!ctx?.ready||ctx.uncertain||!f)return;
 ctx.ready=false;setBusy(true);ent31Msg('entExMsg','Arquivando e excluindo...');let success=false;
 try{const {data:d}=await post('/rest/v1/rpc/bigmais_exp_excluir_entrega',{p_id:ctx.id,p_revisao:ctx.revisao},true);if(token!==active||ctx!==entDeleteCtx)return;if(d?.sucesso!==true||d.arquivado!==true||d.id!==ctx.id)throw Error('Resposta de exclusão não confirmada.');success=true;clearEntDelete();}
 catch(e){if(token!==active||ctx!==entDeleteCtx)return;if(!ent31SessionError(e)){ctx.uncertain=true;ent31Msg('entExMsg',['42501','40001','23514','22023'].includes(e.code)?ent31Error(e):'Exclusão não confirmada. Consulte o lançamento '+ctx.id+' antes de tentar novamente.',true);}}finally{setBusy(false);}
 if(success&&token===active){await entQuery(f,cs);if(token===active&&entFilters&&cs.length>1&&$('entLinhas').children.length===0)await entQuery(f,cs.slice(0,-1));if(token===active)entMsg('Exclusão confirmada e arquivada: '+ctx.id+(entFilters?'':' · Atualize a consulta para conferir.'));}
});
function displayEntComp(d,mes,admin){
 if(!d||d.mes!==mes||typeof d.fechada!=='boolean')throw Error('Resposta de competência inválida.');
 if(admin&&(!entValidNumber(d.totalLancamentos,true)||!entValidNumber(d.totalEntregas,true)||!entValidNumber(d.totalMotoristas,true)||!entValidNumber(d.totalComissao)||typeof d.integra!=='boolean'||!(d.revisao===null||/^[a-f0-9]{32}$/.test(d.revisao??''))))throw Error('Resumo de competência inválido.');
 $('entCompEstado').hidden=false;$('entCompEstado').textContent=mes.slice(0,7).split('-').reverse().join('/')+' · '+(d.fechada?'Fechada':'Aberta');
 $('entCompResumo').hidden=!admin;
 if(admin){$('entCompTotal').textContent=entInt.format(Number(d.totalLancamentos));$('entCompQtd').textContent=entInt.format(Number(d.totalMotoristas));$('entCompValor').textContent=entMoney.format(Number(d.totalComissao));}
 ent31Msg('entCompMsg',d.fechada?(admin&&!d.integra?'Competência fechada com divergência. Solicite conferência administrativa.':'Competência fechada. Alterações bloqueadas.'):(admin&&!d.integra?'Competência vazia ou inconsistente. Fechamento indisponível.':admin?'Confira os totais globais antes de fechar.':'Competência aberta.'),admin&&!d.integra);
 return admin&&!d.fechada&&d.integra&&Number(d.totalLancamentos)>0&&Number(d.totalComissao)>0&&typeof d.revisao==='string';
}
$('entCompetencia').addEventListener('click',()=>{if(busy||!token||entAcesso!==true)return;clearEntComp();$('entCompMes').value=($('entInicio').value||'2026-11').slice(0,7);$('entCompDialog').showModal();syncEnt31();});
$('entCompMes').addEventListener('input',()=>{resetEntCompResult();syncEnt31();});$('entCompAceite').addEventListener('change',syncEnt31);
function cancelEntComp(){if(busy)return;clearEntComp();syncEnt31();}
$('entCompCancelar').addEventListener('click',cancelEntComp);$('entCompDialog').addEventListener('cancel',e=>{e.preventDefault();cancelEntComp();});
$('entCompForm').addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!token||entAcesso!==true)return;const m=$('entCompMes').value;if(!entMonthValid(m)){ent31Msg('entCompMsg','Informe uma competência válida.',true);return;}
 resetEntCompResult();const active=token,admin=ent31Admin(),mes=m+'-01',ctx={mes,ready:false,uncertain:false};entCompCtx=ctx;setBusy(true);ent31Msg('entCompMsg','Consultando competência...');
 try{const {data:d}=await post('/rest/v1/rpc/'+(admin?'bigmais_exp_resumo_competencia':'bigmais_exp_status_competencia'),{p_mes:mes},true);if(token!==active||ctx!==entCompCtx)return;ctx.ready=displayEntComp(d,mes,admin);ctx.revisao=d.revisao;}
 catch(e){if(token===active&&ctx===entCompCtx&&!ent31SessionError(e))ent31Msg('entCompMsg',ent31Error(e),true);}finally{setBusy(false);}
});
$('entCompFechar').addEventListener('click',async()=>{
 const ctx=entCompCtx,active=token;if(busy||!active||!ent31Admin()||!ctx?.ready||ctx.uncertain||!$('entCompAceite').checked||ctx.mes!==$('entCompMes').value+'-01')return;
 ctx.ready=false;setBusy(true);ent31Msg('entCompMsg','Fechando competência global...');
 try{const {data:d}=await post('/rest/v1/rpc/bigmais_exp_fechar_competencia',{p_mes:ctx.mes,p_revisao:ctx.revisao},true);if(token!==active||ctx!==entCompCtx)return;if(d?.sucesso!==true||d.fechada!==true)throw Error('Fechamento não confirmado.');displayEntComp(d,ctx.mes,true);ent31Msg('entCompMsg',d.integra?'Competência fechada e conferida. Nenhum pagamento efetuado.':'Fechamento registrado, mas a integridade precisa ser conferida.',!d.integra);}
 catch(e){if(token!==active||ctx!==entCompCtx)return;if(!ent31SessionError(e)){ctx.uncertain=true;ent31Msg('entCompMsg',['42501','40001','23514','22023'].includes(e.code)?ent31Error(e):'Fechamento não confirmado. Consulte novamente a competência antes de repetir.',true);}}finally{$('entCompAceite').checked=false;setBusy(false);}
});


// 033: consulta individual. Sem identificador de entregador no corpo da RPC.
let minMode=false,minDisponivel48=false,minFilters=null,minCursors=[null],minNext=null;
function minMsg(t='',error=false){$('minMsg').textContent=t;$('minMsg').classList.toggle('erro',error);}
function syncMinControls(){for(const id of ['minInicio','minFim','minConsultar'])$(id).disabled=busy||!minMode;$('minAnterior').disabled=busy||!minMode||!minFilters||minCursors.length<2;$('minProxima').disabled=busy||!minMode||!minFilters||!minNext;}
function minClearRows(){minFilters=null;minCursors=[null];minNext=null;$('minCards').replaceChildren();for(const id of ['minTotal','minQtd','minValor','minPagina'])$(id).textContent='—';$('minTempo').textContent='';}
function clearMinSession(){minMode=false;minClearRows();$('painelMinhas').hidden=true;$('minIdentidade').textContent='';$('minInicio').value='';$('minFim').value='';minMsg();syncMinControls();}
function minReadFilters(){const a=$('minInicio').value,b=$('minFim').value;if(!/^\d{4}-\d{2}-\d{2}$/.test(a)||!/^\d{4}-\d{2}-\d{2}$/.test(b)||a<'2000-01-01'||b>'2100-12-31'||b<a||(Date.parse(b)-Date.parse(a))/86400000>365)throw Error('Informe um período válido de até 366 dias.');return {p_inicio:a,p_fim:b,p_limite:10};}
function minValidate(d,f){const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>=f.p_inicio&&v<=f.p_fim;const id=v=>typeof v==='string'&&v.length>0&&v.length<=120;const e=d?.entregador;
 if(!e||typeof e.nome!=='string'||typeof e.chapa!=='string'||typeof e.funcao!=='string'||!Array.isArray(d.registros)||d.registros.length>10||!entValidNumber(d.totalLancamentos,true)||!entValidNumber(d.totalEntregas,true)||!entValidNumber(d.totalComissao)||!(d.proximoCursor===null||(date(d.proximoCursor?.data)&&id(d.proximoCursor?.id)))||d.registros.some(r=>!r||!id(r.id)||!date(r.data)||typeof r.loja!=='string'||typeof r.funcao!=='string'||typeof r.competencia_fechada!=='boolean'||!entValidNumber(r.tarifa_unitaria)||!entValidNumber(r.quantidade,true)||!entValidNumber(r.valor_comissao)))throw Error('Resposta individual inválida. Confira o SQL 32.');}
function minRender(d,ms){const e=d.entregador;$('minIdentidade').textContent=e.nome+' · '+e.funcao+' · Chapa '+e.chapa;$('minTotal').textContent=entInt.format(Number(d.totalLancamentos));$('minQtd').textContent=entInt.format(Number(d.totalEntregas));$('minValor').textContent=entMoney.format(Number(d.totalComissao));const frag=document.createDocumentFragment();for(const r of d.registros){const card=document.createElement('article');card.className='minCard';const top=document.createElement('div');top.className='minCardTop';const date=document.createElement('strong');date.textContent=r.data.split('-').reverse().join('/');const state=document.createElement('span');state.className='minFechada';state.textContent=r.competencia_fechada?'Competência fechada':'Competência aberta';top.append(date,state);const loja=document.createElement('div');loja.textContent=r.loja+' · '+r.funcao;const vals=document.createElement('div');vals.className='minCardValores';const qtd=document.createElement('span');qtd.textContent=entInt.format(Number(r.quantidade))+' entregas × '+entMoney.format(Number(r.tarifa_unitaria));const val=document.createElement('strong');val.textContent=entMoney.format(Number(r.valor_comissao));vals.append(qtd,val);card.append(top,loja,vals);frag.append(card);}$('minCards').replaceChildren(frag);$('minPagina').textContent='Página '+minCursors.length+' · '+d.registros.length+' registros';$('minTempo').textContent='Consulta HTTP: '+ms+' ms';minMsg(d.registros.length?'':'Nenhum lançamento neste período.');}
async function minPage(f,cs){const active=token,cur=cs.at(-1);const {data,ms}=await post('/rest/v1/rpc/bigmais_exp_minhas_entregas',{...f,p_cursor_data:cur?.data??null,p_cursor_id:cur?.id??null},true);if(!token||token!==active||!minMode)throw Error('Sessão encerrada.');minValidate(data,f);minFilters=f;minCursors=cs;minNext=data.proximoCursor;$('minInicio').value=f.p_inicio;$('minFim').value=f.p_fim;minRender(data,ms);registrarAtualizacao6('min');}
async function minQuery(f,cs){if(busy||!token||!minMode)return;const active=token;setBusy(true);minClearRows();minMsg('Consultando suas entregas...');try{await minPage(f,cs);}catch(e){if(token===active){minClearRows();if(e.status===401||e.status===403||e.code==='42501'){await logout();msg('Acesso individual indisponível. Entre novamente ou consulte o administrador.',true);}else minMsg(e.message,true);}}finally{setBusy(false);}}
$('minForm').addEventListener('submit',e=>{e.preventDefault();if(busy||!minMode)return;try{minQuery(minReadFilters(),[null]);}catch(e){minClearRows();minMsg(e.message,true);syncMinControls();}});
$('minAnterior').addEventListener('click',()=>{if(minFilters&&minCursors.length>1)minQuery(minFilters,minCursors.slice(0,-1));});
$('minProxima').addEventListener('click',()=>{if(minFilters&&minNext)minQuery(minFilters,[...minCursors,minNext]);});
clearMinSession();

// Catálogo: fluxo de busca, quantidade, adição e tabela de itens (igual ao portal anterior).
function quantidadeItemDev810(v,unidade){return /^\d{1,6}(,\d{3})?$/.test(v)&&Number(v.replace(',','.'))>0&&(unidade!=='Un'||!v.includes(','));}
function catInit(prefix,opts={}){
 const el=n=>$(prefix+'cat'+n),dlg=$(opts.dialog||prefix+'nova'),txt=$(opts.textarea||prefix+'itensTexto');
 let generation=0,selected=null,filters=null,stack=[null],nextCat=null,items=[];
 function notice(t='',error=false){el('Msg').textContent=t;el('Msg').classList.toggle('erro',error);}
 function resetSelection(){selected=null;el('Escolhido').textContent='';el('Qtd').value='';el('Detalhe').hidden=true;}
 function clearRows(){filters=null;stack=[null];nextCat=null;el('Lista').replaceChildren();el('Pag').hidden=true;el('Info').textContent='';resetSelection();}
 function syncItems(){txt.value=items.map(p=>p.sku+';'+p.quantidade).join('\n');el('Contagem').textContent=items.length+' de 20 produtos.';if(opts.changed)opts.changed();}
 function renderItems(){
  const body=el('ItensLinhas');body.replaceChildren();
  for(const p of items){
   const tr=body.insertRow();for(const value of [p.sku,p.descricao||'—',p.unidade||'—'])tr.insertCell().textContent=value;
   const input=document.createElement('input');input.type='text';input.inputMode=p.unidade==='Un'?'numeric':'decimal';input.maxLength=10;input.value=p.quantidade;input.setAttribute('aria-label','Quantidade de '+(p.descricao||p.sku));input.className='catQtdTabelaDev810';
   const update=()=>{p.quantidade=input.value.trim();input.setAttribute('aria-invalid',String(!quantidadeItemDev810(p.quantidade,p.unidade)));syncItems();};
   input.addEventListener('input',()=>{if(p.unidade==='Un'||p.unidade==='Kg')input.value=portalQuantidadeDigitada(input.value,p.unidade);update();});
   input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();input.blur();}});
   tr.insertCell().append(input);update();
   const del=document.createElement('button');del.type='button';del.className='sec catRemoverDev810';del.textContent='Remover';del.addEventListener('click',()=>{if(busy||!available())return;items=items.filter(x=>x!==p);renderItems();notice('Produto removido.');});tr.insertCell().append(del);
  }syncItems();
 }
 function reset(){generation++;clearRows();items=[];renderItems();el('Modo').value='SKU';el('Busca').value='';el('BuscaLabel').textContent='Código * (para buscar)';notice(); }
 function available(){return !!token&&dlg.open&&(opts.available?opts.available():!$(prefix+'compraInteira').checked&&(prefix==='ed_'||!pendingCreate));}
 function validProduct(p){return p&&typeof p.sku==='string'&&p.sku.length>=1&&p.sku.length<=80&&!/[;\r\n]/.test(p.sku)&&typeof p.descricao==='string'&&['Kg','Un'].includes(p.unidade);}
 async function choose(kind,code,expectedSku=null){
  if(busy||!available())return;const active=token,g=++generation;resetSelection();setBusy(true);notice('Buscando produto...');let focus=false;
  try{const {data:d}=await post('/rest/v1/rpc/bigmais_exp_buscar_produto',{p_tipo:kind,p_codigo:code},true);if(active!==token||g!==generation||!available())return;
   if(d?.sucesso!==true||typeof d.encontrado!=='boolean'||typeof d.ambiguo!=='boolean')throw Error('Resposta inválida do catálogo.');
   if(d.ambiguo){notice('Código ambíguo. Pesquise pelo SKU único.',true);return;}
   if(!d.encontrado){notice('Produto não encontrado.',true);return;}
   if(!validProduct(d.produto)||(expectedSku!==null&&d.produto.sku!==expectedSku))throw Error('Produto divergente. Pesquise novamente.');
   if(items.some(p=>p.sku===d.produto.sku)){notice('Produto já adicionado. Edite a quantidade na tabela.',true);return;}
   selected=d.produto;el('Escolhido').textContent=selected.sku+' — '+selected.descricao+' ('+selected.unidade+')';el('Qtd').placeholder=selected.unidade==='Kg'?'1,250':'2';el('Qtd').inputMode=selected.unidade==='Kg'?'decimal':'numeric';el('Qtd').value='';el('Detalhe').hidden=false;notice('');focus=true;
  }catch(e){if(active===token&&g===generation)notice(e.message,true);}finally{setBusy(false);if(focus&&active===token&&g===generation&&available())el('Qtd').focus();}
 }
 async function search(f,cs){
  if(busy||!available())return;const active=token,g=++generation,cur=cs.at(-1);clearRows();setBusy(true);notice('Consultando catálogo...');
  try{const {data:d}=await post('/rest/v1/rpc/bigmais_exp_consultar_catalogo',{...f,p_cursor_sku:cur?.sku??null,p_cursor_id:cur?.id??null},true);if(active!==token||g!==generation||!available())return;
   if(!d||!Number.isSafeInteger(d.total)||d.total<0||!Array.isArray(d.registros)||d.registros.length>10||d.registros.some(p=>!validProduct(p)||typeof p.id!=='string')||!(d.proximoCursor===null||(typeof d.proximoCursor?.sku==='string'&&typeof d.proximoCursor?.id==='string')))throw Error('Resposta inválida do catálogo.');
   filters=f;stack=cs;nextCat=d.proximoCursor;const frag=document.createDocumentFragment();for(const p of d.registros){const line=document.createElement('div');line.className='catLinha';const detail=document.createElement('div');detail.textContent=p.sku+' — '+p.descricao+' ('+p.unidade+')';const b=document.createElement('button');b.type='button';b.className='sec';b.textContent='Selecionar';b.onclick=()=>choose('SKU',p.sku,p.sku);line.append(detail,b);frag.append(line);}el('Lista').replaceChildren(frag);el('Pag').hidden=d.registros.length===0;el('Anterior').disabled=cs.length<2;el('Proxima').disabled=!nextCat;el('Info').textContent='Página '+cs.length+' · '+d.total+' produtos';notice(d.registros.length?'Selecione o produto.':'Nenhum produto encontrado.');
  }catch(e){if(active===token&&g===generation)notice(e.message,true);}finally{setBusy(false);}
 }
 function start(){if(busy||!available())return;const mode=el('Modo').value,term=el('Busca').value.trim();clearRows();if(!term){notice('Informe o código ou descrição.',true);return;}if(['SKU','EAN'].includes(mode)){choose(mode,term);return;}search({p_modo:mode,p_busca:term,p_departamento:null,p_limite:10},[null]);}
 el('Pesquisar').onclick=start;el('Anterior').onclick=()=>{if(filters&&stack.length>1)search(filters,stack.slice(0,-1));};el('Proxima').onclick=()=>{if(filters&&nextCat)search(filters,[...stack,nextCat]);};
 for(const n of ['Modo','Busca'])el(n).addEventListener('input',()=>{if(el('Modo').value==='EAN'&&n==='Busca')el('Busca').value=el('Busca').value.replace(/\D/g,'');generation++;clearRows();notice();el('BuscaLabel').textContent=el('Modo').value==='DESCRICAO'?'Descrição * (para buscar)':'Código * (para buscar)';});
 for(const n of ['Busca','Qtd'])el(n).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(n==='Qtd')el('Adicionar').click();else start();}});
 el('Qtd').addEventListener('input',()=>{if(selected)el('Qtd').value=portalQuantidadeDigitada(el('Qtd').value,selected.unidade);});
 el('Adicionar').onclick=()=>{if(busy||!available()||!selected)return;const q=el('Qtd').value.trim();if(!quantidadeItemDev810(q,selected.unidade)){notice('Quantidade inválida para a unidade '+selected.unidade+'.',true);return;}if(items.length>=20||items.some(x=>x.sku===selected.sku)){notice('Limite de 20 produtos ou SKU já incluído.',true);return;}items.push({...selected,quantidade:q});clearRows();el('Busca').value='';renderItems();notice('Produto adicionado.');el('Busca').focus();};
 if(!opts.available)$(prefix+'compraInteira').addEventListener('change',()=>{generation++;clearRows();notice();});dlg.addEventListener('close',()=>{if(!dlg.open&&(opts.available||prefix==='ed_'||!pendingCreate))reset();});$(opts.form||prefix+'novaForm').addEventListener('reset',reset);
 reset.seed=rows=>{items=rows.map(x=>({sku:x.sku,descricao:x.descricao,unidade:x.unidade,quantidade:x.quantidade}));renderItems();};
 reset.validate=()=>{if(items.some(x=>!quantidadeItemDev810(x.quantidade,x.unidade)))throw Error('Confira a quantidade dos produtos na tabela.');if(selected)throw Error('Adicione o produto pesquisado ou limpe o código antes de salvar.');};
 reset.payload=()=>{reset.validate();return items.map(x=>({sku:x.sku,quantidade:x.quantidade}));};
 return reset;
}
const catResetNew=catInit(''),catResetEdit=catInit('ed_');
const catResetConfDev814=catInit('conf_', {dialog:'doc53',textarea:'doc53Itens',form:'doc53Form',available:()=>doc53Ctx?.action==='Concluída'&&doc53Ctx?.ready===true,changed:()=>{if(doc53Ctx?.action==='Concluída'){$('doc53Aceite').checked=false;syncDoc53();}}});

// 037: cadastros administrativos. As RPCs 036 autorizam e validam todas as operações.
let cadTipo='lojas',cadCtx=null,adminStoreList=null;
const cadTipos=['lojas','entregadores'],cadListas={lojas:{rows:[],page:0},entregadores:{rows:[],page:0}};
const cadId=(t,s)=>t==='lojas'?'cad'+s:'cadEnt'+s;
const cadPanel=t=>$(t==='lojas'?'painelCadastros':'painelCadEntregadores');
function cadVisivel(t){return cadAdmin()&&cadCanRead(t)&&(t==='lojas'||!acRoot54());}
function cadSyncPanels(){for(const t of cadTipos)cadPanel(t).hidden=$('painelAcessos').hidden||!cadVisivel(t);}
const cadFields={lojas:[['numero','Número da loja','text',6,true],['nome','Nome da loja','text',120,true],['endereco','Endereço','text',300,false],['cnpj','CNPJ','text',14,false]],entregadores:[['nome','Nome completo','text',160,true],['chapa','Chapa','text',40,true],['funcao','Atuação de entrega (legado)','select',['Motorista','Ajudante'],true],['tarifa','Tarifa por entrega (R$)','text',8,true],['cpf','CPF','text',11,false],['telefone','Telefone com DDD','text',11,false],['status','Situação','select',['Ativo','Inativo'],true]]};
function cadGlobal(){return permissions?.perfil==='admin'||permissions?.escopo_global===true;}
function cadCanRead(t){return t==='lojas'?temAcao('consultar_lojas'):cadGlobal()&&temAcao('consultar_entregadores');}
function cadCanCreate(t){return cadCanRead(t)&&cadGlobal()&&temAcao(t==='lojas'?'cadastrar_lojas':'cadastrar_entregadores');}
function cadCanEdit(t){return cadCanRead(t)&&(t==='lojas'?temAcao('editar_lojas'):['editar_entregadores','alterar_tarifas','inativar_entregadores'].some(temAcao));}
function cadFieldCanEdit(t,k){return t==='lojas'?temAcao('editar_lojas'):temAcao(k==='tarifa'?'alterar_tarifas':k==='status'?'inativar_entregadores':'editar_entregadores');}
function cadAdmin(){return !!token&&(!minMode||minDisponivel48)&&(cadCanRead('lojas')||cadCanRead('entregadores'));}
function cadMsg(t='',error=false,id='cadMsg'){$(id).textContent=t;$(id).classList.toggle('erro',error);}
function cadClearEditor(){cadCtx=null;if($('cadDialog').open)$('cadDialog').close();$('cadCampos').replaceChildren();cadMsg('',false,'cadEditMsg');}
function cadClear(){cadClearEditor();resetCadEntFiltros();$('cadEntContagem').textContent='';for(const t of cadTipos){cadListas[t].rows=[];cadListas[t].page=0;$(cadId(t,'Linhas')).replaceChildren();$(cadId(t,'Busca')).value='';$(cadId(t,'Info')).textContent='';cadMsg('',false,cadId(t,'Msg'));cadPanel(t).hidden=true;}}
function syncCad(){const ok=cadAdmin();$('cadFuncionariosDev2').hidden=!acAdmin();$('cadUsuariosDev2').hidden=!acCan54('cadastrar_usuarios');$('cadFuncionariosDev2').disabled=busy;$('cadUsuariosDev2').disabled=busy;$('tabCadastros').hidden=true;$('tabCadastros').disabled=busy||!ok;cadSyncPanels();for(const t of cadTipos){const s=cadListas[t],vis=cadVisivel(t);for(const suffix of (t==='entregadores'?['Busca','Atualizar','Status','Funcao','Limpar']:['Busca','Atualizar']))$(cadId(t,suffix)).disabled=busy||!vis;const n=$(cadId(t,'Novo'));n.hidden=!cadCanCreate(t);n.disabled=busy||!vis||!cadCanCreate(t);for(const b of $(cadId(t,'Linhas')).querySelectorAll('button')){b.hidden=!cadCanEdit(t);b.disabled=busy||!vis||!cadCanEdit(t);}$(cadId(t,'Anterior')).disabled=busy||!vis||s.page<=0;$(cadId(t,'Proxima')).disabled=busy||!vis||(s.page+1)*10>=cadFiltered(t).length;}$('cadCampos').disabled=busy||!ok||!!cadCtx?.uncertain;$('cadSalvar').disabled=busy||!ok||!!cadCtx?.uncertain;$('cadCancelar').disabled=busy;}
function cadError(e){return ({'42501':'Operação não autorizada.','40001':'Cadastro alterado por outro usuário. Feche e atualize a lista.','23505':'Número de loja, chapa ou CPF já cadastrado.','23514':'Alteração bloqueada para preservar o histórico.','22023':'Dados inválidos. Confira os campos.'})[e.code]||e.message||'Não foi possível concluir a operação.';}
function cadValidate(rows,t){if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.id!=='string'||typeof r.nome!=='string'||!/^[a-f0-9]{32}$/.test(r.revisao||'')||(t==='lojas'?typeof r.numero!=='string':(r.chapa!==null&&typeof r.chapa!=='string')))||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Resposta de cadastros inválida. Confira o SQL 36.');return rows;}
function resetCadEntFiltros(){$('cadEntStatus').value='Ativo';$('cadEntFuncao').value='';$('cadEntBusca').value='';}
function cadFiltered(t='lojas'){
 const q=normFuncDev87($(cadId(t,'Busca')).value);
 const st=t==='entregadores'?$('cadEntStatus').value:'',fn=t==='entregadores'?$('cadEntFuncao').value:'';
 return cadListas[t].rows.filter(r=>(!st||normFuncDev87(r.status)===normFuncDev87(st))&&(!fn||normFuncDev87(r.funcao)===normFuncDev87(fn))&&[r.nome,r.numero,r.chapa,r.status,r.funcao].some(v=>normFuncDev87(v).includes(q)));
}
async function excluirLojaDev88(r){
 if(busy||!acRoot54()||!cadVisivel('lojas'))return;
 if(!confirm('Excluir Loja '+r.numero+' - '+r.nome+'? A operação será bloqueada se houver vínculos ou histórico.'))return;
 const active=token;let ok=false;setBusy(true);cadMsg('Verificando vínculos da loja...');
 try{const {data}=await post('/rest/v1/rpc/bigmais_exp_excluir_loja_dev88',{p_id:r.id,p_revisao:r.revisao},true);if(token!==active)return;if(data?.sucesso!==true)throw Error('Exclusão não confirmada.');ok=true;}
 catch(e){if(token===active)cadMsg(e.code==='23514'?'Loja em uso ou com histórico. Exclusão bloqueada.':cadError(e),true);}
 finally{setBusy(false);}
 if(ok&&token===active){await cadLoad();if(token===active)cadMsg('Loja excluída.');}
}
async function excluirModeloDev88(r){
 if(busy||!acRoot54()||!modelData)return;
 if(!confirm('Excluir o perfil '+r.nome+'? Perfis em uso ou protegidos não podem ser excluídos.'))return;
 const active=token;let ok=false;setBusy(true);acMessage('Verificando vínculos do perfil...',false,'modelosMsg');
 try{const {data}=await post('/rest/v1/rpc/bigmais_exp_excluir_modelo_dev88',{p_id:r.id,p_revisao:r.revisao},true);if(token!==active)return;if(data?.sucesso!==true)throw Error('Exclusão não confirmada.');ok=true;}
 catch(e){if(token===active){if(e.status===401)modelError(e,'modelosMsg');else acMessage(e.code==='23514'?'Perfil em uso ou protegido. Exclusão bloqueada.':acError(e),true,'modelosMsg');}}
 finally{setBusy(false);}
 if(ok&&token===active){await modelOpen();if(token===active)acMessage('Perfil excluído.',false,'modelosMsg');}
}
function cadRender(t='lojas'){const state=cadListas[t],rows=cadFiltered(t);state.page=Math.min(state.page,Math.max(0,Math.ceil(rows.length/10)-1));const cols=t==='lojas'?[['numero','Número'],['nome','Nome'],['endereco','Endereço'],['cnpj','CNPJ']]:[['chapa','Chapa'],['nome','Nome'],['funcao','Atuação de entrega (legado)'],['tarifa','Tarifa'],['status','Situação'],['acessoIndividualAtivo','Acesso individual']];const th=document.createElement('tr');for(const label of [...cols.map(c=>c[1]),'Ações']){const x=document.createElement('th');x.textContent=label;th.append(x);}$(cadId(t,'Head')).replaceChildren(th);const frag=document.createDocumentFragment();for(const r of rows.slice(state.page*10,(state.page+1)*10)){const tr=document.createElement('tr');for(const [k] of cols){const td=document.createElement('td');td.textContent=k==='tarifa'&&r[k]!=null?entMoney.format(Number(r[k])):k==='acessoIndividualAtivo'?(r[k]?'Ativo':'Não vinculado ou revogado'):r[k]??'—';tr.append(td);}const td=document.createElement('td'),b=document.createElement('button');b.type='button';b.className='sec';b.textContent='Editar';b.addEventListener('click',()=>cadOpen(r,t));td.append(b);if(t==='lojas'&&acRoot54()){const del=btnDev3('Excluir',()=>excluirLojaDev88(r));del.className='sec';del.title='Excluir somente se não houver vínculos';td.append(' ',del);}tr.append(td);frag.append(tr);}if(t==='entregadores'){if(!rows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=cols.length+1;td.textContent='Nenhum entregador encontrado.';tr.append(td);frag.append(tr);}$('cadEntContagem').textContent=rows.length+' de '+state.rows.length+' entregador(es)';}$(cadId(t,'Linhas')).replaceChildren(frag);$(cadId(t,'Info')).textContent=`${rows.length} cadastros · Página ${state.page+1} de ${Math.max(1,Math.ceil(rows.length/10))}`;$(cadId(t,'Novo')).textContent=t==='lojas'?'+ Nova loja':'+ Novo entregador';syncCad();}
function cadUpdateStores(rows){if(!acRoot54())return;permissions=contextoValido({...permissions,lojas:rows.map(r=>({id:r.id,rotulo:`Loja ${r.numero} - ${r.nome}`}))});storeOptions(permissions,false);}
async function cadFetchStores(){const active=token;const {data}=await post('/rest/v1/rpc/bigmais_exp_listar_cadastros',{p_tipo:'lojas'},true);if(active!==token||!cadAdmin())return;cadUpdateStores(cadValidate(data,'lojas'));}
async function cadLoad(t='lojas',refresh=false){if(busy||!cadVisivel(t))return;const active=token,state=cadListas[t],msgId=cadId(t,'Msg'),paginaAnterior=state.page;if(!refresh){state.rows=[];state.page=0;cadRender(t);}setBusy(true);if(!refresh)cadMsg('Consultando cadastros...',false,msgId);try{const {data}=await post('/rest/v1/rpc/bigmais_exp_listar_cadastros',{p_tipo:t},true);if(token!==active||!cadAdmin())return;state.rows=cadValidate(data,t);state.page=paginaAnterior;if(t==='lojas')cadUpdateStores(state.rows);cadRender(t);cadMsg('',false,msgId);return true;}catch(e){if(token!==active)return;if(e.status===401){clearSession();msg('Sessão encerrada. Entre novamente.',true);}else {if(e.status===403||e.code==='42501'){state.rows=[];cadRender(t);}cadMsg(cadError(e),true,msgId);}return false;}finally{setBusy(false);}}
function cadOpen(row=null,t='lojas'){if(busy||!cadAdmin()||$('painelAcessos').hidden||!cadCanRead(t)||(row?!cadCanEdit(t):!cadCanCreate(t)))return;cadClearEditor();cadTipo=t;cadCtx={tipo:cadTipo,row,key:row?null:crypto.randomUUID(),uncertain:false};$('cadTitulo').textContent=(row?'Editar ':'Cadastrar ')+(cadTipo==='lojas'?'loja':'entregador');for(const [k,label,kind,limit,required] of cadFields[cadTipo]){const div=document.createElement('div'),lab=document.createElement('label'),input=document.createElement(kind==='select'?'select':'input');input.id='cadF_'+k;lab.htmlFor=input.id;lab.textContent=label+(required?' *':'');input.required=required;input.autocomplete='off';if(kind==='select'){for(const v of limit)input.add(new Option(v,v));}else{input.type='text';input.maxLength=limit;if(['numero','cnpj','cpf','telefone'].includes(k))input.inputMode='numeric';if(k==='tarifa')input.inputMode='decimal';}if(row){input.value=row[k]??'';if((cadTipo==='lojas'&&['numero','nome'].includes(k))||k==='chapa')input.readOnly=true;if(!cadFieldCanEdit(cadTipo,k)){if(kind==='select')input.disabled=true;else input.readOnly=true;}}else if(k==='tarifa')input.value='';div.append(lab,input);$('cadCampos').append(div);preparaMascaraDev6(input);}$('cadNota').textContent=cadTipo==='lojas'?'Número e nome são fixos após o cadastro para preservar referências.':'Chapa fixa após o cadastro. Alterar a tarifa não recalcula comissões antigas. Inativar revoga o acesso individual; reativar não o restabelece.';$('cadDialog').showModal();syncCad();}
function cadPayload(ctx){const p={p_chave:ctx.key,p_id:ctx.row?.id??null,p_revisao:ctx.row?.revisao??null};for(const [k] of cadFields[ctx.tipo])p['p_'+k]=ctx.somenteSituacao&&k!=='status'?String(ctx.row[k]??''):['cnpj','cpf','telefone'].includes(k)?$('cadF_'+k).value.replace(/\D/g,''):k==='tarifa'?tarifaDev6($('cadF_'+k).value):$('cadF_'+k).value.trim();if(ctx.tipo==='lojas'){if(!/^\d{1,6}$/.test(p.p_numero)||Number(p.p_numero)===0||!/^([0-9]{14})?$/.test(p.p_cnpj))throw Error('Informe um número de loja válido e CNPJ com 14 dígitos, ou vazio.');}else{p.p_chapa=p.p_chapa.toUpperCase();p.p_tarifa=p.p_tarifa.replace(',','.');if(!/^[A-Z0-9]{1,40}$/.test(p.p_chapa)||!/^\d{1,5}(\.\d{1,2})?$/.test(p.p_tarifa)||Number(p.p_tarifa)<=0||Number(p.p_tarifa)>10000||!/^([0-9]{11})?$/.test(p.p_cpf)||!/^([0-9]{10,11})?$/.test(p.p_telefone))throw Error('Confira chapa, tarifa, CPF e telefone.');}return p;}
$('tabCadastros').addEventListener('click',adminDev3);
for(const t of cadTipos){const s=cadListas[t];$(cadId(t,'Atualizar')).addEventListener('click',()=>cadLoad(t,true));$(cadId(t,'Busca')).addEventListener('input',()=>{s.page=0;cadRender(t);});$(cadId(t,'Anterior')).addEventListener('click',()=>{if(!busy&&s.page>0){s.page--;cadRender(t);}});$(cadId(t,'Proxima')).addEventListener('click',()=>{if(!busy&&(s.page+1)*10<cadFiltered(t).length){s.page++;cadRender(t);}});$(cadId(t,'Novo')).addEventListener('click',()=>cadOpen(null,t));}for(const id of ['cadEntStatus','cadEntFuncao'])$(id).addEventListener('change',()=>{cadListas.entregadores.page=0;cadRender('entregadores');});$('cadEntLimpar').addEventListener('click',()=>{resetCadEntFiltros();cadListas.entregadores.page=0;cadRender('entregadores');});$('cadCancelar').addEventListener('click',()=>{if(!busy)cadClearEditor();});$('cadDialog').addEventListener('cancel',e=>{e.preventDefault();if(!busy)cadClearEditor();});
$('cadForm').addEventListener('submit',async e=>{e.preventDefault();if(busy||!cadAdmin()||!cadCtx||cadCtx.uncertain)return;const ctx=cadCtx,active=token;let p;try{p=cadPayload(ctx);}catch(e){cadMsg(e.message,true,'cadEditMsg');return;}if(ctx.tipo==='entregadores'&&p.p_status==='Inativo'&&ctx.row?.status!=='Inativo'&&!confirm('Inativar este entregador e revogar seu acesso individual?'))return;setBusy(true);cadMsg('Salvando...',false,'cadEditMsg');let done=false;try{const {data}=await post('/rest/v1/rpc/'+(ctx.tipo==='lojas'?'bigmais_exp_salvar_loja':'bigmais_exp_salvar_entregador'),p,true);if(token!==active||ctx!==cadCtx)return;if(data?.sucesso!==true||typeof data.id!=='string'||(ctx.row&&data.id!==ctx.row.id))throw Error('Resposta de gravação não confirmada.');done=true;cadClearEditor();}catch(e){if(token!==active||ctx!==cadCtx)return;if(e.status===401){clearSession();msg('Sessão encerrada. Confira o cadastro antes de repetir.',true);}else{ctx.uncertain=!['22023','23505','23514'].includes(e.code);cadMsg(cadError(e)+(ctx.uncertain?' Feche a janela e atualize a lista antes de repetir.':''),true,'cadEditMsg');}}finally{setBusy(false);}if(done&&token===active){if(cadVisivel(ctx.tipo)&&await cadLoad(ctx.tipo))cadMsg('Cadastro salvo.',false,cadId(ctx.tipo,'Msg'));if(acRoot54()&&!$('painelAcessos').hidden)await acLoad();}});

// 041: administracao de contas. Nenhuma senha ou chave elevada na interface.
const acGroups=[['Solicitações',[['consultar','Consultar solicitações'],['criar_dev_trc','Criar devoluções e trocas'],['editar_dev_trc','Editar devoluções e trocas'],['concluir_dev_trc','Concluir devoluções e trocas'],['cancelar_solicitacoes','Cancelar solicitações'],['reabrir_solicitacoes','Reabrir solicitações'],['criar_estorno','Solicitar estornos']]],['Financeiro',[['encaminhar_financeiro','Encaminhar ao financeiro'],['concluir_estorno','Concluir estornos'],['cancelar_estorno_financeiro','Cancelar estornos no financeiro']]],['Entregas',[['consultar_entregas','Consultar entregas'],['criar_entregas','Criar lançamentos'],['editar_entregas','Editar lançamentos'],['excluir_entregas','Excluir lançamentos'],['fechar_competencias','Fechar competências'],['emitir_relatorios','Emitir relatórios']]],['Cadastros',[['consultar_lojas','Consultar lojas'],['cadastrar_lojas','Cadastrar lojas'],['editar_lojas','Editar lojas'],['consultar_entregadores','Consultar entregadores'],['cadastrar_entregadores','Cadastrar entregadores'],['editar_entregadores','Editar entregadores'],['inativar_entregadores','Alterar situação de entregadores'],['alterar_tarifas','Alterar tarifas']]],['Administração',[['consultar_usuarios','Consultar usuários'],['cadastrar_usuarios','Cadastrar usuários'],['editar_usuarios','Editar usuários'],['inativar_usuarios','Inativar e reativar usuários'],['redefinir_senhas','Redefinir senhas'],['gerenciar_perfis','Gerenciar perfis e permissões'],['gerenciar_usuarios','Administração principal (protegida)']]]];
const acKeys=acGroups.flatMap(g=>g[1].map(x=>x[0])),acNames={admin:'Administrador',atendimento:'Operacional',financeiro:'Financeiro'},acDep=['criar_entregas','editar_entregas','excluir_entregas','fechar_competencias','emitir_relatorios'],acPriv=['gerenciar_usuarios'];
let acData=null,acCtx=null,acPage=0,conta46Ctx=null;
const adminKeys54=['consultar_usuarios','cadastrar_usuarios','editar_usuarios','inativar_usuarios','redefinir_senhas','gerenciar_perfis'];
function acRoot54(){return !!token&&permissions?.perfil==='admin'&&permissions.acoes.includes('gerenciar_usuarios');}
function acAdmin(){return !!token&&(acRoot54()||(permissions?.escopo_global===true&&temAcao('consultar_usuarios')))&&(!minMode||minDisponivel48);}
function acCan54(acao){return acAdmin()&&(acRoot54()||temAcao(acao));}
function acGrant54(k){return acRoot54()||(!adminKeys54.includes(k)&&!acPriv.includes(k)&&temAcao(k));}
function acTarget54(r){return !!r&&!r.propria&&(acRoot54()||(r.perfil!=='admin'&&r.acoes.every(acGrant54)));}
function acFuncionario54(a){const r=acData?.contas.find(x=>x.auth_id===a.auth_id);return acRoot54()||(!a.auth_id||!r||acTarget54(r));}
function adminDeps54(prefix,admin){const e=$(prefix+'consultar_usuarios');if(!e)return;const dep=adminKeys54.slice(1).some(k=>$(prefix+k)?.checked);if(dep||admin)e.checked=true;e.disabled=admin||dep||!acGrant54('consultar_usuarios');}
function acMessage(t='',error=false,id='acMsg'){$(id).textContent=t;$(id).classList.toggle('erro',error);}
function acClose(){centralRestaurarForm("ac");acCtx=null;if($('acDialog').open)$('acDialog').close();$('acForm').reset();$('acConta').replaceChildren();$('acLoja').replaceChildren();$('acGrupos').replaceChildren();$('acContagem').textContent='';acMessage('',false,'acEditMsg');}
function conflitoFuncionarioDev810(){
 const ctx=conta46Ctx;if(!ctx?.importado||ctx.existente||ctx.row)return null;
 const cpf=$('conta50Cpf').value.replace(/\D/g,''),chapa=$('conta48Chapa').value.trim().toUpperCase();
 const rows=func48Rows.filter(x=>x.entregador_id);
 const cp=cpf.length===11?rows.filter(x=>String(x.cpf||'').replace(/\D/g,'')===cpf):[];
 const ch=chapa?rows.filter(x=>String(x.chapa||'').trim().toUpperCase()===chapa):[];
 if(cp.length===1&&ch.every(x=>x.entregador_id===cp[0].entregador_id))return {row:cp[0],cpfConfirmado:true};
 if(cp.length||ch.length)return {row:null,cpfConfirmado:false};
 return null;
}
function mostrarVinculoDev810(){
 const root=$('contaVinculoDev810'),b=$('contaVincularDev810'),t=$('contaVinculoTextoDev810');const c=conflitoFuncionarioDev810();root.hidden=!c;
 if(!c){b.hidden=true;t.textContent='';return;}
 const a=c.row,ok=!!a&&a.situacao==='Ativo'&&!a.auth_id&&!!a.chapa;b.hidden=!ok;
 t.textContent=ok?'CPF encontrado: '+a.nome+' · Chapa '+a.chapa+'. Vincule o cadastro existente para preservar o histórico.':a?'CPF já cadastrado. Confira a situação e o acesso do funcionário na administração.':'CPF ou chapa já cadastrado. Confira se os dois identificadores pertencem à mesma pessoa.';
}
function vincularFuncionarioDev810(){
 if(busy||!acRoot54())return;const c=conflitoFuncionarioDev810(),a=c?.row,ctx=conta46Ctx;
 if(!a||a.situacao!=='Ativo'||a.auth_id||!a.chapa||!c.cpfConfirmado)return;
 if(!confirm('Vincular o usuário '+ctx.importado.usuario_id+' ao funcionário '+a.nome+' (chapa '+a.chapa+')? Confirme que são a mesma pessoa. O histórico de entregas será preservado.'))return;
 ctx.existente=a;$('conta46Nome').value=a.nome;$('conta46Nome').readOnly=true;$('conta48Chapa').value=a.chapa;$('conta48Chapa').readOnly=true;$('conta50Cpf').value=a.cpf;$('conta50Cpf').readOnly=true;
 if(!$('conta50Tel').value)$('conta50Tel').value=a.telefone||'';
 const lojas=[...new Set([...escopo51Valores('conta'),...(a.lojas||[])])];escopo51Montar('conta',lojas);
 $('conta48Motorista').value=a.motorista??'';$('conta48Ajudante').value=a.ajudante??'';$('conta50M').checked=a.motorista!=null&&Number(a.motorista)>0;$('conta50A').checked=a.ajudante!=null&&Number(a.ajudante)>0;
 $('conta50Tipo').value='operacional';$('conta50Tipo').options[0].disabled=true;contaTipo51();$('conta46Title').textContent='Vincular acesso ao funcionário';$('conta46Nota').textContent='Cadastro existente selecionado. Confira função, lojas, tarifas e permissões antes de salvar.';$('conta46Msg').textContent='Funcionário vinculado ao formulário. Nenhuma gravação realizada.';mostrarVinculoDev810();
}
for(const id of ['conta50Cpf','conta48Chapa'])$(id).addEventListener('input',mostrarVinculoDev810);
$('contaVincularDev810').addEventListener('click',vincularFuncionarioDev810);
function limparUsuariosImportadosDev89(){
 const root=$('usuariosImportadosDev89');if(root){root.hidden=true;$('usuariosImportadosListaDev89').replaceChildren();$('usuariosImportadosMsgDev89').textContent='';}
}
async function carregarUsuariosImportadosDev89(refresh=false){
 if(refresh!==true)limparUsuariosImportadosDev89();if(!acRoot54()||!acData||busy||$('painelAcessos').hidden)return;
 const active=token;const root=$('usuariosImportadosDev89');root.hidden=false;const out=$('usuariosImportadosMsgDev89');out.textContent='Consultando cadastros importados...';setBusy(true);
 try{
 const {data}=await post('/rest/v1/rpc/bigmais_exp_usuarios_importados_dev89',{},true);
 if(token!==active||!acRoot54()||$('painelAcessos').hidden)return;
 if(!Array.isArray(data)||data.some(r=>typeof r.usuario_id!=='string'||typeof r.nome!=='string'||typeof r.cargo!=='string'||!Array.isArray(r.lojas)||r.lojas.some(x=>typeof x!=='string')||typeof r.conta_vinculada!=='boolean'||typeof r.admin_preservado!=='boolean'))throw Error('Lista de usuários importados inválida.');
 const rows=data.filter(r=>!r.admin_preservado&&!r.conta_vinculada);
 const t=tableDev3(['Usuário / Login','Nome completo','Perfil original','Lojas vinculadas','Situação','Ações']);
 for(const r of rows){const tr=t.tBodies[0].insertRow();for(const v of [r.usuario_id,r.nome,r.cargo,r.lojas.join(' · ')])tr.insertCell().textContent=v;tr.insertCell().textContent='Pendente de ativação';const b=btnDev3('Completar cadastro',()=>{if(busy||!acRoot54()||!acData)return;openConta46();if(!conta46Ctx||!$('conta46Dialog').open)return;conta46Ctx.importado=r;$('conta46Nome').value=r.nome;$('conta48Cargo').value=r.cargo;$('conta50Tipo').value='operacional';contaTipo51();$('conta46Login').value=r.usuario_id.toLowerCase();escopo51Montar('conta',acData.lojas.filter(l=>r.lojas.includes(l.rotulo)).map(l=>l.id));$('conta46Nota').textContent='Informe a chapa e o CPF. Confira o perfil e as permissões antes de ativar o acesso.';});tr.insertCell().append(b);}
 mountTableDev3($('usuariosImportadosListaDev89'),t);out.textContent=rows.length+' cadastro(s) aguardando ativação. Os dados de origem não continham chapa e CPF. Nenhuma senha antiga foi importada.';root.hidden=!rows.length;return true;
 }catch(e){if(token===active){if(e.status===401||e.status===403||e.code==='42501')limparUsuariosImportadosDev89();out.textContent=e.message||'Não foi possível consultar os usuários importados.';}return false;}
 finally{setBusy(false);}
}
function acClear(){$('modeloStatusFiltro').value='true';$('modeloBuscaFiltro').value='';modeloPaginaDev7=0;limparFila819();limparUsuariosImportadosDev89();$('acStatusDev').value='true';$('acLojaDev').replaceChildren(new Option('Todas',''));acIndicadoresDev();func48Clear();clearConta46();modelClear();scopeClose();acClose();acData=null;acIndicadoresDev();acPage=0;$('acBusca').value='';$('acLinhas').replaceChildren();$('acInfo').textContent='—';acMessage();$('painelAcessos').hidden=true;}
function loginRotuloExp(v){return String(v||'').replace(/@example\.com$/i,'');}
function legadoIndividualDev6(r){return r.perfil!=='admin'&&r.acoes.length===0&&func48Rows.some(f=>f.auth_id===r.auth_id&&f.entregador_id);}
function acFiltered(){const q=normFuncDev87($('acBusca').value),st=$('acStatusDev').value,loja=$('acLojaDev').value;return (acData?.contas||[]).filter(r=>!legadoIndividualDev6(r)&&(!st||String(r.ativo)===st)&&(!loja||r.perfil==='admin'||[r.loja_id,...r.lojas_adicionais].includes(loja))&&[r.nome,(r.login||loginRotuloExp(r.email)),perfilNomeDev7(r),func48Rows.find(x=>x.auth_id===r.auth_id)?.chapa,func48Rows.find(x=>x.auth_id===r.auth_id)?.cargo].some(x=>normFuncDev87(x).includes(q)));}
function acIndicadoresDev(){const rows=(acData?.contas||[]).filter(r=>!legadoIndividualDev6(r)),lojas=acData?.lojas||[],sel=$('acLojaDev'),v=sel.value;sel.replaceChildren(new Option('Todas',''));for(const l of lojas)sel.add(new Option(l.rotulo,l.id));sel.value=lojas.some(l=>l.id===v)?v:'';for(const [id,n] of [['acTotalDev',rows.length],['acAtivosDev',rows.filter(r=>r.ativo).length],['acInativosDev',rows.filter(r=>!r.ativo).length],['acLojasDev',lojas.length]])$(id).textContent=acData?n:'—';}

function syncAc(){syncFila819();const ok=acAdmin();$('acLojasLinkDev2').hidden=!cadCanRead('lojas');$('acAbrirLojasDev2').disabled=busy||!cadCanRead('lojas');$('acPerfisLinkDev2').hidden=!acCan54('gerenciar_perfis');$('tabAcessos').hidden=!(ok||cadAdmin());$('tabAcessos').disabled=busy||!(ok||cadAdmin());$('acUsuariosDev3').hidden=!ok;$('admin-kpis').hidden=!ok;$('acNoticeDev3').hidden=!ok;$('func48Dialog').hidden=!acRoot54();$('modelosDialog').hidden=!acCan54('gerenciar_perfis');cadSyncPanels();for(const id of ['acBusca','acAtualizar'])$(id).disabled=busy||!ok;$('acNovo').hidden=!acRoot54()||!acData?.pendentes.length;$('acNovo').disabled=busy||!acRoot54()||!acData?.pendentes.length;$('acCriarConta46').hidden=!acCan54('cadastrar_usuarios');$('acCriarConta46').disabled=busy||!acCan54('cadastrar_usuarios')||!acData;$('modelosAbrir').hidden=!acCan54('gerenciar_perfis');$('func48Abrir').hidden=!ok;syncConta46();$('acAnterior').disabled=busy||!ok||acPage===0;$('acProxima').disabled=busy||!ok||(acPage+1)*10>=acFiltered().length;for(const b of $('acLinhas').querySelectorAll('button'))b.disabled=busy||!ok||b.dataset.propria==='true';$('acCampos').disabled=busy||!ok||!!acCtx?.uncertain;$('acSalvar').disabled=busy||!ok||!acCtx||!!acCtx?.uncertain;$('acCancelar').disabled=busy;syncScope();syncModels();}
function acValidate(d){const uid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x), validActions=a=>Array.isArray(a)&&a.every(x=>acKeys.includes(x))&&new Set(a).size===a.length;if(!d||!['contas','pendentes','lojas','perfis'].every(k=>Array.isArray(d[k]))||d.contas.some(r=>!uid(r.auth_id)||typeof r.nome!=='string'||typeof r.email!=='string'||!Object.hasOwn(acNames,r.perfil)||typeof r.ativo!=='boolean'||typeof r.propria!=='boolean'||!validActions(r.acoes)||!Array.isArray(r.lojas_adicionais)||r.lojas_adicionais.some(x=>typeof x!=='string'||x===r.loja_id)||new Set(r.lojas_adicionais).size!==r.lojas_adicionais.length||!/^[a-f0-9]{32}$/.test(r.revisao||''))||d.pendentes.some(r=>!uid(r.auth_id)||typeof r.email!=='string')||d.lojas.some(r=>typeof r.id!=='string'||typeof r.rotulo!=='string')||d.perfis.length!==3||d.perfis.some(r=>!Object.hasOwn(acNames,r.id)||!validActions(r.acoes))||new Set(d.perfis.map(r=>r.id)).size!==3)throw Error('Resposta de acessos inválida. Confira o SQL 38.');return d;}
function acRender(){acIndicadoresDev();const rows=acFiltered();$('acTotalFiltroDev2').textContent=rows.length+' usuário(s) no filtro';acPage=Math.min(acPage,Math.max(0,Math.ceil(rows.length/10)-1));const frag=document.createDocumentFragment();for(const r of rows.slice(acPage*10,(acPage+1)*10)){const tr=document.createElement('tr');const values=[r.login||loginRotuloExp(r.email),r.nome,r.perfil==='admin'?['Todas as lojas']:[r.loja_id,...r.lojas_adicionais].map(id=>acData.lojas.find(l=>l.id===id)?.rotulo||'Loja indisponível'),perfilNomeDev7(r),`${r.acoes.length}/${acKeys.length}`,r.ativo?'Ativo':'Inativo'];for(const [i,value] of values.entries()){const td=document.createElement('td');if(i===2||i===5){for(const v of Array.isArray(value)?value:[value]){const span=document.createElement('span');span.className=i===2?'tag-admin-original':'situacao-dev';span.dataset.situacao=v;span.textContent=v;td.append(span);}}else td.textContent=value;tr.append(td);}const td=document.createElement('td'),b=document.createElement('button');b.type='button';b.className='sec';b.textContent=r.propria?'Seu acesso':'Editar acesso';b.dataset.propria=String(r.propria);b.addEventListener('click',()=>acOpen(r));if(acTarget54(r)&&(acCan54('editar_usuarios')||acCan54('inativar_usuarios')))td.append(b);if(acTarget54(r)&&acCan54('redefinir_senhas')&&r.ativo&&r.perfil!=='admin'){const reset=document.createElement('button');reset.type='button';reset.className='sec';reset.textContent='Redefinir senha';reset.addEventListener('click',()=>abrirRecuperacao819(r));td.append(reset);}if(acTarget54(r)&&acCan54('redefinir_senhas')&&!r.ativo&&r.perfil!=='admin'){const reset=document.createElement('button');reset.type='button';reset.className='sec';reset.textContent='Redefinir senha';reset.addEventListener('click',()=>openConta46(r));td.append(reset);}if(acTarget54(r)&&acCan54('editar_usuarios')&&r.ativo&&r.perfil!=='admin'){const scope=document.createElement('button');scope.type='button';scope.className='sec';scope.textContent='Lojas adicionais';scope.dataset.propria='false';scope.addEventListener('click',()=>scopeOpen(r));td.append(scope);}if(!td.hasChildNodes())td.textContent='—';tr.append(td);frag.append(tr);}if(!rows.length&&acData){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.textContent='Nenhum usuário encontrado.';tr.append(td);frag.append(tr);}$('acLinhas').replaceChildren(frag);acComplementarDev3(rows.slice(acPage*10,(acPage+1)*10));$('acInfo').textContent=`${rows.length} contas · ${acData?.pendentes.length||0} pendentes · Página ${acPage+1} de ${Math.max(1,Math.ceil(rows.length/10))}`;syncAc();}
function acError(e){return ({'42501':'Operação não autorizada.','22023':'Dados ou dependências de permissões inválidos.','40001':'Acesso alterado. Feche e atualize a lista.','23514':'Alteração bloqueada para proteger o administrador.'})[e.code]||e.message||'Não foi possível confirmar a operação.';}
async function acLoadBaseDev3(refresh=false){if(busy||!acAdmin())return false;const active=token,lojaFiltro=$('acLojaDev').value,paginaAnterior=acPage;if(!refresh){acData=null;acPage=0;acRender();}setBusy(true);if(!refresh)acMessage('Consultando acessos...');try{const {data}=await post('/rest/v1/rpc/bigmais_exp_admin_listar_acessos_dev7',{},true);if(token!==active||!acAdmin())return false;acData=acValidate(data);acPage=paginaAnterior;acIndicadoresDev();$('acLojaDev').value=acData.lojas.some(l=>l.id===lojaFiltro)?lojaFiltro:'';acRender();acMessage(acData.pendentes.length?'Há contas confirmadas aguardando vínculo.':'Nenhuma conta pendente de vínculo.');return true;}catch(e){if(token!==active)return false;if(e.status===401){clearSession();msg('Sessão encerrada. Entre novamente.',true);}else {if(e.status===403||e.code==='42501'){acData=null;func48Rows=[];acRender();func48Render();limparFila819();limparUsuariosImportadosDev89();}acMessage(acError(e),true);}return false;}finally{setBusy(false);}}
function cadPermissionDeps(prefix,admin){for(const [main,children] of [['consultar_lojas',['cadastrar_lojas','editar_lojas']],['consultar_entregadores',['cadastrar_entregadores','editar_entregadores','inativar_entregadores','alterar_tarifas']]]){const root=$(prefix+main);if(!root)continue;const dep=children.some(k=>$(prefix+k)?.checked);if(dep)root.checked=true;root.disabled=admin||dep;}}
function acSelected(){return acKeys.filter(k=>$('acP_'+k)?.checked);}
function acRules(){const admin=$('acPerfil').value==='admin';const edit=acRoot54()||acCan54('editar_usuarios');$('acPerfil').disabled=!acRoot54()||!!acCtx?.modelo;$('acAtivo').disabled=!acCan54('inativar_usuarios');$('acLoja').disabled=admin||!edit;$('acLoja').required=!admin;if(admin)$('acLoja').value='';for(const k of acKeys){const el=$('acP_'+k);if(admin)el.checked=true;else if(acPriv.includes(k))el.checked=false;el.disabled=admin||acPriv.includes(k)||!edit||!acGrant54(k);}solDeps48('acP_',admin);cadPermissionDeps('acP_',admin);if(!admin&&acDep.some(k=>$('acP_'+k).checked))$('acP_consultar_entregas').checked=true;$('acP_consultar_entregas').disabled=admin||acDep.some(k=>$('acP_'+k).checked);adminDeps54('acP_',admin);for(const k of acKeys){if(!edit||!acGrant54(k))$('acP_'+k).disabled=true;}regrasModeloDev7();$('acPadrao').hidden=!acCan54('gerenciar_perfis');$('acContagem').textContent=`${acSelected().length} de ${acKeys.length} permissões selecionadas`;}
function acApply(a){for(const k of acKeys)$('acP_'+k).checked=a.includes(k);acRules();}
function acDefault(){const p=acData.perfis.find(x=>x.id===$('acPerfil').value);if(p)acApply(p.id==='admin'?p.acoes:[]);}
function acOpenBaseDev7(r=null,central=false){if(busy||!acAdmin()||!acData||(r&&(!acTarget54(r)||(!acCan54('editar_usuarios')&&!acCan54('inativar_usuarios'))))||(!r&&(!acRoot54()||!acData.pendentes.length)))return;acClose();acCtx={row:r,uncertain:false};$('acTitulo').textContent=r?'Editar acesso':'Vincular conta confirmada';const c=$('acConta');for(const a of r?[r]:acData.pendentes)c.add(new Option((a.login||loginRotuloExp(a.email)),a.auth_id));c.disabled=!!r;$('acNome').value=r?.nome||'';$('acNome').readOnly=!!r;$('acPerfil').value=r?.perfil||'atendimento';$('acLoja').replaceChildren(new Option('Selecione uma loja',''));for(const l of acData.lojas)$('acLoja').add(new Option(l.rotulo,l.id));$('acLoja').value=r?.loja_id||'';$('acAtivo').value=String(r?.ativo??true);for(const [group,actions] of acGroups){const f=document.createElement('fieldset'),leg=document.createElement('legend');leg.textContent=group;f.append(leg);for(const [k,name] of actions){const label=document.createElement('label'),cb=document.createElement('input'),span=document.createElement('span');label.className='acCheck';cb.type='checkbox';cb.id='acP_'+k;span.textContent=name;label.append(cb,span);cb.addEventListener('change',acRules);f.append(label);}$('acGrupos').append(f);}montarEscolhaPerfilDev7(r);if(r)acApply(r.acoes);else acDefault();if(central)centralMontarForm('ac');else $('acDialog').showModal();syncAc();}
function acPayload(){const perfil=$('acPerfil').value,acoes=acSelected(),loja=perfil==='admin'?null:$('acLoja').value,nome=$('acNome').value.trim();if(!nome||(!loja&&perfil!=='admin'))throw Error('Informe nome, perfil e loja autorizada.');return {p_auth_id:$('acConta').value,p_revisao:acCtx.row?.revisao??null,p_nome:acCtx.row?.nome??nome,p_perfil:perfil,p_loja_id:loja,p_acoes:acoes,p_ativo:$('acAtivo').value==='true',p_modelo_id:acCtx.modelo?.id??null,p_revisao_modelo:acCtx.modelo?.revisao??null};}
$('tabAcessos').addEventListener('click',adminDev3);$('acAtualizar').addEventListener('click',adminRefreshDev3);$('acBusca').addEventListener('input',()=>{acPage=0;acRender();});$('acAnterior').addEventListener('click',()=>{if(!busy&&acPage){acPage--;acRender();}});$('acProxima').addEventListener('click',()=>{if(!busy&&(acPage+1)*10<acFiltered().length){acPage++;acRender();}});$('acNovo').addEventListener('click',()=>acOpen());$('acCancelar').addEventListener('click',()=>{if(!busy)acClose();});$('acDialog').addEventListener('cancel',e=>{e.preventDefault();if(!busy)acClose();});$('acPerfil').addEventListener('change',()=>{if(acCtx){acCtx.modelo=null;$('acModeloDev7').value='';acDefault();}});$('acPadrao').addEventListener('click',()=>{if(acCtx)aplicarEscolhaDev7(true);});
$('acForm').addEventListener('submit',async e=>{e.preventDefault();if(busy||!acAdmin()||!acCtx||acCtx.uncertain)return;const ctx=acCtx,active=token;let p;try{p=acPayload();}catch(e){acMessage(e.message,true,'acEditMsg');return;}if(!confirm('Confirma salvar estas permissões? A alteração afeta o acesso desta conta. Mudanças de loja principal, perfil ou situação podem revogar lojas adicionais.'))return;setBusy(true);acMessage('Salvando permissões...',false,'acEditMsg');let done=false;try{const {data}=await post('/rest/v1/rpc/bigmais_exp_admin_salvar_acesso_dev7',p,true);if(token!==active||ctx!==acCtx)return;if(data?.sucesso!==true||data.auth_id!==p.p_auth_id||data.ativo!==p.p_ativo||!/^[a-f0-9]{32}$/.test(data.revisao||''))throw Error('Gravação não confirmada.');done=true;acClose();}catch(e){if(token!==active||ctx!==acCtx)return;if(e.status===401){clearSession();msg('Sessão encerrada. Confira o acesso antes de repetir.',true);}else{ctx.uncertain=!['22023','23514','42501'].includes(e.code);acMessage(acError(e)+(ctx.uncertain?' Feche a janela e atualize a lista antes de repetir.':''),true,'acEditMsg');}}finally{setBusy(false);}if(done&&token===active&&await acLoad())acMessage('Acesso salvo. Para conferir a interface do usuário alterado, saia e entre novamente.');});


// 041: escopo adicional, separado da gravacao do perfil para evitar gravacao parcial.
function scopeClose(){centralRestaurarForm("scope");scopeCtx=null;if($('scopeDialog').open)$('scopeDialog').close();$('scopeLojas').replaceChildren();$('scopeConta').textContent='';acMessage('',false,'scopeMsg');}
function syncScope(){const ok=acAdmin()&&!!scopeCtx&&!scopeCtx.uncertain;$('scopeCampos').disabled=busy||!ok;$('scopeSalvar').disabled=busy||!ok;$('scopeCancelar').disabled=busy;}
function scopeOpen(r,central=false){if(busy||!acCan54('editar_usuarios')||!acData||!acTarget54(r)||!r.ativo||r.perfil==='admin')return;scopeClose();acClose();scopeCtx={row:r,uncertain:false};const principal=acData.lojas.find(l=>l.id===r.loja_id);if(!principal||r.lojas_adicionais.some(id=>!acData.lojas.some(l=>l.id===id))){scopeClose();acMessage('Escopo indisponível. Atualize a lista.',true);return;}$('scopeConta').textContent=r.nome+' · '+(r.login||loginRotuloExp(r.email))+' · Principal: '+principal.rotulo;for(const l of acData.lojas){if(l.id===r.loja_id)continue;const lab=document.createElement('label'),cb=document.createElement('input'),span=document.createElement('span');lab.className='acCheck';cb.type='checkbox';cb.value=l.id;cb.checked=r.lojas_adicionais.includes(l.id);span.textContent=l.rotulo;lab.append(cb,span);$('scopeLojas').append(lab);}if(central)centralMontarForm('scope');else $('scopeDialog').showModal();syncScope();}
$('scopeCancelar').addEventListener('click',()=>{if(!busy)scopeClose();});$('scopeDialog').addEventListener('cancel',e=>{e.preventDefault();if(!busy)scopeClose();});
$('scopeForm').addEventListener('submit',async e=>{e.preventDefault();if(busy||!acAdmin()||!scopeCtx||scopeCtx.uncertain)return;const ctx=scopeCtx,active=token,lojas=Array.from($('scopeLojas').querySelectorAll('input:checked'),el=>el.value).sort();if(lojas.length>100||lojas.some(x=>x===ctx.row.loja_id||!acData.lojas.some(l=>l.id===x))){acMessage('Seleção inválida.',true,'scopeMsg');return;}if(!confirm('Confirma alterar as lojas adicionais desta conta?'))return;setBusy(true);acMessage('Salvando lojas...',false,'scopeMsg');let done=false;try{const {data}=await post('/rest/v1/rpc/bigmais_exp_admin_salvar_escopo',{p_auth_id:ctx.row.auth_id,p_revisao:ctx.row.revisao,p_lojas:lojas},true);if(token!==active||ctx!==scopeCtx)return;if(data?.sucesso!==true||!Array.isArray(data.lojas_adicionais)||JSON.stringify(data.lojas_adicionais.slice().sort())!==JSON.stringify(lojas)||!/^[a-f0-9]{32}$/.test(data.revisao||''))throw Error('Gravação não confirmada.');done=true;scopeClose();}catch(e){if(token!==active||ctx!==scopeCtx)return;if(e.status===401){clearSession();msg('Sessão encerrada. Entre novamente.',true);}else{ctx.uncertain=!['22023','42501','23514'].includes(e.code);acMessage(acError(e)+(ctx.uncertain?' Feche e atualize a lista antes de repetir.':''),true,'scopeMsg');}}finally{setBusy(false);}if(done&&token===active&&await acLoad())acMessage('Lojas adicionais salvas. Saia e entre com a conta alterada para atualizar a interface.');});

// 045: modelos reutilizaveis. Nenhum acesso reservado e liberado pelo cliente.
let modelData=null,modelCtx=null,modelTarget=null,modelUncertain=false;
const modelUuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
function modelClose(id){if($(id).open)$(id).close();}
function modelClear(){modelClose('modelosDialog');modelClose('modeloEditor');modelClose('modeloAplicar');modelData=null;modelCtx=null;modelTarget=null;modelUncertain=false;modeloPaginaDev7=0;$('modeloTotalFiltro').textContent='';$('modelosLista').replaceChildren();$('acPerfisDev3').textContent='—';$('modeloGrupos').replaceChildren();$('modeloEscolha').replaceChildren();$('modeloPrevia').replaceChildren();$('modeloForm').reset();$('modeloAplicarForm').reset();$('modeloAplicarConta').textContent='';for(const id of ['modelosMsg','modeloMsg','modeloAplicarMsg'])acMessage('',false,id);}
function syncModels(){const ok=acAdmin();for(const id of ['modelosAbrir','modelosNovo','modelosFechar','modeloCancelar','modeloAplicarCancelar','modeloStatusFiltro','modeloBuscaFiltro','modeloLimparFiltro'])$(id).disabled=busy||!ok;for(const id of ['modeloCampos','modeloSalvar','modeloAplicarCampos','modeloAplicarSalvar'])$(id).disabled=busy||!ok||modelUncertain;for(const el of $('modelosLista').querySelectorAll('button'))el.disabled=busy||!ok;}
function modelValidate(d){if(!d||!Array.isArray(d.modelos)||!Array.isArray(d.catalogo)||d.catalogo.length!==31||new Set(d.catalogo.map(x=>x.codigo)).size!==31||d.catalogo.some(x=>!x||typeof x.codigo!=='string'||typeof x.modulo!=='string'||typeof x.descricao!=='string'||!['existente','reservada'].includes(x.estado))||d.modelos.some(x=>!modelUuid(x.id)||!modelUuid(x.revisao)||typeof x.nome!=='string'||!['atendimento','financeiro'].includes(x.base)||typeof x.ativo!=='boolean'||!Array.isArray(x.acoes)||x.acoes.some(k=>!acKeys.includes(k)||acPriv.includes(k))||new Set(x.acoes).size!==x.acoes.length))throw Error('Resposta de perfis inválida. Confira SQL 44.');return d;}
function modelFiltered(){const situacao=$('modeloStatusFiltro').value,busca=normFuncDev87($('modeloBuscaFiltro').value);return (modelData?.modelos||[]).filter(r=>(situacao===''||String(r.ativo)===situacao)&&(!busca||normFuncDev87(r.nome).includes(busca)));}
function modelRender(){const rows=modelFiltered();modeloPaginaDev7=Math.min(modeloPaginaDev7,Math.max(0,Math.ceil(rows.length/8)-1));const t=tableDev3(['Perfil','Permissões liberadas','Situação','Ações']);for(const r of rows.slice(modeloPaginaDev7*8,(modeloPaginaDev7+1)*8)){const tr=t.tBodies[0].insertRow();tr.insertCell().textContent=r.nome;const c=tr.insertCell();c.className='perfil-resumo-dev3';for(const [grupo,acoes] of acGroups){const liberadas=acoes.filter(([k])=>r.acoes.includes(k));if(!liberadas.length)continue;const bloco=document.createElement('div'),tag=document.createElement('span'),txt=document.createElement('span');bloco.className='perfil-grupo-dev7';tag.className='tag-admin-original';tag.textContent=grupo;txt.textContent=liberadas.map(x=>x[1]).join(' · ');bloco.append(tag,txt);c.append(bloco);}if(!c.hasChildNodes())c.textContent='Sem permissões';tr.insertCell().append(tagDev3(r.ativo?'Ativo':'Inativo'));const td=tr.insertCell();if(acCan54('gerenciar_perfis')&&r.acoes.every(acGrant54))td.append(btnDev3('Editar',()=>modelEdit(r)));if(acRoot54()){const del=btnDev3('Excluir',()=>excluirModeloDev88(r));del.className='sec';del.title='Perfis em uso ou protegidos não podem ser excluídos';td.append(' ',del);}} mountTableDev3($('modelosLista'),t);$('modeloPagDev7').hidden=rows.length<=8;$('modeloAntDev7').disabled=modeloPaginaDev7===0;$('modeloProxDev7').disabled=(modeloPaginaDev7+1)*8>=rows.length;$('modeloInfoDev7').textContent='Página '+(modeloPaginaDev7+1)+' de '+Math.max(1,Math.ceil(rows.length/8));$('acPerfisDev3').textContent=modelData.modelos.length;$('modeloTotalFiltro').textContent=rows.length+' de '+modelData.modelos.length+' perfis no filtro';acMessage(rows.length?'':'Nenhum perfil encontrado com os filtros selecionados.',false,'modelosMsg');}
async function modelFetch(){const {data}=await post('/rest/v1/rpc/bigmais_exp_admin_listar_modelos',{},true);return modelValidate(data);}
async function modelOpen(refresh=false){if(busy||!acCan54('gerenciar_perfis'))return;const paginaAnterior=modeloPaginaDev7;if(refresh!==true)modelClear();const active=token;setBusy(true);acMessage('Consultando perfis...');try{const data=await modelFetch();if(token!==active||!acCan54('gerenciar_perfis'))return;modelData=data;modeloPaginaDev7=paginaAnterior;modelRender();$('modelosDialog').hidden=false;acMessage();return true;}catch(e){if(token===active){if(e.status===403||e.code==='42501')modelClear();modelError(e,'acMsg');}return false;}finally{setBusy(false);}}
function modelError(e,id){if(e.status===401){clearSession();msg('Sessão encerrada. Entre novamente.',true);return;}acMessage(acError(e),true,id);}
function modelSelected(){return acKeys.filter(k=>$('modP_'+k)?.checked);}
function modelRules(){cadPermissionDeps('modP_',false);solDeps48('modP_',false);const dependent=acDep.some(k=>$('modP_'+k)?.checked);const ent=$('modP_consultar_entregas');if(ent){if(dependent)ent.checked=true;ent.disabled=dependent;}adminDeps54('modP_',false);for(const k of acKeys){const e=$('modP_'+k);if(e&&!acGrant54(k))e.disabled=true;}}
function modelSetDefault(){const d=[];for(const k of acKeys){const e=$('modP_'+k);if(e)e.checked=d.includes(k)&&!acPriv.includes(k);}modelRules();}
function modelEdit(r=null){if(busy||!acCan54('gerenciar_perfis')||!modelData||(r&&!r.acoes.every(acGrant54)))return;modelClose('modelosDialog');modelCtx={row:r};modelUncertain=false;$('modeloNome').value=r?.nome||'';$('modeloBase').value=r?.base||'atendimento';$('modeloAtivo').value=String(r?.ativo??true);const groups=$('modeloGrupos');groups.replaceChildren();for(const modulo of [...new Set(modelData.catalogo.map(x=>x.modulo))]){const f=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=({Solicitacoes:'Solicitações',Administracao:'Administração'})[modulo]||modulo;f.append(legend);for(const p of modelData.catalogo.filter(x=>x.modulo===modulo&&x.estado==='existente')){const l=document.createElement('label'),cb=document.createElement('input'),t=document.createElement('span');const blocked=p.estado!=='existente'||acPriv.includes(p.codigo)||!acKeys.includes(p.codigo)||!acGrant54(p.codigo);l.className='acCheck';cb.type='checkbox';cb.id='modP_'+p.codigo;cb.disabled=blocked;cb.checked=!blocked&&!!r?.acoes.includes(p.codigo);t.textContent=(acGroups.flatMap(g=>g[1]).find(x=>x[0]===p.codigo)?.[1]||p.descricao).replace(/(?:\s*\(protegida\))+/gi,'')+(blocked?' (protegida)':'');l.append(cb,t);cb.addEventListener('change',modelRules);f.append(l);}groups.append(f);}if(!r){for(const k of acKeys){const el=$('modP_'+k);if(el)el.checked=false;}}modelRules();$('modeloTitulo').textContent=r?'Editar perfil personalizado':'Novo perfil personalizado';acMessage('',false,'modeloMsg');$('modeloEditor').showModal();syncModels();}
function modelBack(){if(busy)return;modelClose('modeloEditor');modelCtx=null;modelUncertain=false;$('modeloGrupos').replaceChildren();$('modeloForm').reset();$('modelosDialog').hidden=false;syncModels();}
$('modelosAbrir').addEventListener('click',modelOpen);$('modelosNovo').addEventListener('click',()=>modelEdit());$('modelosFechar').addEventListener('click',()=>{if(!busy)modelClear();});$('modelosDialog').addEventListener('cancel',e=>{e.preventDefault();if(!busy)modelClear();});$('modeloCancelar').addEventListener('click',modelBack);$('modeloEditor').addEventListener('cancel',e=>{e.preventDefault();modelBack();});$('modeloBase').addEventListener('change',modelSetDefault);
$('modeloForm').addEventListener('submit',async e=>{e.preventDefault();if(busy||!acAdmin()||!modelCtx||modelUncertain)return;const active=token,ctx=modelCtx,params={p_id:ctx.row?.id??null,p_revisao:ctx.row?.revisao??null,p_nome:$('modeloNome').value.trim(),p_base:$('modeloBase').value,p_acoes:modelSelected(),p_ativo:$('modeloAtivo').value==='true'};if(!params.p_nome)return;if(!confirm('Salvar este modelo? As permissões dos usuários existentes não serão alteradas.'))return;setBusy(true);let done=false;try{const {data}=await post('/rest/v1/rpc/bigmais_exp_admin_salvar_modelo',params,true);if(token!==active||modelCtx!==ctx)return;if(!modelUuid(data?.id)||!modelUuid(data?.revisao)||data.nome!==params.p_nome||data.base!==params.p_base||data.ativo!==params.p_ativo||JSON.stringify(data.acoes?.slice().sort())!==JSON.stringify(params.p_acoes.slice().sort()))throw Error('Gravação não confirmada. Atualize os perfis antes de repetir.');done=true;modelClear();}catch(e){if(token===active&&ctx===modelCtx){modelUncertain=!['22023','23505','42501','23514'].includes(e.code);modelError(e,'modeloMsg');if(modelUncertain)acMessage('Operação não confirmada ou revisão alterada. Cancele e reabra a lista antes de repetir.',true,'modeloMsg');}}finally{setBusy(false);}if(done&&token===active)await modelOpen();});
async function modelStartApply(r){if(busy||!acCan54('gerenciar_perfis')||!acCan54('editar_usuarios')||!acTarget54(r)||!r.ativo||r.perfil==='admin')return;modelClear();const active=token;setBusy(true);try{const data=await modelFetch();if(token!==active||!acAdmin())return;modelData=data;modelRender();modelTarget=r;$('modeloAplicarConta').textContent=r.nome+' · '+(r.login||loginRotuloExp(r.email));$('modeloEscolha').add(new Option('Selecione um perfil',''));for(const m of data.modelos.filter(x=>x.ativo&&x.acoes.every(acGrant54)))$('modeloEscolha').add(new Option(m.nome,m.id));modelPreview();$('modeloAplicar').showModal();}catch(e){if(token===active)modelError(e,'acMsg');}finally{setBusy(false);}}
function modelPreview(){const m=modelData?.modelos.find(x=>x.id===$('modeloEscolha').value&&x.ativo),div=$('modeloPrevia');div.replaceChildren();$('modeloConfirmar').checked=false;if(!m||!modelTarget)return;const title=document.createElement('p');title.textContent='Permissões que serão adicionadas ou removidas:';div.append(title);for(const [label,arr] of [['Adicionar',m.acoes.filter(x=>!modelTarget.acoes.includes(x))],['Remover',modelTarget.acoes.filter(x=>!m.acoes.includes(x))]]){const p=document.createElement('p');p.textContent=label+': '+(arr.map(k=>acGroups.flatMap(g=>g[1]).find(x=>x[0]===k)?.[1]||k).join(', ')||'nenhuma');div.append(p);}}
$('modeloEscolha').addEventListener('change',modelPreview);$('modeloAplicarCancelar').addEventListener('click',()=>{if(!busy){modelClear();if(!$('painelAcessos').hidden)modelOpen();}});$('modeloAplicar').addEventListener('cancel',e=>{e.preventDefault();if(!busy){modelClear();if(!$('painelAcessos').hidden)modelOpen();}});
$('modeloAplicarForm').addEventListener('submit',async e=>{e.preventDefault();if(busy||!acAdmin()||!modelTarget||modelUncertain||!$('modeloConfirmar').checked)return;const active=token,r=modelTarget,m=modelData?.modelos.find(x=>x.id===$('modeloEscolha').value&&x.ativo);if(!m)return;setBusy(true);let done=false;try{const {data}=await post('/rest/v1/rpc/bigmais_exp_admin_aplicar_modelo',{p_auth_id:r.auth_id,p_revisao_acesso:r.revisao,p_modelo_id:m.id,p_revisao_modelo:m.revisao},true);if(token!==active||modelTarget!==r)return;if(data?.sucesso!==true||data.auth_id!==r.auth_id||data.modelo_id!==m.id||!/^[a-f0-9]{32}$/.test(data.revisao||'')||JSON.stringify(data.acoes?.slice().sort())!==JSON.stringify(m.acoes.slice().sort())||JSON.stringify(data.lojas_adicionais?.slice().sort())!==JSON.stringify(r.lojas_adicionais.slice().sort()))throw Error('Aplicação não confirmada. Atualize os acessos.');done=true;modelClear();}catch(e){if(token===active&&modelTarget===r){modelUncertain=!['22023','42501','23514'].includes(e.code);modelError(e,'modeloAplicarMsg');if(modelUncertain)acMessage('Aplicação não confirmada ou revisão alterada. Feche e atualize os acessos antes de repetir.',true,'modeloAplicarMsg');}}finally{setBusy(false);}if(done&&token===active&&await acLoad()){acMessage('Perfil aplicado. As lojas autorizadas foram mantidas.');if(acCan54('gerenciar_perfis'))await modelOpen();}});


// 047: user/password management. Account creation never exposes the internal email or server key.

function clearConta46(){$('conta50Cpf').readOnly=false;$('contaVinculoDev810').hidden=true;$('contaExtrasDev7').replaceChildren();conta46Ctx=null;configContaDev3(false);const d=$('conta46Dialog');if(d.open)d.close();$('conta46Form').reset();$('conta46Loja').replaceChildren();$('conta46Target').textContent='';$('conta46Msg').textContent='';}
function syncConta46(){const ok=!!conta46Ctx&&acAdmin();$('conta46Fields').disabled=busy||!ok||!!conta46Ctx?.uncertain;$('conta46Salvar').disabled=busy||!ok||!!conta46Ctx?.uncertain;$('conta46Cancelar').disabled=busy;}
function openConta46(r=null,existente=null,origemEntrega=false){if(busy||!acData||(r?(!acCan54('redefinir_senhas')||!acTarget54(r)||r.ativo||r.perfil==='admin'):(!acCan54('cadastrar_usuarios')||(existente&&!acCan54('editar_usuarios')))))return;clearConta46();conta46Ctx={row:r,existente,uncertain:false,origemEntrega};$('conta46Title').textContent=r?'Redefinir senha':existente?'Habilitar acesso':'Novo funcionário';$('conta46New').hidden=!!r;$('conta50Reset').hidden=!r;for(const id of ['conta46Nome','conta46Loja','conta48Chapa','conta48Cargo','conta50Cpf'])$(id).required=!r;for(const id of ['conta46Senha','conta46Senha2'])$(id).required=!!r;$('conta46Target').textContent=r?r.nome+' · '+(r.login||loginRotuloExp(r.email)):'';$('conta46Nota').textContent=r?'Conta legada inativa: mantenha-a inativa até expirar os tokens anteriores.':'';for(const id of ['conta46Nome','conta48Chapa'])$(id).readOnly=!!existente;$('conta46Nome').value=existente?.nome||'';$('conta48Chapa').value=existente?.chapa||'';$('conta50Cpf').value=existente?.cpf||'';$('conta50Tel').value=existente?.telefone||'';$('conta48Cargo').value=existente?.cargo||'';$('conta48Motorista').value=existente?.motorista??'';$('conta48Ajudante').value=existente?.ajudante??'';$('conta50M').checked=!!existente?.motorista;$('conta50A').checked=!!existente?.ajudante;$('conta50Tipo').value=existente?'operacional':'nenhum';$('conta50Tipo').options[0].disabled=!!existente;escopo51Montar('conta',existente?.lojas||[]);contaTipo51();configContaDev3(origemEntrega);$('conta46Dialog').showModal();syncConta46();if(!r)carregarPerfisConta48(conta46Ctx);}
function callConta46(method,p){return edgeDev(method,p);}
$('acCriarConta46').addEventListener('click',()=>openConta46());$('conta46Cancelar').addEventListener('click',()=>{if(!busy)clearConta46();});$('conta46Dialog').addEventListener('cancel',e=>{e.preventDefault();if(!busy)clearConta46();});
$('conta46Form').addEventListener('submit',async e=>{e.preventDefault();if(busy||!acAdmin()||!conta46Ctx||conta46Ctx.uncertain)return;const ctx=conta46Ctx,active=token,r=ctx.row;const conflito=conflitoFuncionarioDev810();if(conflito){mostrarVinculoDev810();$('conta46Msg').textContent=conflito.row?'Utilize Vincular funcionário existente antes de salvar.':'Confira a chapa e o CPF. Não será criado cadastro duplicado.';$('contaVinculoDev810').scrollIntoView({block:'center'});return;}let payload;if(r){const senha=$('conta46Senha').value;if(senha!==$('conta46Senha2').value||senha.length<6||new TextEncoder().encode(senha).length>72){$('conta46Msg').textContent='Confira a confirmação da senha.';return;}payload={token:active,auth_id:r.auth_id,revisao:r.revisao,senha};}else{const tipo=$('conta50Tipo').value,login=$('conta46Login').value.trim().toLowerCase(),cpf=$('conta50Cpf').value.replace(/\D/g,''),lojas=escopo51Valores('conta'),acoes=tipo==='operacional'?contaAcoesDev7():[];if(cpf.length!==11||!lojas.length||!Array.isArray(acoes)||tipo==='operacional'&&!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(login)){$('conta46Msg').textContent='Confira CPF, lojas, usuário e perfil.';return;}payload={token:active,tipo,login,nome:$('conta46Nome').value.trim(),chapa:$('conta48Chapa').value.trim().toUpperCase(),cpf,telefone:$('conta50Tel').value.replace(/\D/g,''),cargo:$('conta48Cargo').value.trim(),lojas,acoes,motorista:$('conta50M').checked?tarifaDev6($('conta48Motorista').value):'',ajudante:$('conta50A').checked?tarifaDev6($('conta48Ajudante').value):'',existente:ctx.existente?.entregador_id||null,revisao:ctx.existente?.revisao||null};if(ctx.origemEntrega&&(!['Motorista','Ajudante','Motorista e ajudante'].includes(payload.cargo)||(!payload.motorista&&!payload.ajudante))){$('conta46Msg').textContent='Selecione motorista e/ou ajudante e informe a tarifa correspondente.';return;}if(($('conta50M').checked&&!payload.motorista)||($('conta50A').checked&&!payload.ajudante)){$('conta46Msg').textContent='Informe a tarifa da atuação habilitada.';return;}}if(!confirm(r?'Redefinir senha da conta inativa?':ctx.existente?'Vincular acesso ao funcionário existente?':'Salvar funcionário?'))return;$('conta46Senha').value='';$('conta46Senha2').value='';setBusy(true);let res=null,gravacaoIniciada=false;try{if(!r){const {data:ok}=await post('/rest/v1/rpc/bigmais_exp_preparar_funcionario50',{p_login:payload.tipo==='nenhum'?null:payload.tipo==='individual'?payload.chapa.toLowerCase():payload.login,p_nome:payload.nome,p_tipo:payload.tipo,p_acoes:payload.acoes,p_chapa:payload.chapa,p_cpf:payload.cpf,p_telefone:payload.telefone,p_cargo:payload.cargo,p_lojas:payload.lojas,p_motorista:payload.motorista,p_ajudante:payload.ajudante,p_existente:payload.existente,p_revisao:payload.revisao},true);if(active!==token||ctx!==conta46Ctx)return;if(ok!==true)throw Error('Cadastro não autorizado.');}gravacaoIniciada=true;res=await callConta46(r?'redefinirSenhaExperimental':'criarUsuarioExperimental',payload);if(active!==token||ctx!==conta46Ctx)return;if(res?.ok!==true)throw Error(res?.mensagem||'Operação não confirmada.');if(!r&&payload.tipo==='operacional'&&$('conta46Perfil').value){const m=conta48Modelos.find(x=>x.id===$('conta46Perfil').value);try{const {data:ok}=await post('/rest/v1/rpc/bigmais_exp_registrar_perfil_func_dev7',{p_entregador_id:res.id,p_modelo_id:m.id,p_revisao_modelo:m.revisao},true);if(ok!==true)throw Error('Vínculo não confirmado');}catch{res.perfilPendente=true;}}clearConta46();}catch(err){if(active===token&&ctx===conta46Ctx){ctx.uncertain=gravacaoIniciada||err.code==='40001';$('conta46Msg').textContent=err.message+(ctx.uncertain?' Feche e atualize antes de repetir.':' Nenhuma gravação iniciada. Confira e corrija os campos.');}res=null;}finally{payload.senha='';setBusy(false);}if(res?.ok&&active===token){if(ctx.origemEntrega){await refreshEntregaDev3(res);return;}await acLoad();if(res.codigo&&active===token){mostrarCodigo51(res.login,res.codigo);if(res.perfilPendente)$('codigo51StatusDev7').textContent='Conta criada. O vínculo com o perfil não foi confirmado; confira em Editar acesso.';}else acMessage(r?'Senha redefinida. Conta mantida inativa.':'Funcionário cadastrado sem conta de acesso.');}});

// 49: cadastro funcional, modelos sem categoria visivel e consulta propria de funcionarios internos.

function solDeps48(prefix,admin){const root=$(prefix+'consultar');if(!root)return;const dep=['criar_dev_trc','editar_dev_trc','criar_estorno','encaminhar_financeiro','concluir_estorno','concluir_dev_trc','cancelar_solicitacoes','reabrir_solicitacoes','cancelar_estorno_financeiro'].some(k=>$(prefix+k)?.checked);if(dep||admin)root.checked=true;root.disabled=admin||dep;}
function entKey48(x){return x.id+'|'+x.funcao;}
function normFuncDev87(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();}
function filtrarFuncDev87(rows,situacao,funcao,busca){const q=normFuncDev87(busca);return rows.filter(x=>(!situacao||x.situacao===situacao)&&(!funcao||(funcao==='Motorista'&&Number(x.motorista)>0)||(funcao==='Ajudante'&&Number(x.ajudante)>0)||(funcao==='Nenhuma'&&!(Number(x.motorista)>0)&&!(Number(x.ajudante)>0)))&&[x.nome,x.chapa,x.login,x.cargo].some(v=>normFuncDev87(v).includes(q)));}
function resetFuncFiltrosDev87(){ $('func48StatusDev87').value='Ativo';$('func48FuncaoDev87').value='';$('func48Busca').value='';}
function func48Clear(){centralFecharSecoes();funcPageDev3=0;func48Rows=[];func48Ctx=null;for(const id of ['func48Editor','func48Dialog'])if($(id).open)$(id).close();$('func48Lista').replaceChildren();$('func48AvulsosListaDev3').replaceChildren();$('func48AvulsosDev3').hidden=true;$('func48TotalDev3').textContent='';resetFuncFiltrosDev87();$('func48Form').reset();$('func48Conta').replaceChildren();$('func48Msg').textContent='';$('func48EditMsg').textContent='';}
function func48Render(){
 const seen=new Set((acData?.contas||[]).filter(x=>!legadoIndividualDev6(x)).map(x=>x.auth_id));
 const rows=filtrarFuncDev87(func48Rows,$('func48StatusDev87').value,$('func48FuncaoDev87').value,$('func48Busca').value);
 const no=rows.filter(x=>!x.auth_id||!seen.has(x.auth_id)),other=[];
 $('func48TotalDev3').textContent=no.length+' funcionário(s) sem acesso operacional';
 funcPageDev3=Math.min(funcPageDev3,Math.max(0,Math.ceil(no.length/10)-1));$('funcPagInfoDev3').textContent='Página '+(funcPageDev3+1)+' de '+Math.max(1,Math.ceil(no.length/10));$('funcAntDev3').disabled=funcPageDev3===0;$('funcProxDev3').disabled=(funcPageDev3+1)*10>=no.length;renderFuncTableDev3($('func48Lista'),no.slice(funcPageDev3*10,(funcPageDev3+1)*10));renderFuncTableDev3($('func48AvulsosListaDev3'),other);$('func48AvulsosDev3').hidden=!other.length;
}
async function func48Open(refresh=false){if(busy||!acRoot54())return;const paginaAnterior=funcPageDev3,filtros=['func48StatusDev87','func48FuncaoDev87','func48Busca'].map(id=>[id,$(id).value]);if(refresh!==true){func48Clear();for(const [id,value] of filtros)$(id).value=value;}const active=token;setBusy(true);try{const {data}=await post('/rest/v1/rpc/bigmais_exp_funcionarios50',{},true);if(token!==active||!acAdmin())return;if(!Array.isArray(data)||data.some(x=>!x||typeof x.nome!=='string'||(x.entregador_id!==null&&(typeof x.entregador_id!=='string'||(x.chapa!==null&&typeof x.chapa!=='string')||!/^[a-f0-9]{32}$/.test(x.revisao||'')))))throw Error('Lista funcional inválida. Confira SQL 48.');func48Rows=data;funcPageDev3=paginaAnterior;func48Render();if(!$('painelAcessos').hidden)$('func48Dialog').hidden=false;acRender();return true;}catch(e){if(active===token){if(e.status===401){clearSession();msg('Sessão encerrada. Entre novamente.',true);}else {if(e.status===403||e.code==='42501'){func48Rows=[];func48Render();acRender();}acMessage(e.message,true);}}return false;}finally{setBusy(false);}}
function podeSituacaoFunc(a){return !!a.entregador_id&&cadCanEdit('entregadores')&&temAcao('inativar_entregadores')&&!!(a.motorista||a.ajudante);}
// Central de cadastro: reutiliza as operações autorizadas sem misturar escopo funcional e de acesso.
function centralForm(k){return $(k==='ac'?'acForm':'scopeForm');}
function centralDialog(k){return $(k==='ac'?'acDialog':'scopeDialog');}
function centralPainel(k){return $(k==='ac'?'funcCentralAcessoPainel':'funcCentralLojasPainel');}
function centralAssinatura(form){return JSON.stringify([...form.querySelectorAll('input,select')].map(el=>[el.id||el.value,el.type==='checkbox'?el.checked:el.value]));}
function centralMostrar(k){const mudou=$('funcCentral'+({dados:'Dados',ac:'Acesso',scope:'Lojas'}[k])).getAttribute('aria-pressed')!=='true';for(const [key,id] of [['dados','Dados'],['ac','Acesso'],['scope','Lojas']]){$('funcCentral'+id+'Painel').hidden=key!==k;$('funcCentral'+id).setAttribute('aria-pressed',String(key===k));}if(mudou&&$('func48Editor').open)$('func48Editor').scrollTop=0;}
function centralRestaurarForm(k){const f=centralForm(k);if(f.parentElement!==centralPainel(k))return;centralDialog(k).append(f);delete f.dataset.centralInicial;if(!centralPainel(k).hidden)centralMostrar('dados');}
function centralMontarForm(k){const f=centralForm(k);centralPainel(k).append(f);f.dataset.centralInicial=centralAssinatura(f);centralMostrar(k);}
function centralFecharSecoes(destino='dados'){centralMostrar(destino);if(centralForm('ac').parentElement===centralPainel('ac'))acClose();if(centralForm('scope').parentElement===centralPainel('scope'))scopeClose();}
function centralLojasTexto(r){if(!r)return 'Sem acesso operacional vinculado.';if(r.perfil==='admin')return 'Acesso global de administrador (todas as lojas).';const ids=[...new Set([r.loja_id,...r.lojas_adicionais].filter(Boolean))],total=acData?.lojas.length||0;const nomes=ids.map(id=>acData?.lojas.find(l=>l.id===id)?.rotulo||'Loja indisponível');return `${r.ativo?'Lojas autorizadas':'Lojas configuradas (conta inativa)'}: ${ids.length} de ${total}${nomes.length?' — '+nomes.join(' · '):''}.`;}
function centralPreparar(r){centralFecharSecoes();$('funcCentralMsg').textContent='';const ac=!!(r&&acTarget54(r)&&(acCan54('editar_usuarios')||acCan54('inativar_usuarios')));$('funcCentralAcesso').hidden=!ac;$('funcCentralOrientacao').hidden=!ac;$('func48AcessoAcao').hidden=true;$('funcCentralLojas').hidden=!(r&&acTarget54(r)&&acCan54('editar_usuarios')&&r.ativo&&r.perfil!=='admin');$('funcCentralAcessoResumo').textContent=centralLojasTexto(r);$('funcCentralLojasResumo').textContent=centralLojasTexto(r);}
function centralAlterado(){for(const k of ['ac','scope']){const f=centralForm(k);if(f.parentElement===centralPainel(k))return f.dataset.centralInicial!==centralAssinatura(f);}return !!func48Ctx&&!$('funcCentralDadosPainel').hidden&&func48Ctx.inicial!==assinaturaFunc48();}
async function centralAbrir(k){
 if(busy||!func48Ctx||!$('func48Editor').open)return;
 const btn=$('funcCentral'+({dados:'Dados',ac:'Acesso',scope:'Lojas'}[k]));
 if(btn.hidden||btn.getAttribute('aria-pressed')==='true')return;
 const alterado=centralAlterado();
 if(alterado&&!confirm('Há alterações não salvas nesta seção. Descartar e mudar de seção?'))return;
 const ctx=func48Ctx,r=acData?.contas.find(x=>x.auth_id===ctx.row.auth_id);
 const dadosAlterados=!$('funcCentralDadosPainel').hidden&&alterado;
 if(dadosAlterados){func48Back();func48Edit(ctx.row);}
 // Select the destination before releasing the previous form. Never flash the default section.
 centralFecharSecoes(k);
 const atual=func48Ctx,msg=$('funcCentralMsg');msg.textContent='';
 if(k==='dados')return;
 if(k==='ac'&&r){
  msg.textContent='Carregando permissões…';
  await acOpen(r,false,true);
 }else if(k==='scope'&&r){scopeOpen(r,true);}
 if(func48Ctx!==atual||!$('func48Editor').open||centralPainel(k).hidden)return;
 if(centralForm(k).parentElement===centralPainel(k)){msg.textContent='';}
 else if(!msg.textContent||msg.textContent==='Carregando permissões…'){msg.textContent='Não foi possível abrir esta seção. Selecione outra seção e tente novamente.';}
}
$('funcCentralDados').addEventListener('click',()=>centralAbrir('dados'));
$('funcCentralAcesso').addEventListener('click',()=>centralAbrir('ac'));
$('funcCentralLojas').addEventListener('click',()=>centralAbrir('scope'));
function func48Edit(a){if(busy||!acCan54('editar_usuarios')||!acFuncionario54(a))return;func48Ctx={row:a};$('func48Pessoa').textContent=a.nome;$('func48Chapa').value=a.chapa||'';$('func48Chapa').readOnly=!!a.entregador_id&&!!a.chapa;$('func48Cargo').value=a.cargo||'';$('func50Cpf').value=a.cpf||'';$('func50Tel').value=a.telefone||'';escopo51Montar('func',a.lojas||[]);$('func48Motorista').value=a.motorista??'';$('func48Ajudante').value=a.ajudante??'';for(const id of ['func48Motorista','func48Ajudante'])$(id).readOnly=!acRoot54()&&!temAcao('alterar_tarifas');const sel=$('func48Conta');sel.replaceChildren();if(a.auth_id){sel.add(new Option(a.login||'Conta existente',a.auth_id));sel.disabled=true;}else{sel.add(new Option('Sem conta vinculada',''));for(const u of func48Rows.filter(x=>!x.entregador_id&&x.auth_id&&x.interno&&acFuncionario54(x)&&x.nome.trim().toLowerCase()===a.nome.trim().toLowerCase()))sel.add(new Option(u.nome+' · '+(u.login||'conta'),u.auth_id));sel.disabled=false;}$('func48EditMsg').textContent='';const conta=acData?.contas.find(r=>r.auth_id===a.auth_id);$('func48SituacaoResumo').textContent=a.situacao||'Não informada';$('func48AcessoResumo').textContent=conta?(conta.ativo?'Conta ativa · ':'Conta inativa · ')+perfilNomeDev7(conta):a.auth_id?'Conta individual vinculada':'Sem conta vinculada';$('func48SituacaoAcao').hidden=!podeSituacaoFunc(a);$('func48AcessoAcao').hidden=!(conta&&acTarget54(conta)&&(acCan54('editar_usuarios')||acCan54('inativar_usuarios')));$('func48HabilitarAcao').hidden=!(a.entregador_id&&!a.auth_id&&a.situacao==='Ativo'&&acCan54('cadastrar_usuarios')&&acCan54('editar_usuarios'));centralPreparar(conta);func48Ctx.inicial=assinaturaFunc48();$('func48Editor').showModal();}
// Compare dados de gravação, não a aparência aplicada pelas máscaras ao abrir o diálogo.
function assinaturaFunc48(){
 const normalizar=el=>{
  if(el.type==='checkbox')return el.checked;
  const v=el.value;
  if(['func50Cpf','func50Tel'].includes(el.id))return v.replace(/\D/g,'');
  if(['func48Motorista','func48Ajudante'].includes(el.id)){
   const t=tarifaDev6(v);
   return /^\d+(?:\.\d{1,2})?$/.test(t)?Number(t).toFixed(2):t;
  }
  return v;
 };
 return JSON.stringify([...$('func48Campos').querySelectorAll('input,select')].map(el=>[el.id||el.value,normalizar(el)]));
}
function sairParaAcaoFunc48(acao){if(busy||!func48Ctx)return;const ctx=func48Ctx;if(ctx.inicial!==assinaturaFunc48()&&!confirm('Há alterações não salvas. Descartar e abrir a outra ação?'))return;func48Back();acao(ctx.row);}
$('func48SituacaoAcao').addEventListener('click',()=>sairParaAcaoFunc48(editarLegadoDev3));
$('func48AcessoAcao').addEventListener('click',()=>centralAbrir('ac'));
$('func48HabilitarAcao').addEventListener('click',()=>sairParaAcaoFunc48(a=>openConta46(null,a)));
function func48Back(){if(busy)return;centralFecharSecoes();if($('func48Editor').open)$('func48Editor').close();func48Ctx=null;if(acAdmin())$('func48Dialog').hidden=false;}
$('func48Abrir').addEventListener('click',func48Open);$('func48Fechar').addEventListener('click',()=>func48Open(true));$('func48Busca').addEventListener('input',()=>{funcPageDev3=0;func48Render();});for(const id of ['func48StatusDev87','func48FuncaoDev87'])$(id).addEventListener('change',()=>{funcPageDev3=0;func48Render();});$('func48LimparDev87').addEventListener('click',()=>{resetFuncFiltrosDev87();funcPageDev3=0;func48Render();});$('func48Cancelar').addEventListener('click',func48Back);$('func48Editor').addEventListener('cancel',e=>{e.preventDefault();func48Back();});$('func48Dialog').addEventListener('cancel',e=>{e.preventDefault();if(!busy)func48Clear();});
$('func48Form').addEventListener('submit',async e=>{e.preventDefault();if(busy||!acAdmin()||!func48Ctx||func48Ctx.uncertain)return;const ctx=func48Ctx,a=ctx.row,active=token;const args={p_auth_id:$('func48Conta').value||null,p_entregador_id:a.entregador_id,p_revisao:a.revisao,p_chapa:$('func48Chapa').value.trim().toUpperCase(),p_cargo:$('func48Cargo').value.trim(),p_cpf:$('func50Cpf').value.replace(/\D/g,''),p_telefone:$('func50Tel').value.replace(/\D/g,''),p_lojas:escopo51Valores('func'),p_motorista:tarifaDev6($('func48Motorista').value),p_ajudante:tarifaDev6($('func48Ajudante').value)};if(!/^[A-Z0-9]{1,40}$/.test(args.p_chapa)||!args.p_cargo||!confirm('Salvar dados funcionais? Confira a identidade e as tarifas.'))return;setBusy(true);$('func48Campos').disabled=true;$('func48Salvar').disabled=true;let ok=false;try{const {data}=await post('/rest/v1/rpc/bigmais_exp_editar_funcionario50',args,true);if(token!==active||ctx!==func48Ctx)return;if(data?.sucesso!==true||typeof data.id!=='string')throw Error('Gravação não confirmada.');ok=true; if($('func48Editor').open)$('func48Editor').close();func48Ctx=null;}catch(err){if(token===active&&ctx===func48Ctx){ctx.uncertain=!['22023','23505','23514','42501'].includes(err.code);$('func48EditMsg').textContent=err.message+(ctx.uncertain?' Reabra a lista antes de repetir.':'');}}finally{$('func48Campos').disabled=false;$('func48Salvar').disabled=!!ctx.uncertain;setBusy(false);}if(ok&&active===token)await func48Open();});
async function carregarPerfisConta48(ctx){conta48Modelos=[];const sel=$('conta46Perfil');sel.replaceChildren(new Option('Sem permissões operacionais',''));const active=token;setBusy(true);try{const data=await modelFetch();if(token!==active||conta46Ctx!==ctx)return;conta48Modelos=data.modelos.filter(x=>x.ativo&&x.acoes.every(acGrant54));for(const x of conta48Modelos)sel.add(new Option(x.nome,x.id));renderContaAcoesDev7();}catch(e){if(token===active&&conta46Ctx===ctx)$('conta46Msg').textContent='Não foi possível carregar os perfis. O acesso sem permissões operacionais permanece disponível.';}finally{setBusy(false);}}
$('tabMinhas48').addEventListener('click',()=>{if(busy||!token||!minDisponivel48)return;setModule('min');minMode=true;$('painelMinhas').hidden=false;const d=new Date(),end=new Date(d.getFullYear(),d.getMonth(),0),start=new Date(end.getFullYear(),end.getMonth(),1),iso=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;minQuery({p_inicio:iso(start),p_fim:iso(end),p_limite:10},[null]);});


// 51: explicit employee scopes, account-free registration and first access.
function escopo51Ids(prefix){return prefix==='conta'?['conta46Loja','conta50Lojas','conta50Todas']:['func50Loja','func50Lojas','func50Todas'];}
function escopo51Montar(prefix,ids){const [p,g,t]=escopo51Ids(prefix),sel=$(p),grid=$(g),all=$(t);sel.replaceChildren(new Option('Selecione',''));grid.replaceChildren();all.checked=false;for(const loja of acData?.lojas||[]){sel.add(new Option(loja.rotulo,loja.id));const l=document.createElement('label'),c=document.createElement('input');l.className='acCheck';c.type='checkbox';c.value=loja.id;c.checked=ids.includes(loja.id);l.append(c,document.createTextNode(loja.rotulo));grid.append(l);}sel.value=ids[0]||'';escopo51Sincronizar(prefix);}
function escopo51Sincronizar(prefix){const [p,g,t]=escopo51Ids(prefix),checks=[...$(g).querySelectorAll('input')];for(const c of checks){if(c.value===$(p).value)c.checked=true;c.disabled=c.value===$(p).value;}const n=checks.filter(c=>c.checked).length;$(t).checked=checks.length>0&&n===checks.length;$(t).indeterminate=n>0&&n<checks.length;if(prefix==='func')$('funcCentralFuncResumo').textContent=`${n} de ${checks.length} lojas vinculadas profissionalmente`;}
function escopo51Valores(prefix){const [p,g,t]=escopo51Ids(prefix),principal=$(p).value;if(!principal)return[];return [principal,...Array.from($(g).querySelectorAll('input:checked')).map(c=>c.value).filter(x=>x!==principal)];}
for(const prefix of ['conta','func']){const [p,g,t]=escopo51Ids(prefix);$(p).addEventListener('change',()=>escopo51Sincronizar(prefix));$(t).addEventListener('change',()=>{const all=$(t).checked;for(const c of $(g).querySelectorAll('input'))c.checked=all||c.value===$(p).value;escopo51Sincronizar(prefix);});$(g).addEventListener('change',()=>escopo51Sincronizar(prefix));}
function contaTipo51(){const tipo=$('conta50Tipo').value;$('conta50Operacional').hidden=tipo!=='operacional';$('conta46Login').required=tipo==='operacional'&&!conta46Ctx?.row;const pode=acRoot54()||temAcao('alterar_tarifas');$('conta50M').disabled=!pode;$('conta50A').disabled=!pode;$('conta48Motorista').disabled=!pode||!$('conta50M').checked;$('conta48Ajudante').disabled=!pode||!$('conta50A').checked;}
for(const id of ['conta50Tipo','conta50M','conta50A'])$(id).addEventListener('change',contaTipo51);
// Recuperação de conta operacional ativa, separada da ativação inicial.
let recuperar819Ctx=null;
async function chamadaRecuperacao819(op,dados,jwt=''){
 const headers={'apikey':EDGE_PUBLIC_KEY,'Content-Type':'application/json'};
 if(jwt)headers.Authorization='Bearer '+jwt;
 const nomes={emitir:'emitirLinkRecuperacaoNativo819',solicitar:'solicitarRedefinicaoDev819',listar:'listarRedefinicoesDev819',encerrar:'encerrarRedefinicaoDev819'};
 if(!Object.hasOwn(nomes,op))throw Error('Operação inválida.');
 let resp;
 try{resp=await fetch(BASE+'/functions/v1/bigmais-recuperacao',{method:'POST',headers,body:JSON.stringify({op:nomes[op],dados}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(60000)});}
 catch{throw Error('Não foi possível comunicar com o servidor. Confira o resultado antes de repetir.');}
 const r=await resp.json().catch(()=>null);
 if(!resp.ok||!r||typeof r.ok!=='boolean')throw Error(r?.mensagem||'Recuperação indisponível ou não confirmada. Procure o responsável pelo cadastro.');
 if(!r.ok)throw Error(r.mensagem||'Operação não confirmada.');
 return r;
}
// Fila de recuperação: solicitação pública de resposta neutra; gestão autorizada.
function fecharSolicitar819(){
 if($('solicitar819Dialog').open)$('solicitar819Dialog').close();
 $('solicitar819Form').reset();$('solicitar819Msg').textContent='';
}
function abrirSolicitar819(){
 if(busy)return;
 fecharSolicitar819();$('solicitar819Login').value=$('email').value;
 $('solicitar819Dialog').showModal();
}
$('solicitar819Cancelar').addEventListener('click',()=>{if(!busy)fecharSolicitar819()});
$('solicitar819Dialog').addEventListener('cancel',e=>{e.preventDefault();if(!busy)fecharSolicitar819()});

$('solicitar819Form').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;
 const login=$('solicitar819Login').value.trim().toLowerCase();
 if(!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(login)){$('solicitar819Msg').textContent='Confira o usuário ou chapa.';return;}
 setBusy(true);
 for(const id of ['solicitar819Enviar','solicitar819Cancelar'])$(id).disabled=true;
 $('solicitar819Msg').textContent='Enviando...';
 try{await chamadaRecuperacao819('solicitar',{login});$('solicitar819Msg').textContent='Se a conta estiver elegível, o pedido poderá ser registrado. Confirme sua identidade com o administrador por um canal conhecido.';}
 catch(e){$('solicitar819Msg').textContent='Não foi possível confirmar o envio. Procure o administrador.';}
 finally{for(const id of ['solicitar819Enviar','solicitar819Cancelar'])$(id).disabled=false;setBusy(false);}
});
function limparFila819(){$('filaReset819Linhas').replaceChildren();$('filaReset819Msg').textContent='';$('filaReset819').hidden=true;}
function syncFila819(){
 const ok=acCan54('redefinir_senhas');
 if(!ok){limparFila819();}
 $('filaReset819').hidden=!ok;$('filaReset819Atualizar').disabled=busy||!ok;
 for(const b of $('filaReset819Linhas').querySelectorAll('button'))b.disabled=busy||!ok||b.dataset.bloqueado==='true';
}
function renderFila819(rows){
 const frag=document.createDocumentFragment();
 for(const item of rows){
  const tr=document.createElement('tr'),r=acData?.contas.find(x=>x.auth_id===item.auth_id);
  const data=new Date(item.solicitado_em);
  for(const value of [item.login||'—',item.nome||'—',item.loja||'—',Number.isFinite(data.getTime())?data.toLocaleString('pt-BR'):'—']){
   const td=document.createElement('td');td.textContent=value;tr.append(td);
  }
  const td=document.createElement('td');
  const pode=!!r&&r.ativo&&r.perfil!=='admin'&&acTarget54(r)&&r.revisao===item.revisao;
  for(const [rotulo,acao,permitido] of [['Gerar link',()=>abrirRecuperacao819(r),pode],['Atendida',()=>encerrarFila819(item.id,'Atendida'),true],['Recusar',()=>encerrarFila819(item.id,'Recusada'),true]]){
   const b=document.createElement('button');b.type='button';b.className='sec';b.textContent=rotulo;b.dataset.bloqueado=String(!permitido);b.disabled=!permitido;b.addEventListener('click',acao);td.append(b);
  }
  tr.append(td);frag.append(tr);
 }
 $('filaReset819Linhas').replaceChildren(frag);
 $('filaReset819Msg').textContent=rows.length?rows.length+' pedido(s) pendente(s)'+(rows.length===100?' — limite de exibição.':''):'Nenhuma solicitação pendente.';
 syncFila819();
}
async function carregarFila819(refresh=false){
 if(busy||!acCan54('redefinir_senhas'))return;
 const active=token;setBusy(true);$('filaReset819Msg').textContent='Consultando pedidos...';if(refresh!==true)$('filaReset819Linhas').replaceChildren();
 try{
  const r=await chamadaRecuperacao819('listar',{},active);
  if(token!==active||!acCan54('redefinir_senhas'))return;
  if(!Array.isArray(r.solicitacoes)||r.solicitacoes.length>100||r.solicitacoes.some(x=>!x||typeof x.id!=='string'||!/^reset-dev819-[0-9a-f-]{36}$/.test(x.id)||typeof x.auth_id!=='string'))throw Error('Resposta inválida.');
  renderFila819(r.solicitacoes);return true;
 }catch(e){if(token===active){if(e.status===401||e.status===403||e.code==='42501')limparFila819();$('filaReset819Msg').textContent='Não foi possível consultar os pedidos. Atualize para tentar novamente.';}return false;}
 finally{setBusy(false);}
}
async function encerrarFila819(id,status){
 if(busy||!acCan54('redefinir_senhas')||!confirm(status==='Atendida'?'Marcar este pedido como atendido?':'Recusar este pedido?'))return;
 const active=token;setBusy(true);
 try{await chamadaRecuperacao819('encerrar',{id,status},active);}
 catch(e){if(token===active)$('filaReset819Msg').textContent='Encerramento não confirmado. Confira a fila antes de repetir.';return;}
 finally{setBusy(false);}
 if(token===active)await carregarFila819();
}
$('filaReset819Atualizar').addEventListener('click',()=>carregarFila819(true));
function fecharRecuperacao819(){
 recuperar819Ctx=null;
 if($('recuperar819Dialog').open)$('recuperar819Dialog').close();
 $('recuperar819Alvo').textContent='';$('recuperar819Msg').textContent='';$('recuperar819Link').value='';$('recuperar819LinkArea').hidden=true;
}
function abrirRecuperacao819(r){
 if(busy||!acCan54('redefinir_senhas')||!acTarget54(r)||!r.ativo||r.perfil==='admin')return;
 fecharRecuperacao819();recuperar819Ctx=r;
 $('recuperar819Alvo').textContent=r.nome+' · '+(r.login||loginRotuloExp(r.email));
 $('recuperar819Gerar').disabled=false;$('recuperar819Cancelar').disabled=false;
 $('recuperar819Dialog').showModal();
}
$('recuperar819Cancelar').addEventListener('click',()=>{if(!busy)fecharRecuperacao819()});
$('recuperar819Dialog').addEventListener('cancel',e=>{e.preventDefault();if(!busy)fecharRecuperacao819()});
function protegerLink609(link,callback){
 const tokenHash=link.searchParams.get('token')||'';
 if(!/^[A-Za-z0-9_-]{16,512}$/.test(tokenHash))throw Error('Link de recuperação inválido. Solicite um novo link.');
 const destino=new URL(callback);destino.searchParams.set('v','v6.0.10');destino.hash='bigmais_recovery='+encodeURIComponent(tokenHash);return destino.href;
}
$('recuperar819Gerar').addEventListener('click',async()=>{
 const r=recuperar819Ctx;
 if(busy||!r||!acCan54('redefinir_senhas')||!acTarget54(r)||!r.ativo||r.perfil==='admin')return;
 const active=token;setBusy(true);$('recuperar819Gerar').disabled=true;$('recuperar819Cancelar').disabled=true;
 $('recuperar819Msg').textContent='Gerando link...';$('recuperar819LinkArea').hidden=true;$('recuperar819Link').value='';
 try{
  const res=await chamadaRecuperacao819('emitir',{auth_id:r.auth_id,revisao:r.revisao},active);
  if(token!==active||recuperar819Ctx!==r)return;
  let link;try{link=new URL(res.link)}catch{throw Error('Link não confirmado. Atualize a lista antes de repetir.');}
  if(link.origin!==new URL(BASE).origin||link.pathname!=='/auth/v1/verify'||link.searchParams.get('type')!=='recovery'||link.searchParams.get('redirect_to')!==new URL('./recuperar-senha.html',location.href).href||!link.searchParams.get('token')||link.username||link.password||link.hash)throw Error('Link não confirmado. Atualize a lista antes de repetir.');
  $('recuperar819Link').value=protegerLink609(link,new URL('./recuperar-senha.html',location.href).href);$('recuperar819LinkArea').hidden=false;$('recuperar819Msg').textContent='Link protegido gerado. Envie ao funcionário em conversa privada; ele deve clicar em Continuar para cadastrar a senha.';
 }catch(e){if(token===active&&recuperar819Ctx===r)$('recuperar819Msg').textContent=e.message;}
 finally{$('recuperar819Gerar').disabled=false;$('recuperar819Cancelar').disabled=false;setBusy(false);}
});
$('recuperar819Copiar').addEventListener('click',async()=>{if(busy||!recuperar819Ctx||!acCan54('redefinir_senhas')||!$('recuperar819Link').value)return;try{await navigator.clipboard.writeText($('recuperar819Link').value);if(recuperar819Ctx)$('recuperar819Msg').textContent='Link copiado. Envie somente ao funcionário.';}catch{$('recuperar819Link').select();$('recuperar819Msg').textContent='Não foi possível copiar automaticamente. Selecione e copie o link.';}});
function fecharCodigo51(){if($('codigo51').open)$('codigo51').close();$('codigo51Valor').value='';$('codigo51Login').textContent='';$('codigo51StatusDev7').textContent='';}
function mostrarCodigo51(login,codigo){if(!/^[a-f0-9]{32}$/.test(codigo||''))return;$('codigo51Login').textContent='Usuário ou chapa: '+(login||'Consulte o cadastro');$('codigo51Valor').value=codigo;$('codigo51StatusDev7').textContent='';$('codigo51Copiar').textContent='Copiar código';$('codigo51').showModal();}
$('codigo51Fechar').addEventListener('click',fecharCodigo51);$('codigo51').addEventListener('cancel',e=>{e.preventDefault();fecharCodigo51();});$('codigo51Copiar').addEventListener('click',copiarCodigoDev7);
async function reemitir51(a){if(busy||!acCan54('redefinir_senhas')||!acFuncionario54(a)||!a.ativacao_pendente||!confirm('Invalidar o código anterior e gerar outro?'))return;const active=token;setBusy(true);try{const r=await callConta46('reemitirAtivacaoExperimental',{token:active,auth_id:a.auth_id});if(active!==token)return;if(!r?.ok)throw Error(r?.mensagem||'Reemissão não confirmada.');/* lista funcional permanece na administração */mostrarCodigo51(a.login,r.codigo);}catch(e){if(active===token)$('func48Msg').textContent=e.message;}finally{setBusy(false);}}
function fecharAtivacao51(){if($('ativar51').open)$('ativar51').close();$('ativar51Form').reset();$('ativar51Msg').textContent='';}
$('primeiro51').addEventListener('click',()=>{if(busy)return;fecharAtivacao51();$('ativar51Login').value=$('email').value;$('ativar51').showModal();});$('ativar51Cancelar').addEventListener('click',()=>{if(!busy)fecharAtivacao51();});$('ativar51').addEventListener('cancel',e=>{e.preventDefault();if(!busy)fecharAtivacao51();});
$('ativar51Form').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const login=$('ativar51Login').value.trim().toLowerCase(),codigo=$('ativar51Codigo').value.trim().toLowerCase();if(!/^[a-f0-9]{32}$/.test(codigo)){$('ativar51Msg').textContent='Confira o código de primeiro acesso.';return;}const callback=new URL('./recuperar-senha.html',location.href).href;if(!['https://bigmaisemcasa.github.io/portal-bigmaisemcasa/recuperar-senha.html','https://paixa-o.github.io/portal-bigmaisemcasa/recuperar-senha.html','http://127.0.0.1:8765/recuperar-senha.html'].includes(callback)){$('ativar51Msg').textContent='Primeiro acesso disponível no endereço oficial ou na homologação local autorizada.';return;}setBusy(true);$('ativar51Salvar').disabled=true;try{const r=await callConta46('ativarFuncionarioExperimental',{login,codigo});if(!r?.ok||typeof r.link!=='string')throw Error(r?.mensagem||'Ativação não confirmada.');const link=new URL(r.link);if(link.origin!==new URL(BASE).origin||link.pathname!=='/auth/v1/verify'||link.searchParams.get('type')!=='recovery'||link.searchParams.get('redirect_to')!==callback||!link.searchParams.get('token')||link.username||link.password||link.hash)throw Error('Link de primeiro acesso não confirmado. Procure o responsável.');const protegido=protegerLink609(link,callback);fecharAtivacao51();location.replace(protegido);}catch(err){$('ativar51Msg').textContent=err.message;}finally{$('ativar51Salvar').disabled=false;setBusy(false);}});
$('minAtalho51').addEventListener('click',()=>{if(!busy)location.href='./entregas/motorista/index.html';});
function minPeriodo51(){const d=new Date(),ini=new Date(d.getFullYear(),d.getMonth(),1),fim=new Date(d.getFullYear(),d.getMonth()+1,0),iso=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;return {p_inicio:iso(ini),p_fim:iso(fim),p_limite:10};}


// 53: operacoes e documentos. Toda autorizacao efetiva e validada no SQL 52.

function clearDoc53(){limparImpressaoDev8(false);doc53Ctx=null;const dlg=$('doc53');if(dlg.open)dlg.close();delete dlg.dataset.acao;$('doc53Fechar').parentElement.hidden=false;$('doc53FecharConfDev814').hidden=true;$('doc53Conteudo').replaceChildren();$('print53').replaceChildren();$('print53').hidden=true;document.body.classList.remove('print53Ativo');$('doc53Form').reset();$('doc53Form').hidden=true;$('doc53Msg').textContent='';$('doc53Imprimir').hidden=true;}
function syncDoc53(){syncRelDev2();syncPdfDev8();const b=$('relatorio53');b.hidden=!temAcao('emitir_relatorios')||!temAcao('consultar_entregas');b.disabled=busy||!entFilters||entAcesso!==true;for(const x of document.querySelectorAll('.acao53'))x.disabled=busy;$('doc53Fechar').disabled=busy;$('doc53FecharConfDev814').disabled=busy;$('doc53Campos').disabled=busy||!doc53Ctx?.ready;$('doc53Salvar').disabled=busy||!doc53Ctx?.ready||!$('doc53Aceite').checked;$('doc53Imprimir').disabled=busy;}
function appendActions53(td,r){const add=(name,action)=>{const b=document.createElement('button');b.type='button';b.className='sec acao53';b.textContent=name;b.disabled=busy;b.onclick=()=>openDoc53(r,action);td.append(b);};if(!podeLoja('consultar',r.loja))return;const dev=['DEV','TRC'].includes(r.tipo);if(dev&&(r.tipo!=='DEV'||r.dev_vinculada===false)&&r.status==='Em andamento'&&podeLoja('concluir_dev_trc',r.loja))add('Concluir','Concluída');if((r.tipo!=='DEV'||r.dev_vinculada===false)&&(r.status==='Em andamento'||r.tipo==='EST'&&r.status==='Aguardando Financeiro'&&podeLoja('cancelar_estorno_financeiro',r.loja))&&podeLoja('cancelar_solicitacoes',r.loja))add('Cancelar','Cancelada');if((r.tipo!=='DEV'||r.dev_vinculada===false)&&(r.status==='Cancelada'&&!r.estorno_historico||dev&&r.status==='Concluída')&&podeLoja('reabrir_solicitacoes',r.loja))add('Reabrir','Em andamento');if((dev&&['Em andamento','Concluída'].includes(r.status))||r.tipo==='EST')add(dev?'Canhoto':'Registro de estorno','documento');}
const renderer53=(()=>{const portalDocumentosLiberados=()=>true;
// Canhoto em duas vias, composto localmente a partir do registro validado pelo servidor.
const devCanhotoAviso='PORTAL BIGMAIS EM CASA — CONFERIR NO RECEBIMENTO';
const comprovanteEnsaio=()=>portalComunicacaoEmEnsaio();
const avisoEnsaioComprovante='VALIDAÇÃO — CÓPIA DE ENSAIO — SEM VALIDADE OPERACIONAL';
function devCanhotoMontar(o){
  if(!o||!['DEV','TRC'].includes(o.tipo)||!['Em andamento','Concluída'].includes(o.status)||!(o.canhotoLiberado===true||o.canhotoLiberado===undefined&&portalDocumentosLiberados(o))||!/^\d{1,20}$/.test(o.numeroPedido||'')||typeof o.entregueEmLoja!=='boolean'||!o.cliente?.nome )return null;
  if(!Array.isArray(o.produtos)||typeof o.compraInteira!=='boolean'||(!o.compraInteira&&!o.produtos.length)||o.produtos.length>20)return null;
  const normalizados=o.produtos.map(p=>{if(!p||!['string','number'].includes(typeof p.sku)||!String(p.sku).trim()||typeof p.descricao!=='string'||!p.descricao.trim())return null;const u=String(p.unidade).trim().toLowerCase(),unidade=u==='kg'?'Kg':u==='un'?'Un':null;const q=String(p.quantidade??'').trim();if(!unidade||!/^\d{1,6}(?:[,.]\d{1,3})?$/.test(q))return null;const n=Number(q.replace(',','.'));if(n<=0||unidade==='Un'&&!Number.isInteger(n))return null;return {...p,sku:String(p.sku),unidade,quantidade:unidade==='Kg'?n.toFixed(3).replace('.',','):String(n)};});
  if(normalizados.some(p=>!p))return null;o={...o,produtos:normalizados};
  const loja=o.entregueEmLoja===true,troca=o.tipo==='TRC',acao=troca?'troca':'devolução',texto=v=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim()||'—';
  const produtos=o.produtos.map(p=>({sku:texto(p.sku),ean:texto(p.ean),descricao:texto(p.descricao),quantidade:texto(p.quantidade)+' '+p.unidade}));
  const dados=[['Protocolo',texto(o.protocolo)],['Pedido',texto(o.numeroPedido)],['Loja',texto(o.loja)+(o.lojaCnpj?' · CNPJ '+portalFormatarDocumento(o.lojaCnpj):'')],['Data da solicitação',texto(o.dataSolicitacao)],['Status',o.status],['Atendente',texto(o.solicitante)],...(o.tipo==='DEV'&&o.nfPedido?[['NF do pedido',texto(o.nfPedido)]]:[]),...(o.tipo==='DEV'&&o.sequenciaCliente?[['SEQ do cliente',texto(o.sequenciaCliente)]]:[])];
  const cliente=texto(o.cliente.nome)+' | '+portalTipoDocumento(o.cliente.cpf)+': '+texto(portalFormatarDocumento(o.cliente.cpf))+' | Telefone: '+texto(telefoneDev7(o.cliente.telefone));
  const endereco=loja?'ENTREGUE EM LOJA':['rua','numero','bairro','cidade','estado','cep','complemento'].map(k=>texto(o.endereco?.[k])).join(' — ');
  const observacao=texto(o.observacao);
  const titulo=troca?'CANHOTO DE TROCA':loja?'COMPROVANTE DE DEVOLUÇÃO EM LOJA':'CANHOTO DE RECOLHIMENTO';
  return {dados,cliente,endereco,loja,motivo:texto(o.motivo),observacao,produtos,compraInteira:o.compraInteira,concluida:o.status==='Concluída',acao,
    dataOperacao:loja?(troca?'Data/Hora da Troca':'Data/Hora da Entrega'):'Data/Hora da Coleta',
    assinaturas:['Assinatura do Cliente / Responsável','Nome Legível / Doc. (RG ou CPF)',loja?'Assinatura do Atendente / Loja':'Assinatura do Motorista'],
    vias:[{rotulo:loja?'1ª VIA — EMPRESA / LOJA':'1ª VIA — EMPRESA / MOTORISTA',titulo,termo:loja?`Declaração de ${acao} presencial dos itens na unidade Bigmais em Casa.`:`Declaração de ${troca?'troca/recolhimento':'recolhimento para devolução'} pelo motorista do Bigmais em Casa.`},{rotulo:`2ª VIA — CLIENTE (COMPROVANTE DE ${acao.toUpperCase()})`,titulo:troca?'COMPROVANTE DE TROCA':loja?'COMPROVANTE DE DEVOLUÇÃO':'COMPROVANTE DE RECOLHIMENTO',termo:`Comprovante do cliente referente aos itens ${troca?'trocados':loja?'entregues para devolução':'recolhidos para devolução'} ao Bigmais em Casa.`}]};
}
function devCanhotoRenderizar(doc,m){
  const el=(tag,txt,cls)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
  const grupos=[];for(let i=0;i<Math.max(1,m.produtos.length);i+=5)grupos.push(m.produtos.slice(i,i+5));
  return grupos.map((grupo,i)=>{
    const folha=el('div',undefined,'canhoto-folha-dev');
    for(const v of m.vias){
    const via=el('article',undefined,'canhoto-via-dev '+(v===m.vias[0]?'canhoto-primeira-dev':'canhoto-segunda-dev')),cab=el('div',undefined,'canhoto-cab-dev');
    cab.append(el('div',v.rotulo+(grupos.length>1?' — Folha '+(i+1)+' de '+grupos.length:''),'canhoto-rotulo-dev'),el('h3','BIGMAIS EM CASA — '+v.titulo),el('p',devCanhotoAviso,'canhoto-aviso-dev'));
    if(comprovanteEnsaio())cab.append(el('p',avisoEnsaioComprovante,'canhoto-ensaio-rc2'));
    via.append(cab);const dados=el('div',undefined,'canhoto-dados-dev');for(const [k,x] of m.dados)dados.append(el('div',k+': '+x));via.append(dados);
    const bloco=(t,s)=>{const b=el('div',undefined,'canhoto-bloco-dev');b.append(el('h4',t),el('p',s));return b;};
    via.append(bloco('Dados do cliente',m.cliente),bloco(m.loja?'Modalidade de entrega e motivo':'Endereço de coleta e motivo',m.endereco+' | Motivo: '+m.motivo+' | Obs.: '+m.observacao));
    if(m.compraInteira)via.append(bloco(m.acao.toUpperCase()+' TOTAL — COMPRA INTEIRA',m.produtos.length?'Itens discriminados na conferência gravada.':'Conferir volumes e itens conforme cupom/nota do pedido.'));
    if(grupo.length){const table=el('table',undefined,'canhoto-tabela-dev'),head=el('thead'),tr=el('tr');for(const t of ['OK','SKU','EAN','Descrição do produto',m.concluida?'Qtd. gravada':'Qtd. solic.','Qtd. conf.'])tr.append(el('th',t));head.append(tr);table.append(head);const body=el('tbody');for(const p of grupo){const r=el('tr');for(const t of ['☐',p.sku,p.ean,p.descricao,p.quantidade,''])r.append(el('td',t));body.append(r);}table.append(body);via.append(table);}
    if(grupos.length>1)via.className+=' canhoto-multiplo-dev';
    via.append(el('p',v.termo+(comprovanteEnsaio()?' Apenas demonstração, sem confirmação real de recebimento.':''),'canhoto-termo-dev'),el('p',m.dataOperacao+': ____/____/20____ às ____:____.','canhoto-data-dev'));
    const ass=el('div',undefined,'canhoto-assinaturas-dev');for(const t of m.assinaturas)ass.append(el('div',t));via.append(ass,el('p','Confira os dados antes de assinar','canhoto-aviso-dev'));folha.append(via);
    }
    return folha;
  });
}

// Comprovante documental, sem inferir que houve pagamento. Dados inseridos exclusivamente por textContent.
function renderComprovanteEstorno(doc,o){
 const el=(tag,t,cls)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(t!==undefined)e.textContent=t;return e;};
 const texto=v=>v===undefined||v===null||String(v).trim()===''?'Não informado':String(v);
 const folha=el('article',undefined,'estorno-impresso-rc2');
 folha.append(el('p','BIGMAIS EM CASA','estorno-marca-rc2'),el('h3','COMPROVANTE DE ESTORNO'),el('p','Registro da solicitação — não comprova pagamento ou crédito bancário.','estorno-nota-rc2'));
 if(comprovanteEnsaio())folha.append(el('p',avisoEnsaioComprovante,'canhoto-ensaio-rc2'));
 const bloco=(titulo,campos)=>{const b=el('section',undefined,'estorno-bloco-rc2'),d=el('dl');b.append(el('h4',titulo));for(const [k,v] of campos){const cel=el('div');cel.append(el('dt',k),el('dd',texto(v)));d.append(cel);}b.append(d);return b;};
 folha.append(bloco('Identificação',[['Protocolo',o.protocolo],['Status registrado',o.status],['Data da solicitação',o.dataSolicitacao],['Loja',o.loja],...(o.lojaCnpj?[['CNPJ da loja',portalFormatarDocumento(o.lojaCnpj)]]:[]),['Pedido',o.numeroPedido],['Devolução vinculada',o.protocoloDevolucao],['Solicitante',o.solicitante]]),bloco('Cliente e dados fiscais',[['Cliente',o.cliente?.nome],[portalTipoDocumento(o.cliente?.cpf),portalFormatarDocumento(o.cliente?.cpf)],['Telefone',telefoneDev7(o.cliente?.telefone)],['NF pedido',o.nfPedido],['NF devolução',o.nfDevolucao],['Sequência cliente',o.sequenciaCliente]]),bloco('Dados financeiros',[['Forma de pagamento',o.formaPagamento],['Valor do pedido',o.valorPedido],['Valor devolvido',o.valorDevolvido],['Valor do estorno',o.valorEstorno]]),bloco('Motivo e observações',[['Motivo',o.motivo],['Observação',o.observacao],...(o.motivoCancelamento?[['Motivo do cancelamento',o.motivoCancelamento]]:[])]));
 const ass=el('div',undefined,'estorno-assinatura-rc2');ass.append(el('span','Responsável pela conferência'),el('span','Data: ____/____/________'));folha.append(ass);return folha;
}

return {canhoto:devCanhotoMontar,render:devCanhotoRenderizar,estorno:renderComprovanteEstorno};})();
function doc53Text(tag,t,parent){const e=document.createElement(tag);e.textContent=String(t??'—');parent.append(e);return e;}
async function openDoc53(r,action){if(busy||!token)return;clearDoc53();const active=token;const ctx={r,action,ready:false};doc53Ctx=ctx;$('doc53').dataset.acao=action==='Concluída'?'conferencia':'outra';$('doc53FecharConfDev814').hidden=action!=='Concluída';$('doc53Fechar').parentElement.hidden=false;$('doc53Salvar').textContent=action==='Concluída'?'Concluir solicitação':'Confirmar operação';$('doc53AceiteTextoDev814').textContent=action==='Concluída'?'Confirmo que os produtos e as quantidades foram conferidos.':'Confirmo os dados e a alteração de status.';$('doc53Titulo').textContent=action==='documento'?'Documento da solicitação':action==='Concluída'?'Conferir produtos e concluir':action==='Cancelada'?'Cancelar solicitação':'Reabrir solicitação';$('doc53').showModal();$('doc53Msg').textContent='Consultando...';setBusy(true);try{const {data:d}=await post('/rest/v1/rpc/bigmais_exp_documento52',{p_protocolo:r.protocolo},true);if(active!==token||ctx!==doc53Ctx)return;if(!d||d.protocolo!==r.protocolo||d.tipo!==r.tipo||d.loja!==r.loja||d.status!==r.status||!/^[a-f0-9]{32}$/.test(d.revisao||''))throw Error('Registro alterado ou resposta inválida. Atualize a lista.');ctx.d=d;const el=$('doc53Conteudo');if(action==='documento'){if(d.tipo==='EST'){el.append(renderer53.estorno(document,d));}else{const m=renderer53.canhoto({...d,canhotoLiberado:true});if(!m)throw Error('Dados insuficientes para gerar canhoto. Confira a solicitação.');el.append(...renderer53.render(document,m));}$('doc53Imprimir').hidden=false;}else{if(action==='Concluída'){if(!Array.isArray(d.produtos)||d.produtos.length>20||typeof d.compraInteira!=='boolean'||d.produtos.some(x=>!x||typeof x.sku!=='string'||typeof x.quantidade!=='string'))throw Error('Dados de conferência inválidos. Atualize a lista.');const info=document.createElement('div');info.className='confIdentDev814';for(const [k,v] of [['Protocolo',d.protocolo],['Loja',d.loja],['Pedido','#'+d.numeroPedido],['Cliente',d.cliente?.nome||'—']]){const box=document.createElement('div');doc53Text('span',k,box);doc53Text('strong',v,box);info.append(box);}el.append(info);$('conf_compraNota').textContent=d.compraInteira?'Compra inteira: a discriminação dos produtos recebidos é opcional.':'Confira os produtos recebidos. Ajuste as quantidades, adicione ou remova itens se necessário.';catResetConfDev814.seed(d.produtos);}else{doc53Text('p',d.protocolo+' · '+d.loja+' · '+d.status,el);doc53Text('p','Pedido #'+d.numeroPedido+' · '+(d.cliente?.nome||''),el);if(Array.isArray(d.produtos)&&d.produtos.length){const ul=document.createElement('ul');for(const item of d.produtos)doc53Text('li',item.sku+' · '+item.descricao+' · '+item.quantidade+' '+item.unidade,ul);el.append(ul);}}$('doc53Conferencia').hidden=action!=='Concluída';$('doc53MotivoWrap').hidden=action!=='Cancelada';$('doc53Form').hidden=false;ctx.ready=true;$('doc53Fechar').parentElement.hidden=action==='Concluída';}$('doc53Msg').textContent='';}catch(e){if(active===token&&ctx===doc53Ctx)$('doc53Msg').textContent=e.message;}finally{setBusy(false);}}
$('doc53Aceite').onchange=syncDoc53;$('doc53Fechar').onclick=$('doc53FecharConfDev814').onclick=()=>{if(!busy)clearDoc53();};$('doc53').addEventListener('cancel',e=>{e.preventDefault();if(!busy)clearDoc53();});
$('doc53Form').addEventListener('submit',async e=>{e.preventDefault();const ctx=doc53Ctx,active=token;if(busy||!ctx?.ready||!$('doc53Aceite').checked||!active)return;let itens=null,motivo=null;try{if(ctx.action==='Cancelada'){motivo=$('doc53Motivo').value.trim();if(!motivo)throw Error('Informe o motivo do cancelamento.');}if(ctx.action==='Concluída'){itens=catResetConfDev814.payload();if(itens.length>20||!itens.length&&!ctx.d.compraInteira)throw Error('Confira a quantidade de itens.');}}catch(err){$('doc53Msg').textContent=err.message;return;}ctx.ready=false;setBusy(true);try{const {data}=await post('/rest/v1/rpc/bigmais_exp_status52',{p_protocolo:ctx.r.protocolo,p_revisao:ctx.d.revisao,p_novo:ctx.action,p_motivo:motivo,p_itens:itens},true);if(active!==token||ctx!==doc53Ctx)return;if(data?.sucesso!==true||data.status!==ctx.action)throw Error('Resultado não confirmado.');clearDoc53();await page(filters,[null]);msg('Status atualizado.');}catch(err){if(active===token&&ctx===doc53Ctx)$('doc53Msg').textContent=({'42501':'Operação não autorizada.','23514':'Transição bloqueada ou devolução vinculada a estorno.','23505':'Já existe estorno ativo.','23503':'Devolução vinculada inválida.','40001':'Registro alterado por outra operação.','22023':'Confira os dados informados.'})[err.code]||'Resultado não confirmado. Feche e consulte antes de repetir.';}finally{setBusy(false);}});
$('doc53Imprimir').onclick=imprimirDocDev8;
$('relatorio53').onclick=()=>{if(busy||!token)return;try{resolveHistDev2();geraPdfDev2(entReadFilters());}catch(e){entMsg(e.message,true);}};

function renderHome54(){const root=$('homeCards54');root.replaceChildren();$('homeUsuario54').textContent=email?`Usuário: ${email}`:'';const cards=[['tabSolicitacoes','DEV / TRC / EST','Devoluções, trocas e estornos',temAcao('consultar')],['tabEntregas','Entregas','Lançamento e acompanhamento de entregas',temAcao('consultar_entregas')],['tabMinhas48','Minhas entregas','Consulta individual das suas comissões',minDisponivel48],['tabAcessos','Usuários (Admin)','Funcionários, acessos, lojas e perfis',acAdmin()||cadAdmin()]];for(const [id,t,d,ok] of cards){if(!ok)continue;const b=document.createElement('button');b.type='button';b.className='card-modulo';if(id==='tabAcessos')b.dataset.adminDev3='true';b.disabled=busy;const s=document.createElement('strong'),p=document.createElement('small');s.textContent=t;p.textContent=d;b.append(s,p);b.addEventListener('click',()=>$(id).click());root.append(b);}const a=document.createElement('a');a.className='card-modulo';a.href=document.querySelector('nav.modulos a.link51').href;const s=document.createElement('strong'),p=document.createElement('small');s.textContent='Cálculo de Horas';p.textContent='Simulação de saída, jornada 07h20 e hora extra';a.append(s,p);root.append(a);}
$('tabHome54').addEventListener('click',()=>{if(token&&!busy){setModule('home');msg();}});

// D3: cálculos locais sobre lançamentos já autorizados. Sem rede, persistência ou recálculo de tarifa.
const devRelatorios = (() => {
 const normalizar = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
 const dataBR = d => d.split('-').reverse().join('/');
 function filtrar(registros, f={}, historico=false) {
  if(f.inicio&&f.fim&&f.inicio>f.fim) throw Error('Data inicial posterior à final.');
  const busca=normalizar(f.busca);
  return registros.filter(r=>(!f.inicio||r.data>=f.inicio)&&(!f.fim||r.data<=f.fim)&&(!f.loja||r.loja===f.loja)&&(!f.funcao||r.funcao===f.funcao)&&(!f.chapa||(historico?r.entregadorId:r.chapa)===f.chapa)&&(!busca||normalizar(r.nome).includes(busca)||normalizar(r.chapa).includes(busca))).sort((a,b)=>(f.ordem==='ASC'?1:-1)*a.data.localeCompare(b.data)||a.nome.localeCompare(b.nome,'pt-BR')||a.id.localeCompare(b.id));
 }
 function centavos(v){const n=Math.round(v*100);if(typeof v!=='number'||!Number.isSafeInteger(n)||n<0||Math.abs(v*100-n)>1e-6)throw Error('Comissão inválida.');return n;}
 function soma(a,b){const n=a+b;if(!Number.isSafeInteger(n))throw Error('Total fora do limite.');return n;}
 // A resposta do servidor precisa ser coerente antes de substituir o estado exibido.
 function conferirHistorico(registros,historico=false){
  if(!Array.isArray(registros))throw Error('Histórico indisponível.');
  const ids=new Set();
  for(const r of registros){
   if(!r||typeof r.id!=='string'||!r.id.trim()||ids.has(r.id))throw Error('Identificador de lançamento inválido ou repetido.');
   ids.add(r.id);
   if(typeof r.data!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.data)||!Number.isFinite(Date.parse(r.data))||new Date(r.data).toISOString().slice(0,10)!==r.data)throw Error('Data de lançamento inválida.');
   if(![r.loja,r.nome,historico?r.entregadorId:r.chapa].every(v=>typeof v==='string'&&v.trim())||typeof r.chapa!=='string'||!['Motorista','Ajudante'].includes(r.funcao)||!quantidadeValida(r.quantidade,historico))throw Error('Lançamento incompleto.');
   const esperado=centavos(r.tarifa)*r.quantidade, gravado=centavos(r.comissao);
   if(!Number.isSafeInteger(esperado)||gravado!==esperado)throw Error('Comissão histórica inconsistente.');
  }
  return true;
 }
 function quantidadeValida(n,historico){return typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=Number.MAX_SAFE_INTEGER&&Number.isSafeInteger(n);}
 // Soma decimal sem arredondar a quantidade armazenada; comissão continua em centavos inteiros.
 function somaQuantidade(a,b,historico){if(!historico)return soma(a,b);const partes=n=>{const [m,e='0']=String(n).toLowerCase().split('e'),[i,f='']=m.split('.');return [BigInt(i+f),f.length-Number(e)];};const [x,s]=partes(a),[y,t]=partes(b),k=Math.max(0,s,t);const z=x*10n**BigInt(k-s)+y*10n**BigInt(k-t);const n=Number(z.toString()+'e-'+k);if(!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER)throw Error('Total de quantidade fora do limite.');return n;}
 function resumir(registros,agrupar=true,historico=false){
  const grupos=new Map(),total={registros:0,motoristas:0,ajudantes:0,centavos:0,centavosMotoristas:0,centavosAjudantes:0};
  for(const r of registros){
   if(!['Motorista','Ajudante'].includes(r.funcao)||!quantidadeValida(r.quantidade,historico))throw Error('Lançamento inválido.');
   const c=centavos(r.comissao),motorista=r.funcao==='Motorista',q=motorista?'motoristas':'ajudantes',v=motorista?'centavosMotoristas':'centavosAjudantes';
   total.registros++;total[q]=somaQuantidade(total[q],r.quantidade,historico);total[v]=soma(total[v],c);total.centavos=soma(total.centavos,c);
   // Nome e função históricos podem variar para a mesma chapa; não misturar funções.
   if(!agrupar)continue;
   const chave=JSON.stringify([historico?r.entregadorId:r.chapa,r.nome,r.funcao]);
   if(!grupos.has(chave))grupos.set(chave,{chapa:r.chapa,nome:r.nome,funcao:r.funcao,dias:new Set(),quantidade:0,centavos:0});
   const g=grupos.get(chave);g.dias.add(r.data);g.quantidade=somaQuantidade(g.quantidade,r.quantidade,historico);g.centavos=soma(g.centavos,c);
  }
  return {...total,grupos:[...grupos.values()].map(g=>({...g,dias:g.dias.size})).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')||a.chapa.localeCompare(b.chapa)||a.funcao.localeCompare(b.funcao))};
 }
 function paginar(registros,pagina=1,tamanho=10){if(!Number.isSafeInteger(tamanho)||tamanho<1)throw Error('Tamanho inválido.');const paginas=Math.max(1,Math.ceil(registros.length/tamanho));const atual=Math.max(1,Math.min(paginas,Number.isSafeInteger(pagina)?pagina:1));return {atual,paginas,itens:registros.slice((atual-1)*tamanho,atual*tamanho)};}
 return Object.freeze({filtrar,resumir,paginar,dataBR,conferirHistorico,somaQuantidade,quantidadeValida});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=devRelatorios;

// 10.14C1 — exportação local de comissões, sem rede ou bibliotecas externas.
const devRH=(()=>{
 const aviso='RELATÓRIO DE CONFERÊNCIA — VALIDAR ANTES DO PAGAMENTO';
 const resumoCab=['Competencia','Loja','CHAPA','Nome','Funcao','CPF','Qtd_Entregas','Tarifa_Unitaria','Valor_Comissao','Lancado_Por','Conferencia'];
 const diarioCab=['Data','Loja','CHAPA','Nome','Funcao','Qtd_Entregas','Tarifa_Unitaria','Valor_Comissao','Lancado_Por','Observacao','Conferencia'];
 const dinheiro=n=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const cent=v=>{const n=Math.round(v*100);if(typeof v!=='number'||!Number.isSafeInteger(n)||n<0||Math.abs(v*100-n)>1e-6)throw Error('Valor monetário inválido.');return n;};
 const soma=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error('Total excedido.');return n;};
 const ordem=(a,b)=>a.localeCompare(b,'pt-BR');
 function consolidar(registros,mes,loja='',historico=false){
  const R=typeof devRelatorios!=='undefined'?devRelatorios:typeof require==='function'?require('./relatorios-dev.js'):null;
  if(historico){if(!R)throw Error('Validação indisponível.');R.conferirHistorico(registros,true);}
  const somaQ=(a,b)=>historico?R.somaQuantidade(a,b,true):soma(a,b);
  const aviso=historico?'RELATÓRIO DE CONFERÊNCIA — VALIDAR ANTES DO PAGAMENTO':'RELATÓRIO DE CONFERÊNCIA — VALIDAR ANTES DO PAGAMENTO';
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)||typeof loja!=='string')throw Error('Informe uma competência válida.');
  const itens=registros.filter(r=>r.data.startsWith(mes+'-')&&(!loja||r.loja===loja)).sort((a,b)=>ordem(a.loja,b.loja)||ordem(a.nome,b.nome)||ordem(a.data,b.data)||ordem(a.id,b.id));
  const grupos=new Map(),lojas=new Map(),ids=new Set();let total=0,motoristas=0,ajudantes=0;
  const diario=[diarioCab];
  for(const r of itens){
   if(!historico&&(!/^DEV\d{6}$/.test(r.chapa)||!/^DEV Teste\s+\S/.test(r.nome)||!['Motorista','Ajudante'].includes(r.funcao)||!Number.isSafeInteger(r.quantidade)||r.quantidade<1||typeof r.lancadoPor!=='string'||!r.lancadoPor.trim()||r.observacao!=='Registro fictício de desenvolvimento'||ids.has(r.id)))throw Error('Dados incompletos ou incompatíveis com a exportação. Atualize os lançamentos.');
   ids.add(r.id);const c=cent(r.comissao),t=cent(r.tarifa);if(!historico&&c!==t*r.quantidade)throw Error('Comissão histórica inconsistente.');
   const chave=JSON.stringify([r.loja,historico?r.entregadorId:r.chapa,r.nome,r.funcao]);if(!grupos.has(chave))grupos.set(chave,{r,q:0,c:0,tarifas:new Set(),autores:new Set()});const g=grupos.get(chave);g.q=somaQ(g.q,r.quantidade);g.c=soma(g.c,c);g.tarifas.add(t);g.autores.add(r.lancadoPor);
   if(!lojas.has(r.loja))lojas.set(r.loja,{motoristas:0,ajudantes:0,c:0});const l=lojas.get(r.loja),k=r.funcao==='Motorista'?'motoristas':'ajudantes';l[k]=somaQ(l[k],r.quantidade);l.c=soma(l.c,c);total=soma(total,c);if(k==='motoristas')motoristas=somaQ(motoristas,r.quantidade);else ajudantes=somaQ(ajudantes,r.quantidade);
   diario.push([r.data.split('-').reverse().join('/'),r.loja,r.chapa,r.nome,r.funcao,r.quantidade,t/100,c/100,r.lancadoPor,r.observacao,aviso]);
  }
  const resumo=[resumoCab,...Array.from(grupos.values(),g=>[mes,g.r.loja,g.r.chapa,g.r.nome,g.r.funcao,'',g.q,g.tarifas.size===1?[...g.tarifas][0]/100:'Variável',g.c/100,[...g.autores].sort(ordem).join(', '),aviso]),['TOTAL GERAL',loja||'Todas autorizadas','','','','',null,null,total/100,'Quantidades por função: motoristas '+motoristas+'; ajudantes '+ajudantes,aviso]];
  const assunto='Relatório de Comissão de Entregas - '+(loja||'Todas as lojas autorizadas')+' - Competência '+mes;
  const corpo=['Olá,','','Segue o relatório de comissões de entregas referente à competência '+mes+'.','','Registros consolidados: '+grupos.size,'Quantidade de motoristas: '+motoristas,'Quantidade de ajudantes: '+ajudantes,'Comissão total: '+dinheiro(total/100),'',...Array.from(lojas,([n,l])=>n+': motoristas '+l.motoristas+' | ajudantes '+l.ajudantes+' | '+dinheiro(l.c/100)),'','Atenciosamente,'].join('\n');
  return {resumo,diario,assunto,corpo,total,motoristas,ajudantes,registros:itens.length,grupos:grupos.size};
 }
 // OOXML mínimo: células de texto inline, sem fórmulas, macros, links ou conexões externas.
 const xml=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 function sheet(rows,moedas){return decl+`<worksheet xmlns="${ns}"><cols>${[14,26,14,34,16,16,17,18,22,42,55].map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>`+rows.map((r,i)=>`<row r="${i+1}">`+r.map((v,j)=>{if(v===null)return '';const ref=String.fromCharCode(65+j)+(i+1),style=i===0?' s="1"':moedas.includes(j)&&typeof v==='number'?' s="2"':'';return typeof v==='number'?`<c r="${ref}"${style}><v>${v}</v></c>`:`<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;}).join('')+'</row>').join('')+'</sheetData></worksheet>';}
 const enc=s=>new TextEncoder().encode(s);
 const crcTabela=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
 function crc(b){let c=0xffffffff;for(const v of b)c=crcTabela[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
 function zip(files){const partes=[],central=[];let off=0,cd=0;for(const [name,txt] of Object.entries(files)){const n=enc(name),b=enc(txt),c=crc(b),h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,33,true);v.setUint32(14,c,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);h.set(n,30);partes.push(h,b);const z=new Uint8Array(46+n.length),w=new DataView(z.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(14,33,true);w.setUint32(16,c,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,n.length,true);w.setUint32(42,off,true);z.set(n,46);central.push(z);off+=h.length+b.length;cd+=z.length;}const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,cd,true);v.setUint32(16,off,true);const out=new Uint8Array(off+cd+22);let p=0;for(const b of [...partes,...central,end]){out.set(b,p);p+=b.length;}return out;}
 function excel(d){if(!d.registros)throw Error('Nenhum lançamento na competência.');const pkg='http://schemas.openxmlformats.org/package/2006/relationships';return zip({
 '[Content_Types].xml':decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 '_rels/.rels':decl+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
 'xl/workbook.xml':decl+`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Resumo_RH" sheetId="1" r:id="rId1"/><sheet name="Detalhamento_Diario" sheetId="2" r:id="rId2"/></sheets></workbook>`,
 'xl/_rels/workbook.xml.rels':decl+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
 'xl/styles.xml':decl+`<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
 'xl/worksheets/sheet1.xml':sheet(d.resumo,[7,8]),'xl/worksheets/sheet2.xml':sheet(d.diario,[6,7])});}
 return Object.freeze({consolidar,excel});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=devRH;


function rh57Montar(d,f,preview=false){
 if(!d||!Array.isArray(d.registros)||d.registros.length>15000||Number(d.lancamentos)!==d.registros.length)throw Error('Resposta de exportação inválida.');
 const mes=f.p_inicio.slice(0,7);if(mes!==f.p_fim.slice(0,7))throw Error('Para o Excel do RH, selecione datas de uma única competência.');
 const rows=d.registros.map(r=>{if(!r||r.data<f.p_inicio||r.data>f.p_fim||!podeLoja('emitir_relatorios',r.loja)||!podeLoja('consultar_entregas',r.loja)||(f.p_loja&&r.loja!==f.p_loja)||(f.p_entregador_id&&r.entregador_id!==f.p_entregador_id)||!['quantidade','tarifa_unitaria','valor_comissao'].every(k=>entValidNumber(r[k])))throw Error('Registro de exportação inválido.');return {id:r.id,data:r.data,loja:r.loja,entregadorId:r.entregador_id,chapa:String(r.entregador_chapa??''),nome:r.entregador_nome,funcao:r.funcao,quantidade:Number(r.quantidade),tarifa:Number(r.tarifa_unitaria),comissao:Number(r.valor_comissao),lancadoPor:String(r.lancado_por??''),observacao:String(r.observacao??'')};});
 const res=devRH.consolidar(rows,mes,f.p_loja||'',true);if(res.registros!==rows.length||res.total!==Math.round(Number(d.comissao)*100)||res.motoristas+res.ajudantes!==Number(d.entregas))throw Error('Totais de exportação divergentes.');return preview?res:devRH.excel(res);
}
$('rh57').addEventListener('click',async()=>{if(busy||!token||!entFilters||!temAcao('emitir_relatorios')||!temAcao('consultar_entregas'))return;const active=token,f={...entFilters};if(f.p_inicio.slice(0,7)!==f.p_fim.slice(0,7)){entMsg('Selecione datas de uma única competência para exportar ao RH.',true);return;}setBusy(true);entMsg('Preparando Excel de conferência...');try{const {data}=await post('/rest/v1/rpc/bigmais_exp_exportar_rh56',{p_inicio:f.p_inicio,p_fim:f.p_fim,p_loja:f.p_loja,p_entregador_id:f.p_entregador_id},true);if(active!==token)return;const bytes=rh57Montar(data,f),url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const link=document.createElement('a');link.href=url;link.download='Bigmais-RH-CONFERENCIA-'+f.p_inicio.slice(0,7)+'.xlsx';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);entMsg('Excel de conferência gerado. Nenhum pagamento ou e-mail foi enviado.');}catch(e){if(active===token){if(e.status===401){clearSession();msg('Sessão expirada.',true);}else entMsg(e.message||'Não foi possível exportar.',true);}}finally{setBusy(false);}});


// 58: presentation only. Keep all 57 business handlers intact.
function saudacaoPortal58(nome){const primeiro=typeof nome==='string'?nome.trim().split(/\s+/)[0]:'';return primeiro?`Olá, ${primeiro.charAt(0).toLocaleUpperCase('pt-BR')+primeiro.slice(1).toLocaleLowerCase('pt-BR')}, seja bem-vindo!`:'Olá, seja bem-vindo!';}
function visual58(){const a=$('acesso'),p=$('portal'),home=$('painelHome54');const modulos=[['painelSolicitacoes','Central de Solicitações de Devolução (DEV), Troca (TRC) e Estorno (EST)'],['painelEntregas','Lançamento de Entregas, Equipe e Comissões'],['painelAcessos','Administração de usuários, perfis e lojas'],['painelMinhas','Acompanhamento individual de entregas e comissões']];const active=modulos.find(([id])=>!$(id).hidden&&(!p.hidden||id==='painelMinhas'));$('moduloTitulo58').textContent=active?active[1]:'Portal Bigmais em Casa';$('usuario58').textContent=saudacaoPortal58(permissions?.nome);document.body.dataset.vista59=!a.hidden?'login':(!home.hidden&&!p.hidden?'home':'modulo');document.body.classList.toggle('visual-original-dev',document.body.dataset.vista59==='modulo');document.body.classList.toggle('painel-dev',document.body.dataset.vista59==='modulo');document.body.classList.toggle('motorista-dev',active?.[0]==='painelMinhas');const info=document.querySelector('header .info-usuario-home span');info.textContent=permissions?[permissions.perfil,...permissions.lojas.map(l=>l.rotulo)].join(' • '):'Acesso conforme perfil';} const observer58=new MutationObserver(visual58);for(const id of ['acesso','portal','painelHome54','painelSolicitacoes','painelEntregas','painelCadastros','painelAcessos','painelMinhas'])observer58.observe($(id),{attributes:true,attributeFilter:['hidden']});visual58();
// Restore original three-dot action menu; move existing buttons, not their handlers.
function fecharMenus58(exc){for(const d of document.querySelectorAll('.menu-acoes58[open]'))if(d!==exc)d.open=false;}
function menus58(){for(const cell of $('linhas').querySelectorAll('td:last-child')){if(cell.querySelector('.menu-acoes58')||!cell.querySelector('button'))continue;const d=document.createElement('details'),summary=document.createElement('summary'),list=document.createElement('div');d.className='menu-acoes58';summary.textContent='⋮';summary.setAttribute('aria-label','Ações da solicitação');summary.title='Ações da solicitação';list.className='acoes58';const linha=document.createElement('div');linha.className='acoes-linha-dev4';for(const b of [...cell.children]){const t=b.textContent.trim();if(t==='Canhoto'||t==='E-mail Fin.'){b.classList.add('btn-acao-tabela',t==='Canhoto'?'btn-canhoto':'btn-email-fin');linha.append(b);}else{b.classList.add(t==='Prévia WhatsApp'?'acao-whatsapp-dev':/Cancelar/.test(t)?'acao-risco-dev':/Concluir/.test(t)?'acao-confirmar-dev':/Comprovante|Registro de estorno/.test(t)?'acao-comprovante-dev':'acao-auxiliar-dev');list.append(b);}}d.append(summary,list);if(list.children.length)linha.append(d);cell.append(linha);d.addEventListener('toggle',()=>{if(!d.open)return;fecharMenus58(d);const r=summary.getBoundingClientRect();list.style.left=Math.max(8,Math.min(innerWidth-list.offsetWidth-8,r.right-list.offsetWidth))+'px';list.style.top=Math.max(8,Math.min(innerHeight-list.offsetHeight-8,r.bottom+4))+'px';});list.addEventListener('click',e=>{if(e.target.closest('button'))d.open=false;});}}
new MutationObserver(menus58).observe($('linhas'),{childList:true});document.addEventListener('click',e=>{if(!e.target.closest('.menu-acoes58'))fecharMenus58();});document.addEventListener('keydown',e=>{if(e.key==='Escape')fecharMenus58();});window.addEventListener('resize',()=>fecharMenus58());window.addEventListener('scroll',e=>{if(!e.target.closest?.('.acoes58'))fecharMenus58();},true);menus58();

// 59 — original controls bound to the already authorized operations.
// Seleções aplicam imediatamente; texto digitado exige Enter ou Buscar.
function filtrosPendentes59(){const f=currentFilters();return !!filters&&['p_loja','p_tipo','p_status','p_busca'].some(k=>f[k]!==filters[k]);}
function syncBuscaManual59(){const pendente=filtrosPendentes59();$('estado-edicao').textContent=pendente&&!busy?'Pesquisa alterada. Pressione Enter ou clique em Buscar para aplicar.':'';$('anterior').disabled=busy||pendente||cursors.length<2;$('proxima').disabled=busy||pendente||!next;}
async function aplicarSelecao59(){
 if(!token||busy||!temAcao('consultar'))return;
 const active=token,rascunho=$('busca-sol').value,f=currentFilters();
 f.p_busca=filters?.p_busca||null;
 try{await runQuery(f,[null]);}
 finally{if(token===active){$('busca-sol').value=rascunho;syncBuscaManual59();}}
}
$('busca-sol').addEventListener('input',syncBuscaManual59);for(const id of ['loja','tipo','status'])$(id).addEventListener('change',aplicarSelecao59);
$('solAtualizar59').addEventListener('click',()=>atualizarDados6(false));
$('limpar-filtros').addEventListener('click',()=>{if(!token||busy||!temAcao('consultar'))return;for(const id of ['busca-sol','loja','tipo','status'])$(id).value='';return runQuery(currentFilters(),[null]);});
$('modo-acesso').addEventListener('change',()=>{if($('modo-acesso').value==='primeiro-acesso'){if(!busy)$('primeiro51').click();$('modo-acesso').value='login';}});
$('pedir-reset-dev').addEventListener('click',abrirSolicitar819);
function orientarMigracaoDev811(){const v=$('email').value.trim();$('orientacaoMigracaoDev811').hidden=!v;}
$('email').addEventListener('input',orientarMigracaoDev811);$('email').addEventListener('change',orientarMigracaoDev811);$('abrirAtivacaoDev811').addEventListener('click',()=>{if(!busy)$('primeiro51').click();});
$('codigo51InstrucoesDev811').addEventListener('click',async()=>{if(!$('codigo51').open||!$('codigo51Valor').value)return;const codigo=$('codigo51Valor').value,login=$('codigo51Login').textContent;const texto=['Portal Bigmais em Casa — primeiro acesso',login,'Código de uso único: '+codigo,'Válido por 48 horas.','Acesse '+new URL('./index.html?primeiro=1',location.href).href,'Informe seu usuário e o código, escolha sua nova senha e confirme.','Não compartilhe este código.'].join('\n');try{await navigator.clipboard.writeText(texto);$('codigo51StatusDev7').textContent='Instruções copiadas. Entregue somente ao funcionário.';}catch{$('codigo51StatusDev7').textContent='Não foi possível copiar as instruções. Utilize Copiar código.';}});
function resetEntBusca59(){funcaoEnt59='';$('entEdBusca59').value='';$('entEdResumo59').textContent='Nenhum entregador selecionado.';$('entSugDev2').hidden=true;$('entMostrarDev2').setAttribute('aria-expanded','false');$('entEdComissaoVisDev2').value='R$ 0,00';for(const b of document.querySelectorAll('[data-funcao59]'))b.setAttribute('aria-pressed',String(b.dataset.funcao59===''));}
function normEnt59(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();}
function filtraEnt59(){const sel=$('entEdPessoa'),old=sel.value,q=normEnt59($('entEdBusca59').value);const selected=entCatalog.find(x=>entKey48(x)===old);const rows=entCatalog.filter(x=>(!funcaoEnt59||x.funcao===funcaoEnt59)&&(!q||[x.nome,x.chapa,x.funcao,`${x.nome} · ${x.chapa} · ${x.funcao}`].some(v=>normEnt59(v).includes(q))));sel.replaceChildren(new Option('Selecione',''));for(const x of entCatalog)sel.add(new Option(`${x.nome} · ${x.chapa??'—'} · ${x.funcao}`,entKey48(x)));if(selected){sel.value=old; $('entEdBusca59').value=`${selected.nome} · ${selected.chapa??'—'} · ${selected.funcao}`;}
 $('entEdResumo59').textContent=selected?`${selected.nome} · Chapa ${selected.chapa??'—'} · ${selected.funcao} · ${entMoney.format(Number(selected.tarifa))} por entrega`:'Nenhum entregador selecionado.';
 const root=$('entSugDev2'),frag=document.createDocumentFragment();for(const x of rows){const b=document.createElement('button');b.type='button';b.className='sugestao-entregador-dev';b.textContent=`${x.nome} · ${x.chapa??'—'} · ${x.funcao}`;b.onclick=()=>{if(busy)return;sel.value=entKey48(x);$('entEdBusca59').value=b.textContent;filtraEnt59();fechaSugDev2();entPreview();const qtd=$('entEdQtd');if(!qtd.disabled){qtd.focus();qtd.select();}};frag.append(b);}if(!rows.length){const p=document.createElement('p');p.textContent='Nenhum entregador encontrado.';frag.append(p);}root.replaceChildren(frag);}
function fechaSugDev2(){ $('entSugDev2').hidden=true;$('entMostrarDev2').setAttribute('aria-expanded','false');}
function abreSugDev2(){if(busy||!entCatalogReady)return;filtraEnt59();$('entSugDev2').hidden=false;$('entMostrarDev2').setAttribute('aria-expanded','true');}
$('entEdBusca59').addEventListener('input',()=>{$('entEdPessoa').value='';abreSugDev2();entPreview();});$('entEdBusca59').addEventListener('focus',()=>{if(!$('entEdPessoa').value)abreSugDev2();});$('entMostrarDev2').addEventListener('click',()=>{if(!$('entSugDev2').hidden)fechaSugDev2();else{if($('entEdPessoa').value){$('entEdPessoa').value='';$('entEdBusca59').value='';entPreview();}abreSugDev2();}});$('entLimparPessoaDev2').addEventListener('click',()=>{$('entEdPessoa').value='';$('entEdBusca59').value='';filtraEnt59();entPreview();$('entEdBusca59').focus();});document.addEventListener('click',e=>{if(!e.target.closest('.seletor59'))fechaSugDev2();});$('entEdBusca59').addEventListener('keydown',e=>{if(e.key==='Escape')fechaSugDev2();if(e.key==='Enter'&&!$('entSugDev2').hidden){e.preventDefault();$('entSugDev2').querySelector('button')?.click();}});
for(const b of document.querySelectorAll('[data-funcao59]'))b.addEventListener('click',()=>{if(busy)return;funcaoEnt59=b.dataset.funcao59;for(const x of document.querySelectorAll('[data-funcao59]'))x.setAttribute('aria-pressed',String(x===b));$('entEdPessoa').value='';$('entEdBusca59').value='';abreSugDev2();entPreview();});
$('entMes59').addEventListener('click',()=>{if(!token||busy||entAcesso!==true)return;entDefaultDates();entSubmit();});

function hoje59(){const p=Object.fromEntries(new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}

for(const id of ['acStatusDev','acLojaDev'])$(id).addEventListener('change',()=>{acPage=0;acRender();});$('acLimparDev').addEventListener('click',()=>{$('acStatusDev').value='true';$('acLojaDev').value='';$('acBusca').value='';acPage=0;acRender();});

// DEV Supabase 2: original report controls, direct Supabase RPC, no Google Script.

function histLabelDev2(r){return `${r.entregador_nome||r.entregador_id} · ${r.entregador_chapa||'—'}`;}
function addHistDev2(rows){for(const r of rows||[]){if(r.entregador_id)histPeopleDev2.set(r.entregador_id,histLabelDev2(r));}const el=$('entPessoasDev2');el.replaceChildren(...Array.from(histPeopleDev2.values(),v=>new Option(v)));}
function resolveHistDev2(){const q=$('entBuscaHistoricoDev2').value.trim();if(!q){$('entId').value='';return;}const exact=[...histPeopleDev2].filter(([id,v])=>normEnt59(v)===normEnt59(q)||id===q||normEnt59(v.split(' · ').at(-1))===normEnt59(q));if(exact.length!==1)throw Error('Selecione um entregador disponível pelo nome e chapa.');$('entId').value=exact[0][0];}
function limpaRelDev2(){if($('rh-email').open)$('rh-email').close();fechaJanelasDev6();for(const id of ['relatorio','rh-email'])$(id).hidden=true;for(const id of ['relatorio-resumo','relatorio-itens','relatorio-kpis'])$(id).replaceChildren();for(const id of ['rh-assunto','rh-corpo'])$(id).value='';for(const id of ['rh-status','pdf-retorno'])$(id).textContent='';rhPreviewDev2=null;}
function optsDev2(id,items){const el=$(id),v=el.value;const values=items.map(([k,n])=>new Option(n,k));el.replaceChildren(...values);if(values.some(x=>x.value===v))el.value=v;}
function syncRelDev2(){const ok=!!token&&temAcao('emitir_relatorios')&&temAcao('consultar_entregas')&&entAcesso===true;for(const id of ['pdfSetorDev2','rh'])$(id).hidden=!ok;for(const id of ['pdf-gerar','pdf-carregar-pessoas-dev2','rh-excel','abrir-rh'])$(id).disabled=busy||!ok;const comp=!!token&&ent31Admin()&&entAcesso===true;$('compConsultaDev2').hidden=!(!!token&&entAcesso===true&&(!ok||!comp));$('compVerDev2').disabled=busy;$('rh-fechamento').hidden=!comp;$('rh-fechar-competencia').hidden=!comp;$('rh-fechar-competencia').disabled=busy||!comp; if(!ok)return;const lojas=[['','Todas autorizadas'],...entLojas.map(l=>[l,l])];optsDev2('pdf-loja',lojas);optsDev2('rh-loja',lojas);if(!$('pdf-inicio').value)$('pdf-inicio').value=$('entInicio').value;if(!$('pdf-fim').value)$('pdf-fim').value=$('entFim').value;if(!$('rh-mes').value)$('rh-mes').value=hoje59().slice(0,7);if(!$('pdf-entregador').options.length)optsDev2('pdf-entregador',[['','Todos'],...[...histPeopleDev2]]);}
function filtroPdfDev2(){return {p_inicio:$('pdf-inicio').value,p_fim:$('pdf-fim').value,p_loja:$('pdf-loja').value||null,p_entregador_id:$('pdf-entregador').value||null};}
function filtroRhDev2(){const m=$('rh-mes').value;if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))throw Error('Informe o mês de referência.');const [y,n]=m.split('-').map(Number);return {p_inicio:m+'-01',p_fim:m+'-'+String(new Date(Date.UTC(y,n,0)).getUTCDate()).padStart(2,'0'),p_loja:$('rh-loja').value||null,p_entregador_id:null};}
function validaRelFiltroDev2(f){if(!/^\d{4}-\d{2}-\d{2}$/.test(f.p_inicio)||!/^\d{4}-\d{2}-\d{2}$/.test(f.p_fim)||f.p_inicio<'2000-01-01'||f.p_fim>'2100-12-31'||f.p_fim<f.p_inicio||(Date.parse(f.p_fim)-Date.parse(f.p_inicio))/86400000>365)throw Error('Informe um período válido de até 366 dias.');return {p_inicio:f.p_inicio,p_fim:f.p_fim,p_loja:f.p_loja||null,p_entregador_id:f.p_entregador_id||null};}
async function dadosRelDev2(f){const p=validaRelFiltroDev2(f);const {data:d}=await post('/rest/v1/rpc/bigmais_exp_exportar_rh56',p,true);if(!d||!Array.isArray(d.registros)||d.registros.length>15000||Number(d.lancamentos)!==d.registros.length)throw Error('Resposta de relatório inválida.');const rows=d.registros.map(r=>{if(!r||r.data<p.p_inicio||r.data>p.p_fim||!podeLoja('emitir_relatorios',r.loja)||!podeLoja('consultar_entregas',r.loja)||(p.p_loja&&p.p_loja!==r.loja)||(p.p_entregador_id&&p.p_entregador_id!==r.entregador_id)||!['quantidade','tarifa_unitaria','valor_comissao'].every(k=>entValidNumber(r[k])))throw Error('Registro inválido ou fora do escopo.');return {id:r.id,data:r.data,loja:r.loja,entregadorId:r.entregador_id,chapa:String(r.entregador_chapa??''),nome:r.entregador_nome,funcao:r.funcao,quantidade:Number(r.quantidade),tarifa:Number(r.tarifa_unitaria),comissao:Number(r.valor_comissao),lancadoPor:String(r.lancado_por??''),observacao:String(r.observacao??'')};});devRelatorios.conferirHistorico(rows,true);const sum=devRelatorios.resumir(rows,true,true);if(sum.registros!==Number(d.lancamentos)||sum.centavos!==Math.round(Number(d.comissao)*100)||sum.motoristas+sum.ajudantes!==Number(d.entregas))throw Error('Totais divergentes. Atualize e confira os dados.');return {d,rows,sum};}
function linhasRelDev2(id,rows){const frag=document.createDocumentFragment();for(const row of rows){const tr=document.createElement('tr');for(const v of row){const td=document.createElement('td');td.textContent=v??'—';tr.append(td);}frag.append(tr);}$(id).replaceChildren(frag);}
function renderPdfDev2(f,rows,sum){$('relatorio-filtros').textContent=devRelatorios.dataBR(f.p_inicio)+' a '+devRelatorios.dataBR(f.p_fim)+' · '+(f.p_loja||'Todas as lojas autorizadas')+' · '+(f.p_entregador_id?histPeopleDev2.get(f.p_entregador_id)||'Entregador selecionado':'Todos os entregadores');$('relatorio-data').textContent='Emitido em '+new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'});const frag=document.createDocumentFragment();for(const [k,v] of [['Lançamentos',sum.registros],['Qtd. motoristas',sum.motoristas],['Qtd. ajudantes',sum.ajudantes],['Comissão total',entMoney.format(sum.centavos/100)]]){const d=document.createElement('div'),sp=document.createElement('span'),st=document.createElement('strong');sp.textContent=k;st.textContent=v;d.append(sp,st);frag.append(d);}$('relatorio-kpis').replaceChildren(frag);linhasRelDev2('relatorio-resumo',sum.grupos.map(g=>[g.chapa,g.nome,g.funcao,g.dias,g.quantidade,entMoney.format(g.centavos/100)]));linhasRelDev2('relatorio-itens',rows.map(r=>[devRelatorios.dataBR(r.data),r.loja,r.chapa,r.nome,r.funcao,entMoney.format(r.tarifa),r.quantidade,entMoney.format(r.comissao),r.lancadoPor,r.observacao||'Não disponível']));$('relatorio').hidden=true;}
async function geraPdfDev2(f){if(busy||!token||!temAcao('emitir_relatorios')||!temAcao('consultar_entregas'))return;const active=token,popup=abreJanelaDev6('Relatório de Uso do Setor');if(!popup){$('pdf-retorno').textContent='Permita pop-ups para visualizar o relatório.';return;}$('relatorio').hidden=true;setBusy(true);$('pdf-retorno').textContent='Gerando relatório...';try{const {rows,sum}=await dadosRelDev2(f);if(token!==active||$('painelEntregas').hidden){popup.close();return;}renderPdfDev2(f,rows,sum);preencheJanelaDev6(popup,$('relatorio'),'Relatório de Uso do Setor');$('pdf-retorno').textContent='Relatório de conferência gerado.';}catch(e){popup.close();if(active===token){$('pdf-retorno').textContent=e.message;entMsg(e.message,true);}}finally{setBusy(false);}}
$('pdf-gerar').onclick=()=>geraPdfDev2(filtroPdfDev2());$('fechar-relatorio').onclick=()=>{$('relatorio').hidden=true;};$('imprimir').onclick=()=>{if(token&&!$('relatorio').hidden)window.print();};
$('pdf-carregar-pessoas-dev2').onclick=async()=>{if(busy||!token||!temAcao('emitir_relatorios'))return;const active=token;setBusy(true);try{const {rows}=await dadosRelDev2({...filtroPdfDev2(),p_entregador_id:null});if(token!==active)return;const people=new Map(rows.map(r=>[r.entregadorId,`${r.nome} · ${r.chapa}`]));optsDev2('pdf-entregador',[['','Todos'],...[...people].sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'))]);$('pdf-retorno').textContent=`${people.size} entregador(es) no período.`;}catch(e){if(active===token)$('pdf-retorno').textContent=e.message;}finally{setBusy(false);}};
for(const id of ['pdf-inicio','pdf-fim','pdf-loja'])$(id).addEventListener('change',()=>{optsDev2('pdf-entregador',[['','Todos']]);$('relatorio').hidden=true;});
async function rhDev2(download){if(busy||!token||!temAcao('emitir_relatorios')||!temAcao('consultar_entregas'))return;const active=token;setBusy(true);$('rh-status').textContent='Preparando relatório do RH...';try{const f=filtroRhDev2();const {d}=await dadosRelDev2(f);if(active!==token||$('painelEntregas').hidden)return;const res=rh57Montar(d,f,true);rhPreviewDev2=res;$('rh-copia-status-dev811').textContent='';if(download){const bytes=devRH.excel(res),url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');a.href=url;a.download='Bigmais-RH-CONFERENCIA-'+f.p_inicio.slice(0,7)+'.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}else{$('rh-assunto').value=res.assunto;$('rh-corpo').value=res.corpo;$('rh-email').hidden=false;if(!$('rh-email').open)$('rh-email').showModal();}$('rh-status').textContent=download?'Excel gerado. Nenhum pagamento ou e-mail foi enviado.':'Prévia de mensagem gerada. Confira antes de enviar.';}catch(e){if(token===active)$('rh-status').textContent=e.message;}finally{setBusy(false);}}
$('rh-excel').onclick=()=>rhDev2(true);$('abrir-rh').onclick=()=>rhDev2(false);$('rh-fechar').onclick=()=>{if($('rh-email').open)$('rh-email').close();$('rh-email').hidden=true;};async function copiarRhDev811(id,rotulo){const el=$(id),out=$('rh-copia-status-dev811');try{await navigator.clipboard.writeText(el.value);out.textContent=rotulo+' copiado.';}catch{el.focus();el.select();out.textContent='Texto selecionado. Copie pelo menu do navegador ou Ctrl+C.';}} $('rh-copiar').onclick=()=>copiarRhDev811('rh-corpo','Mensagem');$('rh-copiar-assunto-dev811').onclick=()=>copiarRhDev811('rh-assunto','Assunto');for(const id of ['rh-mes','rh-loja'])$(id).addEventListener('change',()=>{$('rh-email').hidden=true;rhPreviewDev2=null;});$('rh-fechar-competencia').onclick=()=>{$('entCompetencia').click();};$('compVerDev2').onclick=()=>{$('entCompetencia').click();};$('acAbrirLojasDev2').onclick=()=>{if(!busy&&cadCanRead('lojas')){$('tabCadastros').click();}};
// DEV 3: shared administrative page, no cross-module shortcuts.
$('funcAntDev3').addEventListener('click',()=>{if(!busy&&funcPageDev3){funcPageDev3--;func48Render();}});$('funcProxDev3').addEventListener('click',()=>{if(!busy&&!$('funcProxDev3').disabled){funcPageDev3++;func48Render();}});
function btnDev3(label,fn){const b=document.createElement('button');b.type='button';b.className='acao-auxiliar-dev';b.textContent=label;b.addEventListener('click',fn);return b;}
function tagDev3(v){const s=document.createElement('span');s.className='situacao-dev';s.dataset.situacao=v;s.textContent=v;return s;}
function tableDev3(cols){const t=document.createElement('table'),r=t.createTHead().insertRow();for(const label of cols){const th=document.createElement('th');th.textContent=label;r.append(th);}t.createTBody();return t;}
function mountTableDev3(root,t){const wrap=document.createElement('div');wrap.className='table-scroll';wrap.append(t);root.replaceChildren(wrap);}
function funcActionsDev3(a){const f=document.createDocumentFragment(),editar=acCan54('editar_usuarios')&&acFuncionario54(a);if(editar)f.append(btnDev3('Editar cadastro',()=>func48Edit(a)));if(!editar&&acCan54('cadastrar_usuarios')&&acCan54('editar_usuarios')&&a.entregador_id&&!a.auth_id&&a.situacao==='Ativo')f.append(btnDev3('Habilitar acesso operacional',()=>openConta46(null,a)));if(a.ativacao_pendente&&acCan54('redefinir_senhas')&&acFuncionario54(a))f.append(btnDev3('Novo código',()=>reemitir51(a)));if(!editar&&podeSituacaoFunc(a))f.append(btnDev3('Alterar situação',()=>editarLegadoDev3(a)));return f;}
function renderFuncTableDev3(root,rows){const t=tableDev3(['Chapa','Nome completo','Cargo profissional','Lojas funcionais','Tarifa motorista','Tarifa ajudante','Situação do cadastro','Ações']);for(const a of rows){const tr=t.tBodies[0].insertRow();const ls=(a.lojas||[]).map(id=>acData?.lojas.find(x=>x.id===id)?.rotulo||id);for(const v of [a.chapa||'—',a.nome,a.cargo||'—',ls.join(' · ')||'—',a.motorista?entMoney.format(Number(a.motorista)):'—',a.ajudante?entMoney.format(Number(a.ajudante)):'—'])tr.insertCell().textContent=v;tr.insertCell().append(tagDev3(a.situacao||'—'));const td=tr.insertCell();td.append(funcActionsDev3(a));if(!td.hasChildNodes())td.textContent='—';}if(!rows.length){const td=t.tBodies[0].insertRow().insertCell();td.colSpan=8;td.textContent='Nenhum funcionário encontrado.';}mountTableDev3(root,t);}
function acComplementarDev3(rows){for(const [i,r] of rows.entries()){const a=func48Rows.find(x=>x.auth_id===r.auth_id),tr=$('acLinhas').rows[i];if(!a||!tr)continue;const sub=document.createElement('small');sub.className='func-detalhe-dev3';sub.textContent=[a.chapa,a.cargo,a.ativacao_pendente?'Primeiro acesso pendente':null].filter(Boolean).join(' · ');tr.cells[1].append(sub);const td=tr.cells[tr.cells.length-1],actions=funcActionsDev3(a);if(actions.hasChildNodes()&&td.textContent==='—')td.textContent='';if([...actions.childNodes].some(b=>b.textContent==='Editar cadastro'))for(const b of td.querySelectorAll('button'))if(['Editar acesso','Lojas adicionais'].includes(b.textContent.trim()))b.remove();td.append(actions);}}
async function acLoad(){if(busy||!acAdmin())return false;limparFila819();limparUsuariosImportadosDev89();const ok=await acLoadBaseDev3();if(ok&&acRoot54()&&!$('painelAcessos').hidden){await func48Open();await carregarUsuariosImportadosDev89();}if(ok&&acCan54('redefinir_senhas')&&!$('painelAcessos').hidden)await carregarFila819();return ok;}
async function adminRefreshDev3(){if(busy||$('painelAcessos').hidden)return;const t=token;const ok=await atualizarAdmin6(t);if(ok&&t===token)registrarAtualizacao6('ac');}
async function adminDev3(){if(busy||!(acAdmin()||cadAdmin()))return;setModule('ac');msg();await adminRefreshDev3();}
async function editarLegadoDev3(a){if(busy||!cadCanEdit('entregadores'))return;const t=token;let row;setBusy(true);try{const {data}=await post('/rest/v1/rpc/bigmais_exp_listar_cadastros',{p_tipo:'entregadores'},true);if(t!==token)return;row=cadValidate(data,'entregadores').find(x=>x.id===a.entregador_id);}catch(e){if(t===token)acMessage(e.message,true);}finally{setBusy(false);}if(!row||t!==token)return;if(!['Motorista','Ajudante'].includes(row.funcao)||!(Number(row.tarifa)>0)){acMessage('Este cadastro utiliza as tarifas funcionais. A alteração de situação pelo editor legado não se aplica.',true);return;}cadOpen(row,'entregadores');if(cadCtx){cadCtx.somenteSituacao=true;$('cadTitulo').textContent='Alterar situação do cadastro';for(const [k] of cadFields.entregadores)if(k!=='status'){const field=$('cadF_'+k);field.disabled=true;field.parentElement.hidden=true;}const summary=document.createElement('p');summary.className='confirmRegistro';summary.textContent=a.nome+' · Chapa '+(a.chapa||'—');$('cadCampos').prepend(summary);$('cadNota').textContent='Esta ação altera somente a situação do cadastro de entregas. Inativar revoga o acesso individual sem acesso operacional; reativar não o restabelece. O histórico e o cargo profissional permanecem intactos.';$('cadF_status').disabled=!temAcao('inativar_entregadores');}}
// Restore stores list after legacy action; keep its existing permissions and server validations.
// The selected store is prefilled, and only delivery roles can be created from the delivery screen.
function funcaoEntrega604(){
 if(!conta46Ctx?.origemEntrega)return;
 const v=$('conta604Funcao').value,m=v==='Motorista'||v==='Motorista e ajudante',a=v==='Ajudante'||v==='Motorista e ajudante';
 $('conta48Cargo').value=m||a?v:'';$('conta50M').checked=m;$('conta50A').checked=a;
 $('conta604Participacao').hidden=!m&&!a;
 for(const [ativo,campo,rotulo] of [[m,'conta48Motorista','conta604MotoristaLabel'],[a,'conta48Ajudante','conta604AjudanteLabel']]){
  $(campo).hidden=!ativo;$(rotulo).hidden=!ativo;$(campo).required=ativo;
 }
 contaTipo51();
}
function configContaDev3(fromEnt){
 const sel=$('conta50Tipo'),cargo=$('conta48Cargo'),funcao=$('conta604Funcao');
 sel.options[2].disabled=fromEnt;sel.options[2].hidden=fromEnt;
 cargo.readOnly=fromEnt;cargo.hidden=fromEnt;$('conta48CargoLabel').hidden=fromEnt;if(fromEnt)cargo.required=false;
 funcao.hidden=!fromEnt;funcao.disabled=!fromEnt;funcao.required=fromEnt;$('conta604FuncaoLabel').hidden=!fromEnt;
 $('conta604TarifasTitulo').textContent=fromEnt?'Tarifas por entrega':'Participação em entregas';
 for(const id of ['conta604MotoristaCheck','conta604AjudanteCheck'])$(id).hidden=fromEnt;
 if(!fromEnt){
  $('conta604Participacao').hidden=false;funcao.value='';
  for(const id of ['conta48Motorista','conta48Ajudante']){$(id).hidden=false;$(id).required=false;}
  for(const id of ['conta604MotoristaLabel','conta604AjudanteLabel'])$(id).hidden=true;
  return;
 }
 $('conta46Title').textContent='Novo entregador';sel.value='nenhum';funcao.value='';
 const id=acData?.lojas.find(l=>l.rotulo===($('entEdLoja').value||$('entLoja').value))?.id;
 if(id)escopo51Montar('conta',[id]);funcaoEntrega604();
}
$('conta604Funcao').addEventListener('change',funcaoEntrega604);
$('entNovoFuncionarioDev3').addEventListener('click',async()=>{if(busy||!podeCadastrarEntDev7()||$('painelEntregas').hidden||entEditor?.original)return;const t=token,ctx=entEditor;if(!await acLoadBaseDev3()||t!==token||ctx!==entEditor)return;openConta46(null,null,true);});
async function refreshEntregaDev3(res){const ctx=entEditor,t=token;if(ctx){setBusy(true);try{await entLoadCatalog(ctx,res.id||'');if(t===token&&ctx===entEditor)entEdMsg('Funcionário cadastrado. Selecione a atuação para lançar.');}catch(e){if(t===token)entEdMsg('Cadastro realizado. Atualize a lista de entregadores: '+e.message,true);}finally{setBusy(false);}}if(res.codigo&&t===token)mostrarCodigo51(res.login,res.codigo);}

// Read-only details and previews, revalidated against the active Supabase session.
function appendComDev4(td,r){if(!podeLoja('consultar',r.loja))return;for(const [label,mode] of [['Detalhes','detalhes'],['Prévia WhatsApp','whatsapp'],...(r.tipo==='EST'?[['E-mail Fin.','email']]:[])]){const b=document.createElement('button');b.type='button';b.textContent=label;b.className='sec comDev4';b.disabled=busy;b.onclick=()=>openComDev4(r,mode);td.append(b);}}
function clearComDev4(){limparWhatsDev8('com');const d=$('comDev4');if(d.open)d.close();$('comDev4Dados').replaceChildren();$('comDev4Texto').value='';$('comDev4Assunto').value='';$('comDev4Msg').textContent='';$('comDev4Copiar').hidden=true;}
async function openComDev4(r,mode){if(busy||!token||!podeLoja('consultar',r.loja))return;const active=token;clearComDev4();const d=$('comDev4');$('comDev4Titulo').textContent=mode==='detalhes'?'Detalhes da solicitação':mode==='email'?'Rascunho para o Financeiro':'Prévia WhatsApp';$('comDev4Campos').hidden=true;$('comDev4Msg').textContent='Consultando...';d.showModal();setBusy(true);try{const {data:o}=await post('/rest/v1/rpc/bigmais_exp_documento52',{p_protocolo:r.protocolo},true);if(token!==active||!d.open)return;if(!o||o.protocolo!==r.protocolo||o.tipo!==r.tipo||o.loja!==r.loja||o.status!==r.status||!devAuthTokenValido(o.revisao))throw Error('Registro alterado. Atualize a consulta.');if(mode==='detalhes'){const root=$('comDev4Dados'),dl=document.createElement('dl');for(const [k,v] of [['Protocolo',o.protocolo],['Data',o.dataSolicitacao],['Tipo',o.tipo],['Status',o.status],['Loja',o.loja],['CNPJ da loja',o.lojaCnpj?portalFormatarDocumento(o.lojaCnpj):null],['Pedido',o.numeroPedido],['Solicitante',o.solicitante],['Cliente',o.cliente?.nome],['CPF/CNPJ',portalFormatarDocumento(o.cliente?.cpf)],['Telefone',o.cliente?.telefone],['Recebimento',o.tipo==='EST'?'Estorno':o.entregueEmLoja?'Entrega em loja':'Coleta'],['Endereço',o.tipo==='EST'?'Vinculado à devolução':o.entregueEmLoja?'Entregue em loja':Object.values(o.endereco||{}).filter(Boolean).join(', ')],['Compra inteira',o.tipo==='EST'?null:o.compraInteira?'Sim':'Não'],['Devolução vinculada',o.protocoloDevolucao],['NF do pedido',o.nfPedido],['NF devolução',o.nfDevolucao],['SEQ',o.sequenciaCliente],['Forma de pagamento',o.formaPagamento],['Valor do pedido',o.valorPedido],['Valor devolvido',o.valorDevolvido],['Valor estorno',o.valorEstorno],['Motivo',o.motivo],['Observação',[o.observacao,r.tipo==='DEV'&&r.dev_vinculada?'EST vinculado: '+(r.estornos_vinculados||[]).join(', '):''].filter(Boolean).join(' • ')],['Proteção financeira',r.tipo==='DEV'&&r.dev_vinculada?'Devolução vinculada a estorno. Edição e reabertura bloqueadas.':null],['Motivo cancelamento',o.motivoCancelamento]]){if(v==null||v==='')continue;doc53Text('dt',k,dl);doc53Text('dd',v,dl);}organizarDetalhesDev7(root,dl,o);}else{const m=devComMontar({...o,bloqueadaPorEstorno:r.dev_vinculada===true},mode);if(!m)throw Error('Dados insuficientes para gerar a prévia. Confira os detalhes.');$('comDev4Campos').hidden=false;$('comDev4Campos').querySelector('.notice').textContent=portalComunicacaoEmEnsaio()?'Ambiente de teste — utilize somente um número próprio ou autorizado. Não envie a clientes nem solicite pagamentos.':'Confira os dados e o destinatário antes do envio manual. Nenhuma mensagem ou pagamento é executado automaticamente.';$('comDev4AssuntoWrap').hidden=!m.assunto;$('comDev4Assunto').value=m.assunto||'';$('comDev4Texto').value=(o.tipo==='EST'&&o.status==='Concluída'&&mode==='email'?'REGISTRO CONCLUÍDO — NÃO SOLICITAR NOVO PAGAMENTO.\n\n':'')+m.texto;$('comDev4Copiar').hidden=false;$('comDev4Copiar').textContent=mode==='email'?'Copiar assunto e e-mail':'Copiar mensagem';if(mode==='whatsapp')prepararWhatsDev8('com',o,active);}$('comDev4Msg').textContent='';}catch(e){if(token===active&&d.open)$('comDev4Msg').textContent=e.message;}finally{setBusy(false);}}
// A marcação explícita da página identifica produção; sem ela, permanece em ensaio.
const PORTAL_COMUNICACAO_PRODUCAO=document.querySelector('meta[name="portal-comunicacao"]')?.content==='producao';
const PORTAL_ENSAIO=!PORTAL_COMUNICACAO_PRODUCAO;
function devAuthTokenValido(v){return typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);}
$('comDev4Fechar').onclick=clearComDev4;$('comDev4').addEventListener('cancel',e=>{e.preventDefault();clearComDev4();});$('comDev4Copiar').onclick=async()=>{if(!token||busy||!$('comDev4').open)return;const a=$('comDev4Assunto').value;try{await navigator.clipboard.writeText((a?'Assunto: '+a+'\n\n':'')+$('comDev4Texto').value);$('comDev4Msg').textContent=portalComunicacaoEmEnsaio()?'Prévia copiada. Não enviar: ambiente de teste.':'Prévia copiada. Confira o destinatário antes de enviar.';}catch{$('comDev4Texto').select();$('comDev4Msg').textContent='Use Ctrl+C para copiar.';}};
if(new URLSearchParams(location.search).get('primeiro')==='1'){$('modo-acesso').value='primeiro-acesso';$('modo-acesso').dispatchEvent(new Event('change'));}

// DEV5: explicit entry point for the same approved linked-refund flow.
const estMenuDev5=$('estMenuDev5');
function syncEstMenuDev5(){const estMenuDev5=$('estMenuDev5');if(!estMenuDev5)return;estMenuDev5.hidden=!(token&&temAcao('criar_estorno')&&!$('portal').hidden&&!$('painelSolicitacoes').hidden&&$('acesso').hidden);estMenuDev5.querySelector('button').disabled=busy;}
const estMenuObserverDev5=new MutationObserver(syncEstMenuDev5);for(const id of ['portal','painelSolicitacoes','acesso'])estMenuObserverDev5.observe($(id),{attributes:true,attributeFilter:['hidden']});
$('estAtalhoDev5').addEventListener('click',abrirSeletorEstDev6);
syncEstMenuDev5();
// Compact administration actions; retain the existing handlers and permission checks.
function decorarAcaoAdminDev817(b){
 const rotulo=b.textContent.trim(),senha=/senha|código/i.test(rotulo);
 const tipo=senha?'senha':/lojas/i.test(rotulo)?'loja':/perfil/i.test(rotulo)?'perfil':/situação/i.test(rotulo)?'situacao':/editar/i.test(rotulo)?'editar':'outro';
 const formas={senha:['M15.5 3a5.5 5.5 0 0 0-5 7.8L3 18.3V21h3v-3h3v-3l3.2-3.2A5.5 5.5 0 1 0 15.5 3Z','M17 7h.01'],loja:['M3 9l2-5h14l2 5','M3 9v2a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9','M5 14v6h14v-6','M10 20v-5h4v5'],perfil:['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2','M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8','M22 21v-2a4 4 0 0 0-3-3.87','M16 3.13a4 4 0 0 1 0 7.75'],situacao:['M8 5h8a7 7 0 0 1 0 14H8A7 7 0 0 1 8 5Z','M8 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6'],editar:['M12 20h9','M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z'],outro:['M5 12h14','M12 5v14']};
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false',class:'icone-admin-dev817'}))svg.setAttribute(k,v);
 for(const desenho of formas[tipo]){const p=document.createElementNS(ns,'path');p.setAttribute('d',desenho);svg.append(p);}
 b.dataset.adminAcao=tipo;b.prepend(svg);
}
function adminMenusDev5(){for(const id of ['acLinhas','func48Lista','func48AvulsosListaDev3'])for(const tr of $(id).querySelectorAll('tr')){const td=tr.lastElementChild;if(!td||td.querySelector('.menu-admin-dev5'))continue;const bs=[...td.querySelectorAll(':scope > button')];if(bs.length<2)continue;const primary=bs.find(b=>b.textContent.trim()==='Editar cadastro')||bs.find(b=>b.textContent.trim()==='Editar acesso')||bs[0];const d=document.createElement('details'),sum=document.createElement('summary'),menu=document.createElement('div');d.className='menu-admin-dev5';sum.textContent='⋮';sum.setAttribute('aria-label','Mais ações do funcionário');sum.title='Mais ações';menu.className='acoes-admin-dev5';const ordem=['Lojas adicionais','Editar acesso','Editar dados','Redefinir senha','Situação'];const pos=b=>{const i=ordem.indexOf(b.textContent.trim());return i<0?ordem.length:i;};for(const b of bs.filter(b=>b!==primary).sort((a,b)=>pos(a)-pos(b))){decorarAcaoAdminDev817(b);menu.append(b);}d.append(sum,menu);td.append(d);d.addEventListener('toggle',()=>{if(!d.open)return;for(const other of document.querySelectorAll('.menu-admin-dev5[open]'))if(other!==d)other.open=false;const r=sum.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.right-menu.offsetWidth))+'px';menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,r.bottom+4))+'px';});menu.addEventListener('click',e=>{if(e.target.closest('button'))d.open=false;});}}
for(const id of ['acLinhas','func48Lista','func48AvulsosListaDev3'])new MutationObserver(adminMenusDev5).observe($(id),{childList:true,subtree:true});document.addEventListener('click',e=>{if(!e.target.closest('.menu-admin-dev5'))for(const d of document.querySelectorAll('.menu-admin-dev5[open]'))d.open=false;if(!e.target.closest('#estMenuDev5'))estMenuDev5.open=false;});document.addEventListener('keydown',e=>{if(e.key==='Escape'){for(const d of document.querySelectorAll('.menu-admin-dev5[open]'))d.open=false;estMenuDev5.open=false;}});

// DEV6: preserve canonical payloads while presenting the original masks.
function tarifaDev6(v){const s=String(v??'').trim();if(!s)return '';if(/^R\$/.test(s)||s.includes(',')){const c=portalMoedaCanonica(s);return c?c.replace('R$ ','').replace(',','.'):s;}return s;}
function mascaraTipoDev6(x){const id=x.id;return ['novoCpf','ed_novoCpf'].includes(id)?'doc':['conta50Cpf','func50Cpf','cadF_cpf'].includes(id)?'cpf':id==='cadF_cnpj'?'cnpj':/^(?:ed_)?novoTelefone$|^(?:conta50|func50)Tel$|^cadF_telefone$/.test(id)?'tel':/^(?:ed_)?end_cep$/.test(id)?'cep':/^estValor|^(?:conta48|func48)(?:Motorista|Ajudante)$|^cadF_tarifa$/.test(id)?'moeda':x.dataset.digitos==='true'?'digitos':null;}
function preparaMascaraDev6(x){const tipo=mascaraTipoDev6(x);if(!tipo)return;const limites={doc:14,cpf:11,cnpj:14,tel:11,cep:8,moeda:11};if(limites[tipo]){x.dataset.maxDigitos=String(limites[tipo]);x.maxLength={doc:18,cpf:14,cnpj:18,tel:15,cep:9,moeda:20}[tipo];x.inputMode=tipo==='moeda'?'decimal':tipo==='tel'?'tel':'numeric';}if(tipo==='moeda'&&/^\d+(?:\.\d{1,2})?$/.test(x.value)){x.value=entMoney.format(Number(x.value));}else if(tipo!=='moeda')aplicaMascaraDev6(x);}
function aplicaMascaraDev6(x){const tipo=mascaraTipoDev6(x);if(!tipo||x.disabled||x.readOnly)return;const digits=x.value.replace(/\D/g,'');const max=Number(x.dataset.maxDigitos||x.maxLength);if(max>0&&digits.length>max){x.setCustomValidity('Valor acima do limite permitido.');return;}x.setCustomValidity('');if(tipo==='doc'){if(digits.length>11){x.value=digits;portalMascaraCNPJ(x);}else portalMascaraCPF(x);}else if(tipo==='cpf')portalMascaraCPF(x);else if(tipo==='cnpj'){x.value=digits;portalMascaraCNPJ(x);}else if(tipo==='tel')portalMascaraTelefone(x);else if(tipo==='cep')portalMascaraCEP(x);else if(tipo==='moeda')x.value=portalMoedaDigitada(x.value);else if(tipo==='digitos')x.value=digits;}
document.addEventListener('input',e=>{if(e.target instanceof HTMLInputElement)aplicaMascaraDev6(e.target);if(['estValorPedido','estValorDevolvido','estNaoPago','estPagamento'].includes(e.target.id))previaEstDev6();});
for(const d of document.querySelectorAll('dialog'))new MutationObserver(()=>{if(d.open)for(const x of d.querySelectorAll('input'))preparaMascaraDev6(x);}).observe(d,{attributes:true,attributeFilter:['open']});
function previaEstDev6(){if($('estNaoPago').checked){$('estPreviaDev6').textContent='Pedido não pago — R$ 0,00.';return;}try{const a=parseEstMoney($('estValorPedido').value),b=parseEstMoney($('estValorDevolvido').value);$('estPreviaDev6').textContent=b.cents>a.cents?'O valor devolvido não pode superar o pedido.':`Valor do pedido: ${entMoney.format(a.cents/100)} · Valor do estorno: ${entMoney.format(b.cents/100)}`;}catch{$('estPreviaDev6').textContent='Informe valores positivos. O valor devolvido não pode superar o pedido.';}}
$('estIntegralDev6').onclick=()=>{if(busy||$('estNaoPago').checked)return;$('estValorDevolvido').value=$('estValorPedido').value;previaEstDev6();};$('estNaoPago').addEventListener('change',previaEstDev6);
// Eligible-refund picker. The server applies the same permissions and pagination as history.
let estOrigemDev6=false,estPagDev6=[null],estNextDev6=null,estBuscaDev6='';
function abrirSeletorEstDev6(){if(busy||!token||!temAcao('criar_estorno'))return;estOrigemDev6=false;estPagDev6=[null];estNextDev6=null;estBuscaDev6='';$('escolherEstBuscaDev6').value='';$('escolherEstLinhasDev6').replaceChildren();$('escolherEstTotalDev6').textContent='';if(!$('escolherEstDev6').open)$('escolherEstDev6').showModal();consultaEstDev6();}
async function consultaEstDev6(){if(busy||!token||!$('escolherEstDev6').open)return;const active=token;setBusy(true);$('escolherEstMsgDev6').textContent='Consultando devoluções elegíveis...';for(const id of ['escolherEstConsultarDev6','escolherEstAntDev6','escolherEstProxDev6'])$(id).disabled=true;$('escolherEstLinhasDev6').replaceChildren();try{const {data}=await post('/rest/v1/rpc/bigmais_exp_historico_dev6',{p_loja:null,p_tipo:'DEV',p_status:'Concluída',p_limite:10,p_antes:estPagDev6.at(-1),p_busca:estBuscaDev6||null,p_elegiveis:true},true);if(active!==token||!$('escolherEstDev6').open)return;if(!Array.isArray(data?.registros)||!Number.isSafeInteger(data.total_filtrado)||data.registros.some(r=>!canRequestEst(r)))throw Error('Resposta de elegibilidade inválida.');estNextDev6=data.proximo_cursor;const frag=document.createDocumentFragment();for(const r of data.registros){const tr=document.createElement('tr');for(const v of [r.protocolo,r.loja,r.pedido])tr.insertCell().textContent=v;const b=document.createElement('button');b.type='button';b.textContent='Selecionar';b.onclick=()=>{if(busy)return;estOrigemDev6=true;$('escolherEstDev6').close();askEst(r,true);};tr.insertCell().append(b);frag.append(tr);}$('escolherEstLinhasDev6').replaceChildren(frag);$('escolherEstMsgDev6').textContent=data.registros.length?'':'Nenhuma devolução elegível encontrada.';$('escolherEstTotalDev6').textContent=`${data.total_filtrado} devolução(ões) elegível(is) · Página ${estPagDev6.length}`;}catch(e){if(token===active)$('escolherEstMsgDev6').textContent=e.message;}finally{setBusy(false);$('escolherEstConsultarDev6').disabled=false;$('escolherEstAntDev6').disabled=estPagDev6.length<2;$('escolherEstProxDev6').disabled=!estNextDev6;}}
$('escolherEstFecharDev6').onclick=()=>{if(!busy)$('escolherEstDev6').close();};$('escolherEstDev6').addEventListener('cancel',e=>{if(busy)e.preventDefault();});$('escolherEstConsultarDev6').onclick=()=>{estBuscaDev6=$('escolherEstBuscaDev6').value.trim();estPagDev6=[null];estNextDev6=null;consultaEstDev6();};$('escolherEstBuscaDev6').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('escolherEstConsultarDev6').click();}});$('escolherEstAntDev6').onclick=()=>{if(!busy&&estPagDev6.length>1){estPagDev6.pop();consultaEstDev6();}};$('escolherEstProxDev6').onclick=()=>{if(!busy&&estNextDev6){estPagDev6.push(estNextDev6);consultaEstDev6();}};
// Separate print window, opened synchronously in the click; no client credentials transferred.
const janelasDev6=new Set();
function fechaJanelasDev6(){for(const w of janelasDev6)try{w.close();}catch{}janelasDev6.clear();}
function abreJanelaDev6(titulo){const w=window.open('','_blank','popup,width=1150,height=850,resizable=yes,scrollbars=yes');if(!w)return null;w.opener=null;janelasDev6.add(w);w.document.title=titulo;w.document.body.textContent='Preparando documento...';return w;}
function preencheJanelaDev6(w,source,titulo){if(w.closed)throw Error('Janela fechada. Gere novamente.');const d=w.document;d.title=titulo;const m=d.createElement('meta');m.name='viewport';m.content='width=device-width, initial-scale=1';d.head.append(m);for(const link of document.querySelectorAll('link[rel="stylesheet"]')){const l=d.createElement('link');l.rel='stylesheet';l.href=link.href;d.head.append(l);}const css=d.createElement('link');css.rel='stylesheet';css.href=new URL('global/css/impressao-dev6.css?v=dev8',document.baseURI).href;d.head.append(css);d.body.className='janela-impressao-dev6';const bar=d.createElement('div');bar.className='barra-impressao-dev6';for(const [txt,fn] of [['Imprimir / Salvar PDF',()=>w.print()],['Fechar',()=>w.close()]]){const b=d.createElement('button');b.type='button';b.textContent=txt;b.addEventListener('click',fn);bar.append(b);}const clone=d.importNode(source,true);clone.hidden=false;for(const x of clone.querySelectorAll('.actions,.paginacao-dev,[data-paginar-interno]>.paginacao-dev'))x.remove();for(const x of clone.querySelectorAll('.fora-pagina-dev'))x.classList.remove('fora-pagina-dev');d.body.replaceChildren(bar,clone);w.focus();}
$('rh-email').addEventListener('cancel',e=>{e.preventDefault();$('rh-fechar').click();});


// DEV7 — Named permission profiles are persistent assignments, not labels inferred from an action set.
function podeCadastrarEntDev7(){return acCan54('cadastrar_usuarios')&&(acRoot54()||temAcao('alterar_tarifas'));}
function perfilNomeDev7(r){return r.perfil==='admin'?'Administrador':r.modelo_nome?`${r.modelo_nome}${r.acoes_extras?.length?' + '+r.acoes_extras.length+' extra(s)':''}${r.modelo_atualizado?' (atualização disponível)':''}`:'Sem perfil vinculado';}
let modeloPaginaDev7=0;
function atualizarFiltroModelo(){modeloPaginaDev7=0;if(modelData)modelRender();}
$('modeloStatusFiltro').addEventListener('change',atualizarFiltroModelo);
$('modeloBuscaFiltro').addEventListener('input',atualizarFiltroModelo);
$('modeloLimparFiltro').addEventListener('click',()=>{$('modeloStatusFiltro').value='true';$('modeloBuscaFiltro').value='';atualizarFiltroModelo();});
let perfisEditorDev7=[];
async function acOpen(r=null,escolher=false,central=false){
 if(busy||!acAdmin()||!acData)return;
 const active=token;perfisEditorDev7=[];setBusy(true);
 try{const d=await modelFetch();if(token!==active)return;perfisEditorDev7=d.modelos;}
 catch(e){if(token===active){acMessage('Não foi possível carregar os perfis: '+e.message,true);if(central)$('funcCentralMsg').textContent='Não foi possível carregar os perfis: '+e.message;}return;}
 finally{setBusy(false);}
 if(token!==active||$('painelAcessos').hidden)return;
 if(central&&(!$('func48Editor').open||func48Ctx?.row.auth_id!==r?.auth_id))return;acOpenBaseDev7(r,central);if(escolher&&$('acDialog').open)$('acModeloDev7').focus();
}
function montarEscolhaPerfilDev7(r){
 const sel=$('acModeloDev7');sel.replaceChildren(new Option('Sem perfil vinculado (manual)',''));
 for(const m of perfisEditorDev7.filter(m=>m.ativo&&m.acoes.every(acGrant54)))sel.add(new Option(m.nome,m.id));
 acCtx.modelo=null;
 if(r?.modelo_id&&Array.isArray(r.modelo_base_acoes)&&modelUuid(r.modelo_revisao)){
  if(!Array.from(sel.options).some(x=>x.value===r.modelo_id))sel.add(new Option(r.modelo_nome+' (inativo ou restrito)',r.modelo_id));
  sel.value=r.modelo_id;
  acCtx.modelo={id:r.modelo_id,revisao:r.modelo_revisao,acoes:r.modelo_base_acoes.slice(),nome:r.modelo_nome,base:r.perfil};
 }
}
function regrasModeloDev7(){
 if(!acCtx)return;
 const adm=$('acPerfil').value==='admin',m=acCtx.modelo,perm=acCan54('gerenciar_perfis')&&acCan54('editar_usuarios');
 $('acModeloWrapDev7').hidden=adm;$('acModeloDev7').disabled=adm||!perm;
 $('acPadrao').disabled=adm||!perm||!m||!perfisEditorDev7.some(x=>x.id===m.id&&x.ativo&&x.acoes.every(acGrant54));
 if(m&&!adm){for(const k of m.acoes){const cb=$('acP_'+k);if(cb){cb.checked=true;cb.disabled=true;}}}
 for(const k of acKeys){const cb=$('acP_'+k);if(!cb)continue;const inherited=!!m&&!adm&&m.acoes.includes(k);cb.closest('label').classList.toggle('permissao-base-dev7',inherited);cb.closest('label').title=inherited?'Permissão herdada do perfil':'';}
 const extras=m?acSelected().filter(k=>!m.acoes.includes(k)):[];
 const atual=m&&perfisEditorDev7.find(x=>x.id===m.id);
 $('acModeloNotaDev7').textContent=m?`${m.acoes.length} permissões do perfil (marcadas em verde) · ${extras.length} adicionais neste funcionário.${atual&&atual.revisao!==m.revisao?' O perfil foi alterado; use Reaplicar para atualizar a base.':''}`:'Escolha um perfil para herdar as permissões ou configure manualmente.';
}
function aplicarEscolhaDev7(reaplicar=false){
 if(!acCtx||!acCan54('gerenciar_perfis')||!acCan54('editar_usuarios'))return;
 const id=$('acModeloDev7').value,old=acCtx.modelo;
 if(!id){acCtx.modelo=null;acRules();return;}
 const m=perfisEditorDev7.find(x=>x.id===id&&x.ativo&&x.acoes.every(acGrant54));if(!m){$('acModeloDev7').value=old?.id||'';return;}
 const extras=old?acSelected().filter(k=>!old.acoes.includes(k)):[];
 if(reaplicar||old?.id!==id||old?.revisao!==m.revisao){acCtx.modelo={...m,acoes:m.acoes.slice()};$('acPerfil').value=m.base;acApply([...new Set([...m.acoes,...extras])]);}
}
$('acModeloDev7').addEventListener('change',()=>aplicarEscolhaDev7());
$('modeloAntDev7').onclick=()=>{if(!busy&&modeloPaginaDev7>0&&modelData){modeloPaginaDev7--;modelRender();}};
$('modeloProxDev7').onclick=()=>{if(!busy&&modelData&&(modeloPaginaDev7+1)*8<modelFiltered().length){modeloPaginaDev7++;modelRender();}};
// New operational accounts: explicit base selection and optional individual extras.
function contaAcoesDev7(){return acKeys.filter(k=>$('novoP7_'+k)?.checked);}
function regrasContaDev7(){
 const m=conta48Modelos.find(x=>x.id===$('conta46Perfil').value);
 for(const k of acKeys){const cb=$('novoP7_'+k);if(!cb)continue;cb.disabled=acPriv.includes(k)||!acGrant54(k)||!!m?.acoes.includes(k);if(m?.acoes.includes(k))cb.checked=true;cb.closest('label').classList.toggle('permissao-base-dev7',!!m?.acoes.includes(k));}
 solDeps48('novoP7_',false);cadPermissionDeps('novoP7_',false);adminDeps54('novoP7_',false);
 if(acDep.some(k=>$('novoP7_'+k)?.checked)){const cb=$('novoP7_consultar_entregas');if(cb){cb.checked=true;cb.disabled=true;}}
 // Dependencies must not inadvertently unlock permissions inherited from a model.
 for(const k of acKeys){const cb=$('novoP7_'+k);if(cb&&(acPriv.includes(k)||!acGrant54(k)||m?.acoes.includes(k)))cb.disabled=true;}
}
function renderContaAcoesDev7(){
 const root=$('contaExtrasDev7');root.replaceChildren();const m=conta48Modelos.find(x=>x.id===$('conta46Perfil').value);
 for(const [name,actions] of acGroups){const fs=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=name;fs.append(legend);for(const [k,n] of actions){const label=document.createElement('label'),cb=document.createElement('input'),text=document.createElement('span');label.className='acCheck';cb.type='checkbox';cb.id='novoP7_'+k;cb.checked=!!m?.acoes.includes(k);text.textContent=n;label.append(cb,text);cb.addEventListener('change',regrasContaDev7);fs.append(label);}root.append(fs);}
 regrasContaDev7();
}
$('conta46Perfil').addEventListener('change',renderContaAcoesDev7);
// Inherit text exactly; a nonstandard reason gets a temporary select option, editable via the original choices.
function herdarEstDev7(dev){const sel=$('estMotivo'),motivo=typeof dev.motivo==='string'?dev.motivo.trim():'';if(motivo){if(!Array.from(sel.options).some(o=>o.value===motivo)){const opt=new Option(motivo,motivo);opt.dataset.herdadoDev7='true';sel.add(opt);}sel.value=motivo;}$('estObs').value=typeof dev.observacao==='string'?dev.observacao:'';}
function telefoneDev7(raw){const s=String(raw??''),d=s.replace(/\D/g,'');return d.length===11?`(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`:d.length===10?`(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`:s;}
function organizarDetalhesDev7(root,dl,o){
 const grupos=[['Identificação',['Protocolo','Data','Tipo','Status','Loja','CNPJ da loja','Pedido','Solicitante']],['Cliente e recebimento',['Cliente','CPF/CNPJ','Telefone','Recebimento','Endereço']],['Dados fiscais e financeiros',['Devolução vinculada','NF do pedido','NF devolução','SEQ','Forma de pagamento','Valor do pedido','Valor devolvido','Valor estorno','Proteção financeira']],['Motivo e observação',['Motivo','Observação','Motivo cancelamento']]];
 const itens=new Map();for(let i=0;i<dl.children.length;i+=2)itens.set(dl.children[i].textContent,[dl.children[i],dl.children[i+1]]);
 for(const [titulo,campos] of grupos){const box=document.createElement('section'),lista=document.createElement('dl');box.className='detalhe-bloco-dev7';for(const k of campos){const a=itens.get(k);if(a){lista.append(...a);itens.delete(k);}}if(lista.children.length){doc53Text('h3',titulo,box);box.append(lista);root.append(box);}}
 if(o.tipo!=='EST'){const box=document.createElement('section');box.className='detalhe-bloco-dev7';doc53Text('h3','Produtos',box);doc53Text('p','Compra inteira: '+(o.compraInteira?'Sim':'Não'),box);for(const item of o.produtos||[])doc53Text('p',[item.sku,item.descricao,item.quantidade,item.unidade].filter(Boolean).join(' · '),box);root.append(box);itens.delete('Compra inteira');}
 if(itens.size){const box=document.createElement('section'),lista=document.createElement('dl');box.className='detalhe-bloco-dev7';for(const a of itens.values())lista.append(...a);box.append(lista);root.append(box);}
}
async function copiarCodigoDev7(){
 const input=$('codigo51Valor'),status=$('codigo51StatusDev7');if(!$('codigo51').open||!input.value)return;
 let ok=false;try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(input.value);ok=true;}}catch{}
 if(!ok){input.focus();input.select();try{ok=document.execCommand('copy')===true;}catch{}}
 $('codigo51Copiar').textContent=ok?'Código copiado':'Copiar código';status.textContent=ok?'Código copiado para a área de transferência.':'Código selecionado. Pressione Ctrl+C ou copie pelo menu do navegador.';
}
// A scrollable modal is the only vertical scroll surface while open. Close menus when the page moves.
window.addEventListener('scroll',e=>{if(e.target.closest?.('.acoes-admin-dev5'))return;for(const d of document.querySelectorAll('.menu-admin-dev5[open]'))d.open=false;},{capture:true,passive:true});
window.addEventListener('resize',()=>{for(const d of document.querySelectorAll('.menu-admin-dev5[open]'))d.open=false;});
new MutationObserver(()=>syncEntEditor()).observe($('painelEntregas'),{attributes:true,attributeFilter:['hidden']});

// Calculadora independente incorporada: o portal e seus dados continuam na mesma página.
const horasPortal605={abertura:null,timer:null,origem:null,sequencia:0};
function fecharHorasPortal(){
 const d=$('horasPortalDialog'),f=$('horasPortalFrame'),h=horasPortal605;
 clearTimeout(h.timer);h.timer=null;h.abertura=null;delete d.dataset.horasEstado;d.removeAttribute('aria-busy');
 if(d.open)d.close();
 f.removeAttribute('src');f.setAttribute('aria-hidden','true');f.tabIndex=-1;
 const origem=h.origem;h.origem=null;
 if(origem?.isConnected)origem.focus({preventScroll:true});
}
function falhaHorasPortal605(){
 const d=$('horasPortalDialog'),h=horasPortal605;
 if(!d.open||d.dataset.horasEstado!=='carregando')return;
 clearTimeout(h.timer);h.timer=null;h.abertura=null;d.dataset.horasEstado='erro';d.removeAttribute('aria-busy');
 $('horasPortalEstado').textContent='Não foi possível carregar o Cálculo de Horas. Tente novamente ou volte ao portal.';
 $('horasPortalTentar').hidden=false;$('horasPortalFechar').textContent='← Voltar ao Portal';
 $('horasPortalFrame').removeAttribute('src');
}
function carregarHorasPortal605(){
 const d=$('horasPortalDialog'),f=$('horasPortalFrame'),h=horasPortal605;
 clearTimeout(h.timer);h.abertura=String(++h.sequencia);
 d.dataset.horasEstado='carregando';d.setAttribute('aria-busy','true');
 $('horasPortalEstado').textContent='Carregando Cálculo de Horas…';
 $('horasPortalTentar').hidden=true;$('horasPortalFechar').textContent='Cancelar';
 f.setAttribute('aria-hidden','true');f.tabIndex=-1;
 const url=new URL('./horas/index.html',location.href);url.searchParams.set('incorporado','1');
 url.searchParams.set('v',document.querySelector('meta[name="portal-versao"]')?.content||'v6.0.10');
 url.searchParams.set('abertura',h.abertura);
 const id=h.abertura;h.timer=setTimeout(()=>{if(h.abertura===id)falhaHorasPortal605();},15000);
 f.src=url.href;
}
function abrirHorasPortal(origem){
 const d=$('horasPortalDialog');if(d.open)return;
 horasPortal605.origem=origem||document.activeElement;carregarHorasPortal605();d.showModal();
}
document.addEventListener('click',e=>{
 const a=e.target.closest?.('a[href]');if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||a.target==='_blank')return;
 if(a.href!==new URL('./horas/index.html',location.href).href)return;
 if(typeof $('horasPortalDialog').showModal!=='function')return;
 e.preventDefault();abrirHorasPortal(a);
});
$('horasPortalFechar').addEventListener('click',fecharHorasPortal);
$('horasPortalTentar').addEventListener('click',()=>{if($('horasPortalDialog').open&&$('horasPortalDialog').dataset.horasEstado==='erro')carregarHorasPortal605();});
$('horasPortalDialog').addEventListener('cancel',e=>{e.preventDefault();fecharHorasPortal();});
window.addEventListener('message',e=>{
 const d=$('horasPortalDialog'),f=$('horasPortalFrame'),h=horasPortal605;
 if(e.origin!==location.origin||e.source!==f.contentWindow||!d.open||!h.abertura||e.data?.abertura!==h.abertura)return;
 if(e.data.tipo==='bigmais:horas:atividade'&&d.dataset.horasEstado==='pronto'){atividadeSessao606();return;}
 if(e.data.tipo==='bigmais:horas:pronto'&&d.dataset.horasEstado==='carregando'){
  clearTimeout(h.timer);h.timer=null;d.dataset.horasEstado='pronto';d.removeAttribute('aria-busy');
  f.removeAttribute('aria-hidden');f.tabIndex=0;f.focus({preventScroll:true});
 }else if(e.data.tipo==='bigmais:horas:erro')falhaHorasPortal605();
 else if(e.data.tipo==='bigmais:horas:voltar')fecharHorasPortal();
});

// Inicialização dos fluxos operacionais restaurados.
async function iniciarPortalDev84(){
  try{
    iniciarOperacionalDev8();
    await restaurarSessaoDev83();
    // A restauração seleciona o módulo autorizado antes de liberar a primeira tela.
    visual58();
  }catch(e){
    console.error('Falha ao iniciar o portal',e);
    $('inicializacaoTextoDev84').textContent='Não foi possível iniciar o portal. Recarregue a página.';
    return;
  }
  $('inicializacaoDev84').hidden=true;
  document.body.removeAttribute('data-inicializando');
}
// Revisão 6 — atualização de dados sem navegar ou recarregar a página.


function moduloAtualizacao6(){
 if(!token||!$('acesso').hidden)return null;
 if(minMode&&!$('painelMinhas').hidden)return 'min';
 if($('portal').hidden)return null;
 if(!$('painelSolicitacoes').hidden&&temAcao('consultar'))return 'sol';
 if(!$('painelEntregas').hidden&&temAcao('consultar_entregas')&&entAcesso!==false)return 'ent';
 if(!$('painelAcessos').hidden&&(acAdmin()||cadAdmin()))return 'ac';
 return null;
}
function sessaoAtualizacao6(){if(atualizacao6.sessao!==token){atualizacao6.sessao=token;atualizacao6.ultimas.clear();atualizacao6.ultimaTentativa.clear();}}
function sincronizarAtualizacao6(){sessaoAtualizacao6();if(eventos7.sessao!==token)conectarEventos7();const m=moduloAtualizacao6(),btn=$('atualizarDados6'),s=$('statusAtualizacao6');$('barraAtualizacaoDados6').hidden=!m;btn.disabled=busy||atualizacao6.emCurso;const data=atualizacao6.ultimas.get(m);s.textContent=atualizacao6.emCurso?'Atualizando dados…':eventos7.pendentes.has(m)?'Novos dados disponíveis. Clique em Atualizar dados.':data?'Última atualização: '+data.toLocaleTimeString('pt-BR'):'Atualize os dados sem recarregar a página.';}
function registrarAtualizacao6(m){sessaoAtualizacao6();atualizacao6.ultimas.set(m,new Date());atualizacao6.ultimaTentativa.set(m,Date.now());if(!atualizacao6.emCurso)sincronizarAtualizacao6();}
function filtrosIguais6(a,b,chaves){return !!a&&!!b&&chaves.every(k=>(a[k]??null)===(b[k]??null));}
function filtrosEntregaPendentes6(){if(!entFilters)return false;try{const q=$('entBuscaHistoricoDev2').value.trim(),id=entFilters.p_entregador_id;const esperado=id?histPeopleDev2.get(id)||id:'';return !filtrosIguais6(entReadFilters(),entFilters,['p_inicio','p_fim','p_loja','p_entregador_id'])||!!q!==!!id||(id&&normEnt59(q)!==normEnt59(esperado)&&q!==id&&normEnt59(q)!==normEnt59(esperado.split(' · ').at(-1)));}catch{return true;}}
function bloqueioAtualizacao6(m,auto){
 if(!m||busy||atualizacao6.emCurso||document.body.hasAttribute('data-inicializando'))return 'Há uma operação em andamento.';
 if(document.querySelector('dialog[open]:not(.inline57)')||document.querySelector('details[open]')||(m==='ent'&&(entEditor?.uncertain||entEditor?.original)))return 'Conclua a edição ou feche a janela antes de atualizar.';
 if(auto&&m==='ent'&&entEditor?.rascunhoAtualizacao6)return 'Atualização automática adiada.';
 if(auto&&(document.visibilityState!=='visible'||navigator.onLine===false||document.activeElement?.matches('input,select,textarea,[contenteditable=true]')))return 'Atualização automática adiada.';
 if(m==='sol'&&filtrosPendentes59()||m==='ent'&&filtrosEntregaPendentes6()||m==='min'&&minFilters&&!filtrosIguais6({p_inicio:$('minInicio').value,p_fim:$('minFim').value},minFilters,['p_inicio','p_fim']))return 'Há filtros pendentes. Clique em Buscar ou Consultar para aplicar.';
 return '';
}
async function atualizarAdmin6(active){let ok=true;const ainda=()=>token===active&&moduloAtualizacao6()==='ac';
 if(acAdmin()){
  const base=await acLoadBaseDev3(true);if(!base||!ainda())return false;
  if(acRoot54()){ok=(await func48Open(true))===true&&ok;if(!ainda())return false;ok=(await carregarUsuariosImportadosDev89(true))===true&&ok;}
  if(!ainda())return false;if(acCan54('redefinir_senhas'))ok=(await carregarFila819(true))===true&&ok;
 }
 for(const t of cadTipos){if(!ainda())return false;if(cadVisivel(t))ok=(await cadLoad(t,true))===true&&ok;}
 if(!ainda())return false;if(acCan54('gerenciar_perfis'))ok=(await modelOpen(true))===true&&ok;
 return ok;
}
async function atualizarDados6(auto=false){
 sessaoAtualizacao6();const m=moduloAtualizacao6(),status=$('statusAtualizacao6'),bloqueio=bloqueioAtualizacao6(m,auto);
 if(bloqueio){if(!auto&&m)status.textContent=bloqueio;return false;}
 const agora=Date.now(),haviaEvento=eventos7.pendentes.delete(m);
 atualizacao6.ultimaTentativa.set(m,agora);atualizacao6.emCurso=true;const active=token;sincronizarAtualizacao6();status.textContent='Atualizando dados…';let ok=false;
 try{
  if(m==='ac')ok=await atualizarAdmin6(active);
  else if(m==='ent'){
   if(!entFilters){resolveHistDev2();ok=await entQuery(entReadFilters(),[null],null,true);}
   else ok=await entQuery({...entFilters},entCursors.slice(),null,true);
  }else{
   setBusy(true);
   try{if(m==='sol')await page(filters?{...filters}:currentFilters(),cursors.slice());else await minPage(minFilters?{...minFilters}:minReadFilters(),minCursors.slice());ok=token===active;}
   finally{setBusy(false);}
  }
 }catch(e){if(token===active){if(e.status===401){clearSession();msg('Sessão encerrada. Entre novamente.',true);}else if(e.status===403||e.code==='42501'){if(m==='min'){clearSession();msg('Acesso individual indisponível. Entre novamente.',true);}else if(m==='sol'){$('linhas').replaceChildren();for(const id of ['total','solAndamento59','solConcluidas59','solCanceladas59','solTotalFiltro59','pagina'])$(id).textContent='—';filters=null;cursors=[null];next=null;msg('Consulta não autorizada.',true);}}}}
 finally{atualizacao6.emCurso=false;if(token===active&&ok)registrarAtualizacao6(m);if(token===active&&!ok&&haviaEvento)eventos7.pendentes.add(m);sincronizarAtualizacao6();if(token===active&&!ok&&moduloAtualizacao6()===m)status.textContent='Não foi possível atualizar todos os dados. Tente novamente.';}
 return ok&&token===active;
}
for(const tipo of ['input','change'])$('entEditorForm').addEventListener(tipo,e=>{if(e.isTrusted&&entEditor)entEditor.rascunhoAtualizacao6=true;});
$('atualizarDados6').addEventListener('click',()=>{eventos7.tentativas=0;conectarEventos7();atualizarDados6(false);});
const obsAtualizacao6=new MutationObserver(sincronizarAtualizacao6);for(const id of ['acesso','portal','painelSolicitacoes','painelEntregas','painelAcessos','painelMinhas','painelHome54'])obsAtualizacao6.observe($(id),{attributes:true,attributeFilter:['hidden']});
// r7: nenhuma consulta de dados por tempo, foco ou retorno de conexão.
// Botão de administração existente usa a mesma rotina, sem reiniciar a paginação.
$('acAtualizar').removeEventListener('click',adminRefreshDev3);$('acAtualizar').addEventListener('click',()=>atualizarDados6(false));
// O botão de solicitações agora preserva a página, em vez de retornar à primeira.
// Notificações privadas: o servidor envia somente uma indicação de módulo alterado.
// As consultas continuam usando as RPCs existentes, com a sessão e o escopo atuais.
const eventos7={socket:null,sessao:null,heartbeat:null,reconectar:null,debounce:null,pendentes:new Set(),tentativas:0,ref:0,join:null,heartbeatRef:null,pronto:false};
function encerrarEventos7(){
 const e=eventos7;clearTimeout(e.heartbeat);clearTimeout(e.reconectar);clearTimeout(e.debounce);
 const ws=e.socket;e.socket=null;e.sessao=null;e.pronto=false;e.join=null;e.heartbeatRef=null;e.pendentes.clear();e.tentativas=0;
 if(ws)try{ws.close(1000,'sessao encerrada');}catch{}
}
function uidEventos7(jwt){try{const b=jwt.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');const sub=JSON.parse(atob(b)).sub;return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(sub)?sub.toLowerCase():null;}catch{return null;}}
function sinalDados7(m){
 if(!['sol','ent','min','ac'].includes(m)||!token)return;
 eventos7.pendentes.add(m);if(m!==moduloAtualizacao6())return;
 // Agrupa alterações próximas: não é uma consulta periódica.
 clearTimeout(eventos7.debounce);eventos7.debounce=setTimeout(async()=>{
  const atual=moduloAtualizacao6();if(!atual||!eventos7.pendentes.has(atual))return;
  if(bloqueioAtualizacao6(atual,true)) {if(!atualizacao6.emCurso)$('statusAtualizacao6').textContent='Novos dados disponíveis. Clique em Atualizar dados quando terminar a edição.';return;}
  if(!await atualizarDados6(true)&&token){eventos7.pendentes.add(atual);if(moduloAtualizacao6()===atual)$('statusAtualizacao6').textContent='Novos dados disponíveis. Clique em Atualizar dados.';}
 },400);
}
function conectarEventos7(){
 const e=eventos7;if(e.sessao!==token){encerrarEventos7();e.sessao=token;}
 const uid=uidEventos7(token);if(!uid||!token||!window.WebSocket||e.socket||e.reconectar||navigator.onLine===false)return;
 const sessao=token,topico='realtime:bigmais-r7:'+uid;
 let ws;try{const url=new URL(BASE.replace(/^https:/,'wss:')+'/realtime/v1/websocket');url.searchParams.set('apikey',EDGE_PUBLIC_KEY);url.searchParams.set('vsn','1.0.0');ws=new WebSocket(url.href);}catch{return;}
 e.socket=ws;e.pronto=false;const atual=()=>e.socket===ws&&token===sessao;
 const enviar=(topic,event,payload)=>{if(!atual()||ws.readyState!==1)return null;const ref=String(++e.ref);ws.send(JSON.stringify({topic,event,payload,ref}));return ref;};
 const manterConexao=()=>{clearTimeout(e.heartbeat);e.heartbeat=setTimeout(()=>{if(!atual())return;if(e.heartbeatRef!==null){ws.close(4000,'heartbeat sem resposta');return;}e.heartbeatRef=enviar('phoenix','heartbeat',{});manterConexao();},25000);};
 ws.onopen=()=>{if(!atual())return;e.join=enviar(topico,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{key:''},postgres_changes:[],private:true},access_token:sessao});manterConexao();};
 ws.onmessage=ev=>{if(!atual())return;let d;try{d=JSON.parse(ev.data);}catch{return;}if(d.event==='phx_reply'&&d.topic==='phoenix'&&d.ref===e.heartbeatRef){e.heartbeatRef=null;return;}
  if(d.topic!==topico)return;
  if(d.event==='phx_reply'&&d.ref===e.join){if(d.payload?.status==='ok'){e.pronto=true;e.tentativas=0;}else ws.close(4001,'canal indisponivel');return;}
  if(d.event==='phx_error'||d.event==='phx_close'){ws.close(4002,'canal encerrado');return;}
  if(e.pronto&&d.event==='broadcast'&&d.payload?.event==='dados_alterados')sinalDados7(d.payload.payload?.modulo);
 };
 ws.onerror=()=>{if(atual())try{ws.close();}catch{}};
 ws.onclose=()=>{if(!atual())return;clearTimeout(e.heartbeat);e.heartbeatRef=null;e.socket=null;e.pronto=false;e.join=null;
  // Reconexão do canal, não consulta de dados. Limita tentativas até ação do usuário ou reconexão da rede.
  if(++e.tentativas<=3&&navigator.onLine!==false){e.reconectar=setTimeout(()=>{e.reconectar=null;conectarEventos7();},Math.min(30000,1000*2**e.tentativas));}
 };
}
window.addEventListener('online',()=>{eventos7.tentativas=0;conectarEventos7();});
window.addEventListener('pagehide',encerrarEventos7);
window.addEventListener('pageshow',e=>{if(e.persisted)conectarEventos7();});

iniciarPortalDev84();
