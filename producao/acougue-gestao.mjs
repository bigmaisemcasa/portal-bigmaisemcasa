import { noPeriodoAcougue, opcoesPeriodoAcougue } from './acougue-periodo.mjs?v=2';
// Gestão do açougue. Nenhuma informação de cliente ou catálogo fictício.
// Mantém três casas decimais no peso, com a vírgula deslocando-se à digitação.
export function mascararQuantidadeAvulsa(valor,unidade) {
  const digitos=String(valor??'').replace(/\D/g,'').replace(/^0+(?=\d)/,'').slice(0,unidade==='KG'?14:11);
  if(!digitos)return '';
  if(unidade!=='KG')return digitos;
  const n=digitos.padStart(4,'0');
  return n.slice(0,-3)+','+n.slice(-3);
}
// Resultado da etapa operacional, não do pedido comercial.
export function resultadoItemAcougue(i){
  if(i.pedido_retirado===true)return 'revisao';
  const ss=i.sugestoes||[];
  if(i.situacao_separacao==='CANCELADA'||i.situacao_separacao==='REVISAR')return 'revisao';
  if(i.situacao_separacao==='SEPARADO')return 'atendido';
  if(ss.some(s=>s.situacao==='PREPARADO'))return 'substituido';
  if(ss.some(s=>s.situacao==='PENDENTE'&&(s.decisao_cliente!=='APROVADA'||s.quantidade_autorizada==null)))return 'cliente';
  if(ss.some(s=>s.situacao==='PENDENTE'&&s.decisao_cliente==='APROVADA'))return 'liberado';
  if(i.situacao_separacao==='DIVERGENCIA')return 'falta';
  return 'pendente';
}
// Relatório de conferência: originais e alternativas em linhas independentes.
export function linhasRelatorioAcougue(originais,avulsas){
  const linhas=[];
  const dados=i=>({loja:i.loja||'—',separador:i.separador||'Não identificado',pedido:String(i.pedido_id||'—'),designacao:i.designacao_id?String(i.designacao_id):'Avulsa'});
  for(const i of originais){
    const qtd=i.quantidade_separada, estado=i.situacao_separacao;
    const situacao=estado==='SEPARADO'?'Preparado':estado==='DIVERGENCIA'?(Number(qtd)>0?'Parcial':'Indisponível'):estado==='CANCELADA'?(i.pedido_retirado===true?'Retirado':'Cancelado'):estado==='REVISAR'?'Em revisão':estado==='NAO_ELEGIVEL'?'Não elegível':estado==='EM_SEPARACAO'?'Em preparo':'Pendente';
    linhas.push({...dados(i),origem:'Original',descricao:i.descricao||'—',unidade:i.unidade_designada,designado:i.quantidade_designada,preparado:qtd??null,situacao});
    for(const alt of i.sugestoes||[]){
      const autorizado=alt.quantidade_autorizada??null;
      const status=alt.decisao_cliente==='RECUSADA'?'Recusada':alt.situacao==='PREPARADO'?'Preparado':alt.situacao==='INDISPONIVEL'?'Indisponível':i.pedido_retirado===true?'Retirado':alt.decisao_cliente==='APROVADA'&&autorizado!=null?'Pendente':'Aguardando cliente';
      linhas.push({...dados(i),origem:'Alternativa',descricao:alt.descricao||'—',unidade:alt.unidade,designado:autorizado??alt.quantidade??null,preparado:status==='Preparado'?(autorizado??alt.quantidade??null):status==='Indisponível'||status==='Recusada'?0:null,situacao:status});
    }
  }
  for(const a of avulsas){
    const situacao=a.situacao==='PREPARADO'?'Preparado':a.situacao==='INDISPONIVEL'?'Indisponível':'Pendente';
    linhas.push({...dados(a),designacao:'Avulsa',origem:'Avulsa',descricao:a.descricao||'—',unidade:a.unidade,designado:a.quantidade,preparado:situacao==='Preparado'?a.quantidade:situacao==='Indisponível'?0:null,situacao});
  }
  const cmp=(a,b)=>String(a).localeCompare(String(b),'pt-BR',{numeric:true});
  return linhas.sort((a,b)=>cmp(a.loja,b.loja)||cmp(a.separador,b.separador)||(a.designacao==='Avulsa'&&b.designacao!=='Avulsa'?1:b.designacao==='Avulsa'&&a.designacao!=='Avulsa'?-1:cmp(a.designacao,b.designacao))||cmp(a.pedido,b.pedido));
}
// Designações são independentes, mesmo quando compartilham pedidos.
export function agruparRelatorioAcougue(linhas){
  const grupos=new Map();
  for(const i of linhas){
    const chave=JSON.stringify([i.loja,i.separador,i.designacao]);
    if(!grupos.has(chave))grupos.set(chave,{loja:i.loja,separador:i.separador,designacao:i.designacao,linhas:[]});
    grupos.get(chave).linhas.push(i);
  }
  return [...grupos.values()];
}
export function resumoRelatorioAcougue(linhas){
  return {designacoes:new Set(linhas.filter(i=>i.origem==='Original').map(i=>i.designacao)).size,originais:linhas.filter(i=>i.origem==='Original').length,alternativas:linhas.filter(i=>i.origem!=='Original').length,preparados:linhas.filter(i=>i.situacao==='Preparado').length,faltas:linhas.filter(i=>['Indisponível','Parcial'].includes(i.situacao)).length,pendentes:linhas.filter(i=>['Pendente','Em preparo','Aguardando cliente'].includes(i.situacao)).length,outras:linhas.filter(i=>['Recusada','Cancelado','Retirado','Em revisão','Não elegível'].includes(i.situacao)).length};
}
export function abrirGestaoAcougue({host,atual,validarServidor,pedidoInicial=''}) {
  const el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;return n;};
  const bot=(t,f,cls='sec')=>{const n=el('button',t,cls);n.type='button';n.onclick=f;return n;};
  const root=el('div',null,'gestao-acougue');
  const cab=el('section',null,'painel'), h=el('h2','Gestão do açougue'), form=el('form',null,'gestao-acougue-filtros'), input=el('input');
  input.placeholder='Número do pedido';input.inputMode='numeric';input.maxLength=24;input.value=pedidoInicial;input.setAttribute('aria-label','Número do pedido');
  const buscar=bot('Pesquisar',()=>carregar()), limpar=bot('Limpar',()=>{input.value='';situacao.value='';periodo.value='hoje';carregar();});
  const situacao=el('select');situacao.setAttribute('aria-label','Situação do atendimento');
  const categorias={cliente:'Aguardando cliente',falta:'Indisponível / parcial',liberado:'Alternativa liberada',pendente:'Pendente de preparo',atendido:'Original preparado',substituido:'Alternativa preparada',revisao:'Revisão / cancelamento'};
  for(const [v,t] of [['','Todas as situações'],...Object.entries(categorias)]){const o=el('option',t);o.value=v;situacao.append(o);}situacao.onchange=()=>render();
  const urlPainel=new URL('./coletor/acougue.html?modo=acougue',document.baseURI).href;
  function botaoAbrirPainel(t){
    const b=bot(t,()=>window.open(urlPainel,'_blank','noopener,noreferrer'),'sec gestao-acougue-acesso gestao-acougue-abrir');
    const icone=el('span','↗','gestao-acougue-icone-externo');icone.setAttribute('aria-hidden','true');b.append(icone);
    b.setAttribute('aria-label',t+' do açougue em nova guia');return b;
  }
  const acesso=botaoAbrirPainel('Abrir painel');
  const qr=bot('QR Code para tablet',abrirQR,'sec gestao-acougue-acesso');qr.setAttribute('aria-haspopup','dialog');
  const periodo=el('select');periodo.setAttribute('aria-label','Previsão de entrega ou retirada');
  for(const [v,t] of opcoesPeriodoAcougue){const o=el('option',t);o.value=v;periodo.append(o);}periodo.value='hoje';periodo.onchange=()=>render();
  const notaPeriodo=el('p','','nota');
  const status=el('p','','nota'), feedback=el('p','','nota'), resultado=el('div',null,'gestao-acougue-pedidos');status.setAttribute('role','status');feedback.setAttribute('role','status');feedback.hidden=true;
  form.append(label('Previsão de entrega / retirada',periodo),input,situacao,buscar,limpar);form.onsubmit=e=>{e.preventDefault();carregar();};
  const nova=bot('Nova sugestão avulsa',()=>enviar(),'');nova.hidden=true;
  const relatorio=bot('Relatório de conferência',abrirRelatorio);
  const acoes=el('div',null,'gestao-acougue-acoes');acoes.append(nova,relatorio,qr,acesso);
  cab.append(h,el('p','Confira o que foi preparado, trate faltas com o cliente e libere alternativas autorizadas.','nota'),form,notaPeriodo,acoes);
  root.append(cab,status,feedback,resultado);host.replaceChildren(root);
  let fechado=false,busy=false,decidindo=false,versaoConsulta=0,dialogo=null,timer=null,rows=[],avulsas=[],lojas=[],destinatarios=[],podeEnviar=false,filtro='';
  const vivo=()=>!fechado&&atual();
  const req=(op,dados)=>validarServidor({op:'gestao_acougue_'+op,dados},AbortSignal.timeout(35000));
  const estados={DESIGNADO:'Pendente',SEPARADO:'Preparado',DIVERGENCIA:'Indisponível / divergência',REVISAR:'Revisar origem',CANCELADA:'Cancelada',PENDENTE:'Aguardando preparo',PREPARADO:'Preparado',INDISPONIVEL:'Indisponível'};
  const fmt=(n,u)=>n==null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:3})+' '+u;
  function label(t,n){const l=el('label',t);l.append(n);return l;}
  async function carregar(silencioso=false){
    if(!vivo()||busy||decidindo||dialogo)return;
    const pedido=silencioso?filtro:input.value.trim();
    if(!/^\d{0,24}$/.test(pedido)){status.textContent='Informe somente os números do pedido.';return;}
    const consulta=++versaoConsulta;busy=true;buscar.disabled=true;limpar.disabled=true;
    if(!silencioso)status.textContent='Consultando designações…';
    try{
      const [r,a]=await Promise.all([req('listar',{pedido}),req('avulsas',{pedido})]);
      if(!vivo()||consulta!==versaoConsulta)return;
      if(r.modo!=='GESTAO_ACOUGUE'||!Array.isArray(r.itens))throw Error('Consulta não confirmada.');
      if(a.modo!=='AVULSAS_ACOUGUE'||!Array.isArray(a.avulsas))throw Error('Consulta de avulsas não confirmada.');rows=r.itens;avulsas=a.avulsas;lojas=a.lojas||[];destinatarios=a.destinatarios||[];podeEnviar=a.pode_enviar===true;nova.hidden=!podeEnviar;filtro=pedido;render();status.textContent='Atualizado · '+new Date().toLocaleTimeString('pt-BR');
    }catch(e){if(vivo()&&consulta===versaoConsulta){podeEnviar=false;nova.hidden=true;render();status.textContent=(e.message||'Não foi possível consultar.')+' · Dados não confirmados; atualize antes de operar.';}}
    finally{if(consulta===versaoConsulta){busy=false;buscar.disabled=false;limpar.disabled=false;}}
  }
  function render(){
    resultado.replaceChildren();
    const interrupcoes=new Set(),retiradas=new Set();
    const recorte=i=>Boolean(filtro)||noPeriodoAcougue(i,periodo.value);
    const visiveis=rows.filter(recorte), avulsasVisiveis=avulsas.filter(recorte);
    const fora=rows.filter(i=>!recorte(i)&&!i.finalizado_em).length+avulsas.filter(i=>!recorte(i)&&i.situacao==='PENDENTE').length;
    notaPeriodo.textContent=filtro?'Pesquisa por pedido: todas as datas disponíveis.': 'Previsão de entrega / retirada: '+periodo.options[periodo.selectedIndex].text+(fora?' · '+fora+' registro(s) em aberto fora do período. Consulte todas as datas se necessário.':'');
    const grupos=new Map();
    for(const i of visiveis.filter(i=>!situacao.value||resultadoItemAcougue(i)===situacao.value)){const k=i.loja+':'+i.pedido_id;if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(i);}
    if(!grupos.size&&(!avulsasVisiveis.length||situacao.value)){resultado.append(el('p','Nenhum pedido ou sugestão localizado.','nota'));return;}
    if(avulsasVisiveis.length&&!situacao.value){const b=el('section',null,'painel');b.append(el('h3','Sugestões avulsas'));for(const s of avulsasVisiveis){const linha=el('article',null,'gestao-acougue-item'),a=el('div'),st=el('div',null,'gestao-acougue-estado');a.append(el('strong','Pedido #'+s.pedido_id+' · '+s.descricao),el('p','SKU '+s.sku+' · EAN '+s.ean+' · '+fmt(s.quantidade,s.unidade),'nota'),el('p','Loja '+s.loja+' · '+s.separador,'nota'),el('p',s.observacao||'Sem observação'));st.append(el('strong',estados[s.situacao]||s.situacao),el('p','Enviada '+new Date(s.criado_em).toLocaleString('pt-BR'),'nota'));if(s.concluido_em)st.append(el('p','Resolvida '+new Date(s.concluido_em).toLocaleString('pt-BR'),'nota'));linha.append(a,st);b.append(linha);}resultado.append(b);}
    for(const grupo of grupos.values()){
      const box=el('section',null,'painel gestao-acougue-pedido'), first=grupo[0];
      const cabPedido=el('div',null,'gestao-acougue-pedido-cab');
      cabPedido.append(el('h3','Pedido #'+first.pedido_id+' · Loja '+first.loja),el('p','Previsão: '+(first.data_prevista?String(first.data_prevista).slice(0,10).split('-').reverse().join('/'):'Não informada'),'nota'));
      const total=visiveis.filter(x=>x.loja===first.loja&&x.pedido_id===first.pedido_id);
      const resumo=el('div',null,'gestao-acougue-indicadores');
      for(const [k,t] of Object.entries(categorias)){const n=total.filter(x=>resultadoItemAcougue(x)===k).length;if(n){const c=el('span',null,'gestao-acougue-selo estado-'+k);c.textContent=n+' '+t.toLowerCase();resumo.append(c);}}
      cabPedido.append(resumo);box.append(cabPedido);
      for(const k of Object.keys(categorias)){
        const itens=grupo.filter(i=>resultadoItemAcougue(i)===k);if(!itens.length)continue;
        box.append(el('h4',categorias[k],'gestao-acougue-secao estado-'+k));
        for(const i of itens){
        const linha=el('article',null,'gestao-acougue-item estado-'+resultadoItemAcougue(i)), a=el('div'), st=el('div',null,'gestao-acougue-estado');
        a.append(el('strong',i.descricao),el('p','SKU '+(i.sku||'—')+' · EAN '+(i.ean||'—')+' · '+fmt(i.quantidade_designada,i.unidade_designada),'nota'),el('p','Designação #'+i.designacao_id+' · '+(i.separador||'—')+' · '+(i.canal_inicio==='ACOUGUE'?'Açougue':i.iniciado_coletor_em?'Origem anterior não identificada':'A iniciar'),'nota'));
        if(i.observacao)a.append(el('p','Preparo original: '+i.observacao,'gestao-acougue-instrucao'));if(i.motivo_divergencia)a.append(el('p','Motivo da falta: '+i.motivo_divergencia,'nota'));
        st.append(el('strong',i.situacao_separacao==='DIVERGENCIA'?(Number(i.quantidade_separada)>0?'Original parcialmente preparado':'Original indisponível'):(estados[i.situacao_separacao]||i.situacao_separacao),'gestao-acougue-selo estado-'+(i.situacao_separacao==='DIVERGENCIA'?'falta':resultadoItemAcougue(i))),el('p',i.concluido_em?'Registrado: '+new Date(i.concluido_em).toLocaleString('pt-BR'):'','nota'));
        if(i.quantidade_separada!=null)st.append(el('p','Quantidade preparada: '+fmt(i.quantidade_separada,i.unidade_designada),'nota'));
        const retiradaChave=String(i.designacao_id)+':'+String(i.pedido_pk);
        if(i.pedido_retirado===true)st.append(el('p','Pedido retirado · registros preservados','nota'));
        else if(i.snapshot_versao===1&&i.pedido_cancelado===true){
          st.append(el('p','Pedido cancelado no sistema comercial','nota'));
          if(podeEnviar&&!i.finalizado_em&&!retiradas.has(retiradaChave)){
            retiradas.add(retiradaChave);st.append(bot('Retirar pedido cancelado',()=>retirarPedido(i)));
          }
        }
        if(podeEnviar&&i.pedido_retirado!==true&&i.canal_inicio==='ACOUGUE'&&!i.finalizado_em&&i.situacao_separacao==='DIVERGENCIA'&&!(i.sugestoes||[]).some(s=>['PENDENTE','PREPARADO'].includes(s.situacao)))st.append(bot('Enviar sugestão',()=>enviarVinculada(i)));
        if(podeEnviar&&!filtro&&i.canal_inicio==='ACOUGUE'&&!i.finalizado_em&&!interrupcoes.has(i.designacao_id)){
          const grupo=rows.filter(x=>x.designacao_id===i.designacao_id);
          if(!grupo.some(x=>x.situacao_separacao==='CANCELADA'||(x.sugestoes||[]).some(s=>s.situacao==='PENDENTE'))){
            interrupcoes.add(i.designacao_id);st.append(bot((grupo.some(x=>x.concluido_em)?'Encerrar':'Cancelar')+' designação #'+i.designacao_id,()=>interromper(i)));
          }
        }
        linha.append(a,st);
        for(const s of i.sugestoes||[]){
          const alt=el('div',null,'gestao-acougue-alternativa estado-'+(s.decisao_cliente==='RECUSADA'?'revisao':s.situacao==='PREPARADO'?'substituido':s.situacao==='INDISPONIVEL'?'falta':s.decisao_cliente==='APROVADA'&&s.quantidade_autorizada!=null?'liberado':'cliente'));
          const estado=s.decisao_cliente==='RECUSADA'?'Recusada pelo cliente':s.situacao==='PENDENTE'&&i.pedido_retirado===true?'Pedido retirado · alternativa não executada':s.situacao==='PENDENTE'?(s.decisao_cliente==='APROVADA'?(s.quantidade_autorizada!=null?'Autorizada · aguardando preparo':'Autorizada · confirmar quantidade e corte'):'Aguardando confirmação do cliente'):(estados[s.situacao]||s.situacao)+(s.decisao_cliente==='AGUARDANDO'?' · Sem confirmação registrada (histórico)':'');
          alt.append(el('p','ALTERNATIVA','gestao-acougue-alt-titulo'),el('strong',s.descricao),el('span',estado,'gestao-acougue-alt-status'),el('p','SKU '+s.sku+' · EAN '+s.ean+' · '+fmt(s.quantidade,s.unidade),'nota'),el('p',s.quantidade==null?'Quantidade a confirmar com o cliente':'Quantidade sugerida: '+fmt(s.quantidade,s.unidade),'nota'),el('p',(s.origem==='GESTAO'?'Portal':'Açougue')+' · Enviada '+new Date(s.criado_em).toLocaleString('pt-BR')+(s.concluido_em?' · Resolvida '+new Date(s.concluido_em).toLocaleString('pt-BR'):''),'nota'));
          if(s.quantidade_autorizada!=null)alt.append(el('p','Quantidade autorizada: '+fmt(s.quantidade_autorizada,s.unidade)),el('p','Preparo autorizado: '+(s.observacao_autorizada||'Sem instrução especial')));
          if(s.decisao_em)alt.append(el('p','Decisão registrada '+new Date(s.decisao_em).toLocaleString('pt-BR'),'nota'));
          if(podeEnviar&&i.pedido_retirado!==true&&!i.finalizado_em&&i.situacao_separacao!=='REVISAR'&&i.situacao_separacao!=='CANCELADA'&&s.situacao==='PENDENTE'&&(s.decisao_cliente==='AGUARDANDO'||s.decisao_cliente==='APROVADA'&&s.quantidade_autorizada==null)){
            const a=el('div',null,'gestao-acougue-duas-colunas');
            a.append(bot(s.decisao_cliente==='APROVADA'?'Confirmar quantidade e corte':'Cliente autorizou',()=>detalhar(i,s),''));if(s.decisao_cliente==='AGUARDANDO')a.append(bot('Cliente recusou',()=>decidir(i,s,'RECUSADA')));alt.append(a);
          }
          linha.append(alt);
        }
        box.append(linha);
        }
      }
      resultado.append(box);
    }
  }
  async function retirarPedido(i){
    if(!vivo()||busy||decidindo||dialogo||!podeEnviar||i.pedido_retirado===true||i.pedido_cancelado!==true)return;
    if(!window.confirm('Retirar apenas o pedido #'+i.pedido_id+' da designação #'+i.designacao_id+'? Confirme o cancelamento, a conferência física e a sincronização dos equipamentos. Os demais pedidos e as baixas registradas serão preservados.'))return;
    const motivo=window.prompt('Justificativa (até 300 caracteres):','Pedido cancelado')?.trim();
    if(!motivo||motivo.length>300)return;
    decidindo=true;++versaoConsulta;feedback.hidden=false;feedback.textContent='Retirando pedido cancelado…';
    try{
      const r=await req('retirar_pedido',{designacao_id:String(i.designacao_id),pedido_pk:String(i.pedido_pk),motivo,confirmacao:true});
      if(r.modo!=='PEDIDO_RETIRADO'||String(r.designacao_id)!==String(i.designacao_id)||String(r.pedido_id)!==String(i.pedido_id))throw Error('Retirada não confirmada.');
      feedback.textContent='Pedido #'+i.pedido_id+' retirado. Demais pedidos mantidos.';
    }catch(e){feedback.textContent=e.message||'Retirada não confirmada.';}
    finally{decidindo=false;if(vivo())await carregar(true);}
  }
  async function interromper(i,fora=false){
    if(!vivo()||busy||decidindo||dialogo||!podeEnviar||filtro)return;
    const id=String(i.designacao_id), grupo=rows.filter(x=>String(x.designacao_id)===id);
    const parcial=grupo.some(x=>x.concluido_em);
    if(!window.confirm(fora?'Encerrar toda a designação #'+id+'? Confirme no sistema real que todos os pedidos já saíram da separação, que a atividade foi interrompida e que não há preparo físico sem conferência. Pendências antigas (mais de 30 minutos sem comunicação) serão preservadas e podem ficar sem conciliação automática.':(parcial?'Encerrar':'Cancelar')+' toda a designação #'+id+', incluindo pedidos de outras rotas? Confirme com o separador que interrompeu a execução, que não existem registros locais pendentes em nenhum equipamento e que não há preparo físico sem baixa. Os registros concluídos serão preservados.'))return;
    const limite=fora?240:300;
    const motivo=window.prompt('Justificativa (até '+limite+' caracteres):','')?.trim();
    if(!motivo||motivo.length>limite)return;
    decidindo=true;++versaoConsulta;
    feedback.hidden=false;feedback.textContent='Interrompendo designação #'+id+'…';
    try{
      const r=await validarServidor({op:'cancelar_designacao_v2',dados:{id,motivo,confirmacao:true,interrupcao:fora?'encerrar_fora_separacao':parcial?'encerrar_parcial':'cancelar_aberta'}},AbortSignal.timeout(35000));
      if(r.modo==='CANCELAMENTO'&&r.id===id&&r.situacao==='BLOQUEADA'){
        feedback.textContent=({SINCRONIZACAO:'Há registros do coletor aguardando sincronização. Sincronize antes de interromper a designação.',SINCRONIZACAO_RECENTE:'Existe uma pendência de sincronização comunicada nos últimos 30 minutos. Sincronize antes de encerrar.',CONFIRMACAO:'Confirme a conferência dos pedidos e informe uma justificativa válida.',PEDIDOS_OU_EXECUCAO:'Há pedidos ainda elegíveis, complementos ou itens em execução sem baixa. Confira antes de encerrar.',SUGESTOES:'Resolva as sugestões pendentes antes de interromper a designação.'}[r.motivo_bloqueio]||'Encerramento bloqueado pelo servidor.');
        if(!fora&&r.motivo_bloqueio==='SINCRONIZACAO')feedback.append(bot('Encerrar se todos os pedidos já saíram da separação',()=>interromper(i,true)));
        return;
      }
      if(r.modo!=='CANCELAMENTO'||r.id!==id||r.situacao!=='CANCELADA')throw Error('Interrupção não confirmada.');
      feedback.textContent='Designação #'+id+' interrompida. Registros concluídos preservados.';
    }catch(e){feedback.textContent=e.message||'Interrupção não confirmada. Atualize antes de repetir.';}
    finally{decidindo=false;if(vivo())await carregar(true);}
  }
  function abrirRelatorio(){
    if(!vivo()||dialogo||decidindo||busy)return;
    const d=el('dialog',null,'gestao-acougue-dialog'), data=el('input'), separador=el('select'), loja=el('select'), aviso=el('p','','nota'), previa=el('div');
    data.type='date';data.value=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
    let linhas=[],consulta=0,confirmado='',impressaoLimpar=null;
    const vigente=()=>vivo()&&dialogo===d&&d.open;
    function opcoes(n,valores,t){
      const v=n.value;n.replaceChildren();
      for(const x of ['',...valores]){const o=el('option',x||t);o.value=x;n.append(o);}
      if([...n.options].some(o=>o.value===v))n.value=v;
    }
    function selecionadas(){return linhas.filter(i=>(!separador.value||i.separador===separador.value)&&(!loja.value||i.loja===loja.value));}
    function resumoTexto(ls){const t=resumoRelatorioAcougue(ls);return t.designacoes+' designação(ões) · '+t.originais+' originais · '+t.alternativas+' alternativas/avulsas · '+t.preparados+' preparados · '+t.faltas+' faltas/parciais · '+t.pendentes+' pendentes · '+t.outras+' outros resultados';}
    function desenhar(){
      const ls=selecionadas();previa.textContent=confirmado===data.value?resumoTexto(ls):'';
      imprimir.disabled=!ls.length||confirmado!==data.value;
    }
    function imprimirRelatorio(){
      if(!vigente()||confirmado!==data.value||!selecionadas().length)return;
      if(document.body.classList.contains('print53Ativo')||document.body.classList.contains('producaoConferenciaImprimindo')){aviso.textContent='Conclua a impressão em andamento.';return;}
      const ls=selecionadas(), area=el('div',null,'producao-conferencia-continua acougue-relatorio-impressao');area.id='producaoConferenciaImpressao';
      const meta=el('div',null,'producao-conferencia-meta');meta.append(el('h3','Açougue — Relatório de conferência'),el('p','Previsão: '+data.value.split('-').reverse().join('/')+' · Emitido em '+new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})),el('p','Separador: '+(separador.value||'Todos')+' · Loja: '+(loja.value||'Todas')),el('p',resumoTexto(ls)),el('p','Situação registrada no portal no momento da emissão. — = quantidade não registrada.'));
      area.append(meta);
      const tb=el('table'), head=el('thead'), tr=el('tr'), body=el('tbody');
      for(const h of ['Pedido','Produto','Designado','Preparado','Situação','Conf.'])tr.append(el('th',h));head.append(tr);
      let grupo='';
      for(const g of agruparRelatorioAcougue(ls)){
        const k=JSON.stringify([g.loja,g.separador]);
        if(grupo!==k){grupo=k;const linha=el('tr',null,'acougue-relatorio-grupo'), cel=el('th',g.loja+' · '+g.separador);cel.colSpan=6;linha.append(cel);body.append(linha);}
        const subtotal=resumoRelatorioAcougue(g.linhas);
        const titulo=g.designacao==='Avulsa'?'Sugestões avulsas':'Designação #'+g.designacao;
        const detalhes=(g.designacao==='Avulsa'?'':subtotal.originais+' itens · ')+subtotal.preparados+' preparados'+(subtotal.faltas?' · '+subtotal.faltas+' faltas/parciais':'')+(subtotal.pendentes?' · '+subtotal.pendentes+' pendentes':'')+(subtotal.outras?' · '+subtotal.outras+' outros resultados':'')+(g.designacao!=='Avulsa'&&subtotal.alternativas?' · '+subtotal.alternativas+' alternativas':'');
        const faixa=el('tr',null,'acougue-relatorio-designacao'), cel=el('th',titulo+' — '+detalhes);cel.colSpan=6;faixa.append(cel);body.append(faixa);
        for(const i of g.linhas){
          const linha=el('tr');
          const qtd=(n,u)=>n==null?'—':fmt(n,u);
          for(const c of [i.pedido,(i.origem==='Original'?'':i.origem+': ')+i.descricao,qtd(i.designado,i.unidade),qtd(i.preparado,i.unidade),i.situacao,'□'])linha.append(el('td',c));
          body.append(linha);
        }
      }
      tb.append(head,body);area.append(tb);document.body.append(area);document.body.classList.add('producaoConferenciaImprimindo');
      const limpar=()=>{window.removeEventListener('afterprint',limpar);area.remove();document.body.classList.remove('producaoConferenciaImprimindo');impressaoLimpar=null;};
      impressaoLimpar=limpar;window.addEventListener('afterprint',limpar,{once:true});
      try{window.print();}catch{limpar();aviso.textContent='Não foi possível abrir a impressão.';}
    }
    const imprimir=bot('Imprimir relatório',imprimirRelatorio,'');imprimir.disabled=true;
    async function carregarRelatorio(){
      const v=++consulta,dia=data.value;confirmado='';linhas=[];desenhar();aviso.textContent='Consultando registros…';
      if(!/^\d{4}-\d{2}-\d{2}$/.test(dia)){aviso.textContent='Informe a data da previsão.';return;}
      try{
        const [r,a]=await Promise.all([req('listar',{data:dia}),req('avulsas',{data:dia})]);
        if(!vigente()||v!==consulta)return;
        if(r.modo!=='GESTAO_ACOUGUE'||a.modo!=='AVULSAS_ACOUGUE'||r.data_relatorio!==dia||a.data_relatorio!==dia||!Array.isArray(r.itens)||!Array.isArray(a.avulsas))throw Error('Consulta de relatório não confirmada.');
        linhas=linhasRelatorioAcougue(r.itens,a.avulsas);confirmado=dia;
        opcoes(separador,[...new Set(linhas.map(i=>i.separador))].sort(),'Todos os açougueiros');
        opcoes(loja,[...new Set(linhas.map(i=>i.loja))].sort(),'Todas as lojas');
        aviso.textContent=linhas.length?'Consulta confirmada.':'Nenhum registro encontrado para a data.';desenhar();
      }catch(e){if(vigente()&&v===consulta)aviso.textContent=e.message||'Consulta não confirmada.';}
    }
    data.onchange=carregarRelatorio;separador.onchange=desenhar;loja.onchange=desenhar;
    opcoes(separador,[],'Todos os açougueiros');opcoes(loja,[],'Todas as lojas');
    d.append(el('h2','Relatório de conferência'),el('p','Agrupado por designação, incluindo pendentes, concluídas e sugestões. Selecione a data da previsão de entrega ou retirada.','nota'),label('Data da previsão',data),label('Açougueiro',separador),label('Loja',loja),aviso,previa,imprimir,bot('Fechar',()=>d.close()));
    d.addEventListener('close',()=>{++consulta;impressaoLimpar?.();if(dialogo===d)dialogo=null;d.remove();});
    root.append(d);dialogo=d;d.showModal();void carregarRelatorio();
  }
  function abrirQR(){
    if(!vivo()||dialogo||decidindo)return;
    const d=el('dialog',null,'gestao-acougue-dialog gestao-acougue-qr'), img=el('img'), endereco=el('input'), msg=el('p','','nota');
    img.src=new URL('./coletor/acesso-acougue-qr.svg?v=1',document.baseURI).href;img.width=280;img.height=280;img.alt='QR Code para abrir o painel de preparo de carnes no portal oficial';
    endereco.value=urlPainel;endereco.readOnly=true;endereco.setAttribute('aria-label','Endereço do painel');
    const copiar=bot('Copiar link',async()=>{try{await navigator.clipboard.writeText(urlPainel);msg.textContent='Link copiado.';}catch{endereco.focus();endereco.select();msg.textContent='Endereço selecionado. Copie pelo navegador.';}});
    const abrir=botaoAbrirPainel('Abrir painel');
    const botoes=el('div',null,'gestao-acougue-acoes');botoes.append(copiar,abrir);
    d.append(el('h2','Acesso ao açougue no tablet'),el('p','Portal oficial · leia com a câmera do tablet e entre com seu próprio usuário e senha.','nota'),img,endereco,msg,botoes,bot('Fechar',()=>d.close()));
    d.addEventListener('close',()=>{if(dialogo===d)dialogo=null;d.remove();});root.append(d);dialogo=d;d.showModal();
  }
  function observacaoProposta(i,s){
    const o=String(s.observacao||'').trim();return o&&o!=='Indisponível no açougue'&&o!==String(i.motivo_divergencia||'').trim()?o:'';
  }
  function detalhar(i,s){
    if(!vivo()||decidindo||dialogo||!podeEnviar)return;
    ++versaoConsulta;busy=false;buscar.disabled=false;limpar.disabled=false;
    const d=el('dialog',null,'gestao-acougue-dialog'), qtd=el('input'), obs=el('textarea'), aviso=el('p','','nota');
    const unidade=s.unidade, referencia=s.quantidade_autorizada??s.quantidade??(unidade===i.unidade_designada?i.quantidade_designada:null), valor=referencia==null?null:Number(referencia);
    qtd.inputMode='numeric';qtd.value=valor==null?'':unidade==='KG'?valor.toFixed(3).replace('.',','):String(valor);
    qtd.oninput=()=>{qtd.value=mascararQuantidadeAvulsa(qtd.value,unidade);};
    obs.maxLength=300;obs.rows=3;obs.placeholder='Ex.: bifes finos, cubos, moído duas vezes. Deixe vazio se não houver instrução especial.';
    obs.value=s.observacao_autorizada??observacaoProposta(i,s);
    const enviar=bot('Confirmar autorização e liberar preparo',()=>{
      const n=qtd.value.trim().replace(',','.');
      if(!/^\d{1,11}(?:\.\d{1,3})?$/.test(n)||Number(n)<=0||(unidade==='UN'&&!Number.isInteger(Number(n)))){aviso.textContent='Informe a quantidade autorizada.';return;}
      d.close();dialogo=null;decidir(i,s,'APROVADA',{quantidade_autorizada:n,observacao_autorizada:obs.value.trim()});
    },'');
    d.append(el('h2','Confirmar preparo autorizado'),el('p','Pedido #'+i.pedido_id+' · '+s.descricao),el('p','Original: '+i.descricao+' · '+fmt(i.quantidade_designada,i.unidade_designada),'nota'),el('p','Preparo original: '+(i.observacao||'Não informado'),'nota'),el('p',s.quantidade==null?'Quantidade a definir com o cliente.':'Proposta: '+fmt(s.quantidade,s.unidade),'nota'),label('Quantidade / peso autorizado ('+unidade+')',qtd),label('Corte e instruções autorizadas pelo cliente',obs),el('p','Confira com o cliente. Em branco significa sem instrução especial.','nota'),aviso,enviar,bot('Voltar',()=>d.close()));
    d.addEventListener('close',()=>{if(dialogo===d)dialogo=null;d.remove();});
    root.append(d);dialogo=d;d.showModal();qtd.focus();
  }
  async function decidir(i,s,decisao,detalhes={}){
    if(!vivo()||decidindo||dialogo||!podeEnviar)return;
    // The explicit decision button is the confirmation. Do not discard clicks during automatic polling.
    decidindo=true;++versaoConsulta;busy=false;
    const botoes=[...root.querySelectorAll('button')], anteriores=botoes.map(b=>b.disabled);
    botoes.forEach(b=>b.disabled=true);
    feedback.hidden=false;feedback.textContent='Registrando resposta do cliente para o pedido #'+i.pedido_id+'…';
    try{
      const r=await req('decidir_sugestao',{designacao_id:String(i.designacao_id),item_id:String(i.item_id),sugestao_id:String(s.id),decisao,...detalhes});
      if(r.modo!=='DECISAO_CLIENTE'||r.sugestao_id!==String(s.id))throw Error('Decisão não confirmada.');
      feedback.textContent=decisao==='APROVADA'?'Cliente autorizou. Sugestão liberada ao açougueiro — pedido #'+i.pedido_id+'.':'Recusa registrada — pedido #'+i.pedido_id+'.';
      // Immediate local feedback; refresh authoritative data below.
      s.decisao_cliente=decisao;if(decisao==='APROVADA')Object.assign(s,detalhes);
      if(decisao==='RECUSADA')s.situacao='INDISPONIVEL';
      if(vivo())render();
    }catch(e){feedback.textContent='Pedido #'+i.pedido_id+': '+(e.message||'Decisão não confirmada. Consulte a situação e tente novamente.');}
    finally{
      decidindo=false;botoes.forEach((b,j)=>b.disabled=anteriores[j]);buscar.disabled=false;limpar.disabled=false;
      if(vivo())await carregar(true);
    }
  }
  // Alternativa vinculada: não converter a falta de um item em sugestão avulsa.
  function enviarVinculada(i){
    if(!vivo()||dialogo||busy||decidindo||!podeEnviar)return;
    const d=el('dialog',null,'gestao-acougue-dialog'),codigo=el('input'),lista=el('div',null,'gestao-acougue-catalogo'),qtd=el('input'),obs=el('textarea'),aviso=el('p','','nota');
    let escolhido=null,buscando=false,enviando=false,revisao=0;
    const vigente=()=>vivo()&&dialogo===d&&d.open;
    const base={designacao_id:String(i.designacao_id),item_id:String(i.item_id)};
    codigo.placeholder='Nome, SKU, EAN ou código de balança';codigo.maxLength=100;
    qtd.inputMode='numeric';qtd.disabled=true;obs.maxLength=300;obs.rows=3;obs.placeholder='Instruções sugeridas de preparo (opcional)';
    const atualizar=()=>{salvar.disabled=enviando||buscando||!escolhido;buscarProduto.disabled=enviando||buscando;codigo.disabled=enviando;qtd.disabled=enviando||!escolhido;obs.disabled=enviando;};
    async function pesquisar(){
      const c=codigo.value.trim();if(!vigente()||buscando||enviando||c.length<2)return;
      escolhido=null;qtd.value='';buscando=true;const v=++revisao;lista.textContent='Consultando catálogo…';atualizar();
      try{
        const r=await req('buscar',{...base,codigo:c});
        if(!vigente()||v!==revisao||codigo.value.trim()!==c)return;
        if(r.modo!=='CATALOGO_ACOUGUE'||!Array.isArray(r.produtos))throw Error('Consulta não confirmada.');
        lista.replaceChildren();
        if(!r.produtos.length)lista.textContent='Nenhum produto localizado.';
        for(const p of r.produtos)lista.append(bot(p.descricao+' · SKU '+p.sku+' · EAN '+p.ean,()=>{
          escolhido=p;lista.replaceChildren(el('strong',p.descricao));const saldo=Number(i.quantidade_designada)-Number(i.quantidade_separada||0);
          qtd.value=p.unidade===i.unidade_designada&&saldo>0?(p.unidade==='KG'?saldo.toFixed(3).replace('.',','):String(saldo)):'';
          qtd.placeholder=p.unidade==='KG'?'Peso (kg)':'Quantidade (UN)';atualizar();qtd.focus();
        }));
      }catch(e){if(vigente()&&v===revisao)lista.textContent=e.message||'Consulta indisponível.';}
      finally{buscando=false;if(vigente())atualizar();}
    }
    const buscarProduto=bot('Buscar produto',pesquisar);
    codigo.oninput=()=>{revisao++;escolhido=null;qtd.value='';lista.replaceChildren();atualizar();};
    codigo.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();pesquisar();}};
    qtd.oninput=()=>{if(escolhido)qtd.value=mascararQuantidadeAvulsa(qtd.value,escolhido.unidade);};
    const salvar=bot('Registrar sugestão para confirmação',async()=>{
      if(!vigente()||enviando||buscando||!escolhido)return;
      const n=qtd.value.trim().replace(',','.');
      if(!/^\d{1,11}(?:\.\d{1,3})?$/.test(n)||Number(n)<=0||(escolhido.unidade==='UN'&&!Number.isInteger(Number(n)))){aviso.textContent='Informe quantidade ou peso válido.';return;}
      enviando=true;atualizar();aviso.textContent='Registrando sugestão…';
      try{
        const r=await req('enviar',{...base,sugestao:escolhido.sku,quantidade_sugestao:n,observacao_sugestao:obs.value.trim()});
        if(r.modo!=='SUGESTAO_ENVIADA'||!r.sugestao_id)throw Error('Registro não confirmado.');
        if(vigente()){feedback.hidden=false;feedback.textContent='Sugestão vinculada registrada. Confirme a decisão do cliente antes de liberar o preparo.';}
      }catch(e){if(vigente()){feedback.hidden=false;feedback.textContent=(e.message||'Registro não confirmado.')+' Atualize a situação antes de repetir ou criar uma avulsa.';}}
      finally{enviando=false;if(vigente())d.close();}
    },'');
    d.append(el('h2','Sugestão vinculada ao item'),el('p','Pedido #'+i.pedido_id+' · Designação #'+i.designacao_id),el('p','Original: '+i.descricao+' · '+fmt(i.quantidade_designada,i.unidade_designada),'nota'),label('Produto alternativo',codigo),buscarProduto,lista,label('Quantidade / peso sugerido',qtd),label('Instruções sugeridas',obs),el('p','O preparo só será liberado depois da confirmação do cliente.','nota'),aviso,salvar,bot('Voltar',()=>{if(!enviando)d.close();}));
    d.addEventListener('cancel',e=>{if(enviando)e.preventDefault();});
    d.addEventListener('close',()=>{revisao++;if(dialogo===d)dialogo=null;d.remove();if(vivo())carregar(true);});
    root.append(d);dialogo=d;d.showModal();atualizar();codigo.focus();
  }
  function enviar(i){
    if(dialogo||busy||decidindo||!podeEnviar)return;
    const d=el('dialog',null,'gestao-acougue-dialog gestao-acougue-dialog-compacto'), pedido=el('input'), loja=el('select'), sep=el('select'), codigo=el('input'), lista=el('div',null,'gestao-acougue-catalogo'), resumo=el('div',null,'gestao-acougue-produto-escolhido'), qtd=el('input'),obs=el('textarea'),aviso=el('p','','nota'),pedidoMsg=el('p','','nota'),sepMsg=el('p','','nota'),qtdLabel=el('span','Quantidade / peso');
    let ocupado=false,consultandoPedido=false,consultandoProduto=false,selecionado=null,ultimoPedido='',autoLoja=false;const chave=crypto.randomUUID();
    const opt=(s,v,t)=>{const o=el('option',t);o.value=v;s.append(o);};
    const consentimento=el('input');consentimento.type='checkbox';consentimento.className='gestao-acougue-consentimento';const confirmarCliente=el('label');confirmarCliente.append(consentimento,document.createTextNode(' Cliente autorizou o produto e a quantidade.'));
    const campos=[pedido,loja,sep,codigo,qtd,obs,consentimento];
    const vigente=()=>dialogo===d&&vivo();
    const atualizarBotao=()=>{salvar.disabled=ocupado||consultandoPedido||consultandoProduto||!selecionado||!consentimento.checked;};
    pedido.inputMode='numeric';pedido.maxLength=24;pedido.value=i?.pedido_id||input.value.trim();codigo.maxLength=100;codigo.placeholder='Nome, SKU, EAN ou código de balança';qtd.inputMode='numeric';qtd.disabled=true;qtd.placeholder='Selecione um produto';obs.maxLength=300;obs.rows=4;obs.placeholder='Ex.: bifes finos, cubos pequenos ou moer duas vezes. Deixe vazio se não houver instrução especial.';
    opt(loja,'','Selecione a loja');for(const l of lojas)opt(loja,l.id,l.rotulo);if(lojas.length===1)loja.value=lojas[0].id;
    function destinos(){
      const anterior=sep.value;sep.replaceChildren();opt(sep,'','Selecione o açougueiro');
      const ds=destinatarios.filter(x=>x.lojas.includes(loja.value));for(const x of ds)opt(sep,x.id,x.nome);
      if(ds.some(x=>x.id===anterior))sep.value=anterior;else if(ds.length===1)sep.value=ds[0].id;
      sep.disabled=!loja.value||!ds.length;
      sepMsg.textContent=!loja.value?'Escolha a loja para listar os separadores.':!ds.length?'Nenhum separador habilitado para esta loja.':'A sugestão será enviada apenas ao usuário selecionado.';
    }
    loja.onchange=()=>{autoLoja=false;destinos();};destinos();
    async function consultarPedido(){
      const n=pedido.value.trim();if(ocupado||consultandoPedido||n===ultimoPedido||!/^\d{1,24}$/.test(n))return;
      consultandoPedido=true;atualizarBotao();pedidoMsg.textContent='Consultando pedido…';
      try{
        const r=await req('consultar_avulsa',{pedido:n});if(!vigente()||pedido.value.trim()!==n)return;
        if(r.modo!=='PEDIDO_AVULSA'||!Array.isArray(r.pedidos))throw Error('Consulta não confirmada.');
        ultimoPedido=n;
        if(r.pedidos.length===1&&lojas.some(l=>l.id===r.pedidos[0].loja_id)){
          loja.value=r.pedidos[0].loja_id;autoLoja=true;destinos();pedidoMsg.textContent='Loja identificada pelo pedido.';
        }else if(r.pedidos.length>1){pedidoMsg.textContent='Pedido encontrado em mais de uma loja. Selecione a correta.';}
        else pedidoMsg.textContent='Pedido não localizado na base. Selecione a loja manualmente.';
      }catch(e){if(vigente())pedidoMsg.textContent='Não foi possível identificar a loja; selecione manualmente.';}
      finally{consultandoPedido=false;if(vigente())atualizarBotao();}
    }
    pedido.oninput=()=>{ultimoPedido='';pedidoMsg.textContent='';if(autoLoja){loja.value='';autoLoja=false;destinos();}};pedido.onchange=consultarPedido;
    const consultar=bot('Consultar pedido',consultarPedido);
    function escolher(p){
      selecionado=p;lista.replaceChildren();resumo.replaceChildren(el('strong',p.descricao),el('p','SKU '+p.sku+' · EAN '+p.ean+' · '+(p.unidade==='KG'?'Quilograma (kg)':'Unidade (UN)'),'nota'));
      qtd.disabled=false;qtd.value='';qtd.placeholder=p.unidade==='KG'?'0,000':'0';qtdLabel.textContent=p.unidade==='KG'?'Peso (kg)':'Quantidade (UN)';atualizarBotao();qtd.focus();
    }
    let esperaProduto=null, revisaoProduto=0, repetirProduto=false;
    function agendarProduto(){
      clearTimeout(esperaProduto);
      if(!vigente()||codigo.value.trim().length<2||selecionado)return;
      esperaProduto=setTimeout(()=>{esperaProduto=null;consultarProduto();},350);
    }
    async function consultarProduto(){
      const c=codigo.value.trim();if(ocupado||!vigente()||c.length<2||selecionado)return;
      if(consultandoProduto){repetirProduto=true;return;}
      const v=revisaoProduto;consultandoProduto=true;repetirProduto=false;lista.textContent='Consultando catálogo…';atualizarBotao();
      try{
        const r=await req('consultar_avulsa',{codigo:c});if(!vigente()||v!==revisaoProduto||codigo.value.trim()!==c)return;
        if(r.modo!=='CATALOGO_AVULSA'||!Array.isArray(r.produtos))throw Error('Consulta não confirmada.');
        lista.replaceChildren();if(!r.produtos.length){lista.textContent='Nenhum produto localizado.';return;}
        for(const p of r.produtos)lista.append(bot(p.descricao+' · SKU '+p.sku+' · EAN '+p.ean+(p.prioridade===1?' · Código de balança':''),()=>{revisaoProduto++;clearTimeout(esperaProduto);repetirProduto=false;escolher(p);}));
      }catch(e){if(vigente()&&v===revisaoProduto)lista.textContent=e.message||'Consulta indisponível.';}
      finally{consultandoProduto=false;if(vigente()){atualizarBotao();if(repetirProduto&&!selecionado){repetirProduto=false;agendarProduto();}}}
    }
    const buscarProduto=bot('Buscar produto',()=>{clearTimeout(esperaProduto);esperaProduto=null;consultarProduto();});
    codigo.oninput=()=>{revisaoProduto++;repetirProduto=false;selecionado=null;clearTimeout(esperaProduto);lista.textContent=codigo.value.trim().length<2?'':'Buscando produtos…';resumo.replaceChildren();qtd.value='';qtd.disabled=true;atualizarBotao();agendarProduto();};
    codigo.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();buscarProduto.click();}};
    d.addEventListener('close',()=>{revisaoProduto++;clearTimeout(esperaProduto);repetirProduto=false;});
    pedido.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();consultarPedido();}};
    qtd.oninput=()=>{if(selecionado)qtd.value=mascararQuantidadeAvulsa(qtd.value,selecionado.unidade);};
    for(const campo of [pedido,loja,sep,codigo,qtd,obs]){campo.addEventListener('input',()=>{consentimento.checked=false;atualizarBotao();});campo.addEventListener('change',()=>{consentimento.checked=false;atualizarBotao();});}
    consentimento.onchange=atualizarBotao;
    const salvar=bot('Enviar ao açougueiro',async()=>{
      if(ocupado||consultandoPedido||consultandoProduto||!selecionado||!consentimento.checked)return;
      const n=qtd.value.trim().replace(',','.');
      if(!/^\d{1,24}$/.test(pedido.value.trim())||!loja.value||!sep.value||!/^\d{1,11}(?:\.\d{1,3})?$/.test(n)||Number(n)<=0||(selecionado.unidade==='UN'&&!Number.isInteger(Number(n)))){aviso.textContent='Preencha pedido, loja, açougueiro, produto e quantidade válida.';return;}
      ocupado=true;atualizarBotao();campos.forEach(x=>x.disabled=true);consultar.disabled=true;buscarProduto.disabled=true;
      try{
        const r=await req('enviar_avulsa',{chave,pedido:pedido.value.trim(),loja:loja.value,separador:sep.value,descricao:selecionado.descricao,sku:selecionado.sku,ean:selecionado.ean,unidade:selecionado.unidade,quantidade:n,observacao:obs.value.trim(),cliente_confirmado:true});
        if(r.modo!=='AVULSA_ENVIADA'||!r.id)throw Error('Envio não confirmado.');if(vigente()){input.value=pedido.value.trim();d.close();status.textContent='Sugestão avulsa enviada.';}
      }catch(e){if(vigente())aviso.textContent=(e.message||'Envio não confirmado.')+' Consulte a fila antes de criar outra sugestão.';}
      finally{ocupado=false;campos.forEach(x=>x.disabled=false);consultar.disabled=false;buscarProduto.disabled=false;qtd.disabled=!selecionado;destinos();atualizarBotao();}
    },'');
    const pedidoLinha=el('div',null,'gestao-acougue-busca');pedidoLinha.append(label('Número do pedido',pedido),consultar);
    const destinoLinha=el('div',null,'gestao-acougue-duas-colunas');destinoLinha.append(label('Loja',loja),label('Açougueiro',sep));
    const produtoLinha=el('div',null,'gestao-acougue-busca');produtoLinha.append(label('Produto',codigo),buscarProduto);
    const qlabel=el('label');qlabel.append(qtdLabel,qtd);
    const rodape=el('div',null,'gestao-acougue-duas-colunas');rodape.append(bot('Voltar',()=>{if(!ocupado)d.close();}),salvar);
    d.append(el('h2','Nova sugestão avulsa'),el('p','Consulte os dados existentes ou informe o número de um pedido ainda não importado.','nota'),pedidoLinha,pedidoMsg,destinoLinha,sepMsg,produtoLinha,lista,resumo,qlabel,label('Observação de preparo',obs),confirmarCliente,aviso,rodape);
    d.addEventListener('cancel',e=>{if(ocupado)e.preventDefault();});
    d.addEventListener('close',()=>{dialogo=null;d.remove();if(vivo())carregar();});
    root.append(d);dialogo=d;d.showModal();atualizarBotao();if(pedido.value.trim())consultarPedido();
  }
  const reconectar=()=>{if(document.visibilityState==='visible'&&navigator.onLine)void carregar(true);};
  window.addEventListener('online',reconectar);document.addEventListener('visibilitychange',reconectar);
  carregar();timer=setInterval(reconectar,15000);
  const fechar=()=>{fechado=true;clearInterval(timer);window.removeEventListener('online',reconectar);document.removeEventListener('visibilitychange',reconectar);dialogo?.close();root.remove();};
  fechar.podeNavegar=()=>!dialogo&&!busy&&!decidindo;
  return fechar;
}
