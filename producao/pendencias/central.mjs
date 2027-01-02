import {numeroWhatsApp} from './operacao-regras.mjs?v=20270101-operacao';
import {lerCapturaBackoffice,lojaDaCaptura} from './importar-backoffice.mjs?v=20270101';
import { abrirPendencias } from './staff.mjs?v=20270101-preferencia';
import { dataBrasilia } from './central-regras.mjs?v=20270101';

const el=(tag,text,cls)=>{
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
};
function bot(text,handler,cls){
  const b=el('button',text,cls);b.type='button';b.onclick=handler;return b;
}
function campo(text,input){const l=el('label',text);l.append(input);return l;}
const rotulos={todos:'Todas',a_tratar:'A tratar',aguardando:'Aguardando cliente',respondido:'Respondidas',processado:'Finalizadas',expirado:'Expiradas',cancelado:'Canceladas'};
const data=s=>s&&/^\d{4}-\d{2}-\d{2}$/.test(s)?s.split('-').reverse().join('/'):String(s||'—');

export function abrirCentralPendencias({host,atual,rpc,staffRpc,lojas=[],navegacaoInicial=null,podeConfigurar=false}){
  const css=new URL('./pendencias.css?v=20270101-botoes',import.meta.url).href;
  if(![...document.querySelectorAll('link[rel="stylesheet"]')].some(x=>x.href===css)){
    const l=el('link');l.rel='stylesheet';l.href=css;document.head.append(l);
  }
  let fechado=false,ocupado=false,editor=null,pagina=0;
  const root=el('section',null,'pendencias-dev pend-central');
  const lista=el('div'), detalhe=el('dialog',null,'pend-dialog pend-dialog-editor');detalhe.setAttribute('aria-label','Detalhes do pedido');
  const aviso=el('p','Consultando fila…','pend-nota');aviso.setAttribute('role','status');aviso.setAttribute('aria-live','polite');
  const filtros=el('fieldset',null,'pend-filtros');
  const busca=el('input');busca.type='search';busca.inputMode='numeric';busca.maxLength=40;busca.placeholder='Número do pedido';
  const buscarForm=el('form',null,'pend-busca');
  const buscar=el('button','Localizar pedido','pend-primario');buscar.type='submit';
  buscarForm.append(campo('Abrir pedido diretamente',busca),buscar);
  const dia=el('input');dia.type='date';dia.value=navegacaoInicial?.inicio||dataBrasilia();dia.required=true;
  const loja=el('select');loja.append(new Option('Todas as lojas autorizadas',''));
  for(const l of lojas){const rotulo=l.rotulo||l.nome;if(rotulo&&l.id)loja.append(new Option(rotulo,l.id));}
  if([...loja.options].some(o=>o.value===navegacaoInicial?.loja))loja.value=navegacaoInicial.loja;
  const estado=el('select');for(const [v,t] of Object.entries(rotulos))estado.append(new Option(t,v));
  if(Object.hasOwn(rotulos,navegacaoInicial?.status))estado.value=navegacaoInicial.status;
  const consultar=bot('Atualizar fila',()=>{pagina=0;void carregar();},'pend-primario');
  const hoje=bot('Hoje',()=>{dia.value=dataBrasilia();pagina=0;void carregar();});
  const grid=el('div',null,'pend-grid');grid.append(campo('Entrega / retirada',dia),campo('Loja',loja),campo('Situação',estado),consultar,hoje);
  const importar=el('dialog',null,'pend-dialog pend-dialog-importar');importar.setAttribute('aria-label','Importar pendências');
  importar.append(el('h2','Importar pendências'),el('p','Cole o código JSON copiado pela extensão do Backoffice.','pend-nota'));
  const texto=el('textarea');texto.rows=9;texto.maxLength=500000;texto.placeholder='Cole o JSON aqui';
  const erroImport=el('p','','pend-erro');erroImport.setAttribute('role','alert');
  const preparar=bot('Importar e conferir',async()=>{
    let alvo=null,captura=null;
    await executar(async()=>{
      captura=lerCapturaBackoffice(texto.value);
      const pedidos=await rpc('buscar',{pedido:captura.pedido});
      const encontrados=pedidos.filter(p=>lojaDaCaptura(p,captura.loja));
      if(encontrados.length!==1)throw Error('Pedido/loja não localizado. Importe o pedido pela rotina oficial.');
      alvo=encontrados[0];
    });
    if(alvo&&vivo()&&!ocupado){importar.close();texto.value='';abrir(alvo,captura);}
    else erroImport.textContent=aviso.textContent;
  },'pend-primario');
  const acoesImport=el('div',null,'pend-acoes');acoesImport.append(preparar,bot('Cancelar',()=>{if(!ocupado)importar.close();}));
  importar.append(texto,erroImport,acoesImport);
  const novo=bot('Importar pendências',()=>{erroImport.textContent='';importar.showModal();texto.focus();},'pend-primario');
  filtros.append(buscarForm,grid);
  const buscaResultados=el('section',null,'pend-resultados');buscaResultados.hidden=true;
  const indicadores=el('div',null,'pend-indicadores'),registros=el('div'),paginacao=el('div',null,'pend-acoes');
  const config=el('dialog',null,'pend-dialog pend-dialog-importar');config.setAttribute('aria-label','Configurar WhatsApp de retorno');
  const cfgLoja=el('select'),cfgTel=el('input'),cfgStatus=el('p','','pend-nota'),cfgCampos=el('fieldset'),cfgAcoes=el('div',null,'pend-acoes');
  cfgTel.type='tel';cfgTel.maxLength=25;cfgTel.placeholder='(33) 99999-9999';cfgStatus.setAttribute('role','status');
  let contatos=[],cfgBusy=false;
  function mostrarContato(){
    const c=contatos.find(x=>x.id===cfgLoja.value);
    cfgTel.value=c?.telefone||'';cfgStatus.textContent=c?.telefone?'Número de retorno configurado.':'Esta loja ainda não possui número de retorno.';
    salvar.disabled=!c||cfgBusy;
  }
  const salvar=bot('Salvar número',async()=>{
    if(cfgBusy||!config.open||!vivo())return;
    const telefone=numeroWhatsApp(cfgTel.value),id=cfgLoja.value,c=contatos.find(x=>x.id===id);
    if(!telefone||!c){cfgStatus.textContent='Informe a loja e um telefone válido com DDD.';return;}
    cfgBusy=true;cfgCampos.disabled=true;cfgStatus.textContent='Salvando…';
    try{
      const r=await rpc('salvar_contato_setor',{loja:id,telefone});
      if(r?.ok!==true)throw Error('Não foi possível salvar.');
      if(vivo()){c.telefone=telefone;cfgTel.value=telefone;cfgStatus.textContent='Número salvo para '+c.rotulo+'.';}
    }catch(e){if(vivo())cfgStatus.textContent=e?.message||'Não foi possível salvar.';}
    finally{cfgBusy=false;if(vivo())cfgCampos.disabled=false;}
  },'pend-primario');
  cfgLoja.onchange=mostrarContato;
  const fecharConfig=bot('Fechar',()=>{if(!cfgBusy)config.close();});cfgAcoes.append(salvar,fecharConfig);
  cfgCampos.append(campo('Loja',cfgLoja),campo('WhatsApp da empresa / setor',cfgTel),cfgAcoes);
  config.append(el('h2','Configurar WhatsApp de retorno'),el('p','Número utilizado pelo cliente após responder às pendências. A configuração vale para todos os pedidos desta loja.','pend-nota'),cfgCampos,cfgStatus);
  config.addEventListener('cancel',e=>{if(cfgBusy)e.preventDefault();});
  const configurar=bot('Configurar WhatsApp',async()=>{
    if(ocupado||editor||cfgBusy||!vivo())return;
    config.showModal();cfgCampos.disabled=true;cfgStatus.textContent='Consultando lojas…';cfgBusy=true;
    try{
      const r=await rpc('contatos_setor');
      if(!Array.isArray(r))throw Error('Configuração indisponível.');
      if(!vivo())return;contatos=r;cfgLoja.replaceChildren();
      for(const c of contatos)cfgLoja.append(new Option(c.rotulo,c.id));
      if(contatos.some(c=>c.id===loja.value))cfgLoja.value=loja.value;
      mostrarContato();if(!contatos.length)cfgStatus.textContent='Nenhuma loja disponível.';
    }catch(e){if(vivo()){contatos=[];cfgLoja.replaceChildren();cfgTel.value='';cfgStatus.textContent=e?.message||'Não foi possível consultar.';}}
    finally{cfgBusy=false;if(vivo()){cfgCampos.disabled=false;salvar.disabled=!contatos.length;}}
  });
  const topo=el('div',null,'pend-editor-topo'),acoesTopo=el('div',null,'pend-acoes pend-acoes-topo');
  const baixar=el('a','Baixar extensão 0.5.1','pend-download');
  baixar.href=new URL('./extensao/bigmais-extensao-captura-v0.5.1.zip',import.meta.url).href;
  baixar.download='bigmais-extensao-captura-v0.5.1.zip';baixar.title='Pacote ZIP com visual atualizado; extraia e carregue a pasta no Chrome ou Edge.';
  if(podeConfigurar)acoesTopo.append(configurar);acoesTopo.append(baixar,novo);topo.append(el('h2','Central de Pendências'),acoesTopo);
  lista.append(topo,el('p','Acompanhe as respostas e importe novas pendências.','pend-nota'),filtros,indicadores,buscaResultados,registros,paginacao);
  root.append(aviso,lista,importar,detalhe,config);host.replaceChildren(root);
  detalhe.addEventListener('cancel',e=>{e.preventDefault();if(editor?.podeNavegar()){detalhe.close();editor=null;detalhe.replaceChildren();void carregar();}});
  importar.addEventListener('cancel',e=>{if(ocupado)e.preventDefault();});
  const vivo=()=>!fechado&&root.isConnected&&atual();
  function msg(t,erro=false){if(vivo()){aviso.textContent=t;aviso.classList.toggle('pend-erro',erro);}}
  async function executar(fn){
    if(!vivo()||ocupado||editor)return;
    ocupado=true;filtros.disabled=true;root.setAttribute('aria-busy','true');
    try{await fn();}catch(e){msg(e?.message||'Consulta indisponível. Tente novamente.',true);}
    finally{ocupado=false;if(vivo()){filtros.disabled=false;root.removeAttribute('aria-busy');}}
  }
  function abrir(p,captura=null){
    if(!vivo()||ocupado||editor)return;
    detalhe.showModal();msg('Pedido #'+p.pedido+' · '+p.loja);
    editor=abrirPendencias({host:detalhe,pedidoPk:p.pedido_pk,rpc:staffRpc,centralRpc:rpc,atual:vivo,captura,
      onClose:()=>{if(!vivo())return;editor=null;detalhe.close();detalhe.replaceChildren();void carregar();}});
    detalhe.scrollTop=0;
  }
  function card(p,daFila){
    const c=el('article',null,'pend-card pend-fila-item'), info=el('div');
    info.append(el('h3','Pedido #'+p.pedido),el('p',p.loja+' · '+data(p.dia)+' · '+(p.status||'—'),'pend-nota'));
    if(daFila){
      const tag=el('span',rotulos[p.estado]||p.estado,'pend-estado pend-estado-'+p.estado);
      info.append(tag,el('p',p.itens+' item(ns)'+(p.estado==='a_tratar'&&p.candidatos>0?' · '+p.candidatos+' candidato(s) do coletor':'')+(p.estado==='aguardando'&&p.expira_em?' · Prazo: '+new Date(p.expira_em).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):''),'pend-nota'));
      if(['respondido','processado'].includes(p.estado)&&p.respostas){const r=p.respostas;info.append(el('p',r.aceitos+' aceito(s) · '+r.retirar+' retirada(s) · '+r.outros+' outra(s) opção(ões)','pend-nota'));}
    }
    c.append(info,bot(p.estado==='a_tratar'?'Tratar':'Ver',()=>abrir(p),'pend-primario'));
    return c;
  }
  function render(d){
    indicadores.replaceChildren();
    for(const k of ['a_tratar','aguardando','respondido','processado','expirado','cancelado']){
      const b=bot('',()=>{estado.value=k;pagina=0;void carregar();},'pend-indicador');
      b.append(el('span',rotulos[k]),el('strong',String(d.contagens?.[k]||0)));
      b.setAttribute('aria-pressed',String(estado.value===k));indicadores.append(b);
    }
    registros.replaceChildren(el('h3','Fila · '+d.total+' pedido(s)'));
    if(!d.registros.length)registros.append(el('p','Nenhuma pendência para estes filtros. Você pode abrir um pedido pelo número ou escolher outra data.','pend-nota'));
    else for(const p of d.registros)registros.append(card(p,true));
    paginacao.replaceChildren();
    const anterior=bot('Anterior',()=>{if(pagina>0){pagina--;void carregar();}});
    const proximo=bot('Próxima',()=>{pagina++;void carregar();});
    anterior.disabled=pagina===0;proximo.disabled=(pagina+1)*30>=d.total;
    paginacao.append(anterior,el('span','Página '+(pagina+1)),proximo);
  }
  function carregar(){
    return executar(async()=>{
      if(!dia.value)throw Error('Informe a data prevista.');
      msg('Consultando fila…');
      const d=await rpc('fila',{dia:dia.value,loja:loja.value,estado:estado.value,pagina});
      if(!vivo())return;
      if(!Array.isArray(d?.registros))throw Error('Fila indisponível.');
      render(d);msg('Fila atualizada · '+new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'}));
    });
  }
  buscarForm.onsubmit=e=>{
    e.preventDefault();
    void executar(async()=>{
      const numero=busca.value.trim();
      if(!numero)throw Error('Informe o número do pedido.');
      msg('Localizando pedido…');buscaResultados.hidden=true;buscaResultados.replaceChildren();
      const pedidos=await rpc('buscar',{pedido:numero});
      if(!vivo())return;
      if(!Array.isArray(pedidos))throw Error('Busca indisponível.');
      buscaResultados.hidden=false;
      buscaResultados.append(el('h3','Resultado da busca'),el('p',pedidos.length?pedidos.length+' pedido(s) localizado(s). Confira a loja.':'Pedido não localizado nas lojas autorizadas.','pend-nota'));
      for(const p of pedidos)buscaResultados.append(card(p,false));
      msg('Busca concluída.');
    });
  };
  for(const f of [dia,loja,estado])f.addEventListener('change',()=>{pagina=0;void carregar();});
  const fechar=()=>{fechado=true;if(detalhe.open)detalhe.close();if(importar.open)importar.close();if(config.open)config.close();root.remove();editor=null;};
  fechar.podeNavegar=()=>!ocupado&&!importar.open&&!config.open&&(!editor||editor.podeNavegar());
  fechar.podeReaproveitarAba=m=>m==='pendencias';
  fechar.atualizarDados=()=>editor?editor.atualizarDados():carregar();
  fechar.estadoNavegacao=()=>({aba:'pendencias',inicio:dia.value,loja:loja.value,status:estado.value});
  void carregar();
  return fechar;
}
