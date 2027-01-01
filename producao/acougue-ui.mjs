import { noPeriodoAcougue } from './acougue-periodo.mjs?v=2';
// Painel de preparo. Reutiliza as designações e operações autorizadas do coletor.
import { referenciaUnidadesPeso, textoReferenciaUnidadesPeso } from './coletor-ui.mjs?v=v740-pendencias-20270101';

const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
const cmp = (a,b) => String(a ?? '').localeCompare(String(b ?? ''), 'pt-BR', {numeric:true,sensitivity:'base'});
const id = i => i._avulsa ? 'avulsa:'+i._avulsa.id : String(i.designacao_id) + ':' + String(i.item_id) + (i._sug ? ':s'+i._sug.id : '');
const pedido = i => [i.loja_id,i.pedido_id].join(':');
const pendente = i => ['DESIGNADO','EM_SEPARACAO'].includes(i.situacao_separacao) && !i.finalizado_em && i.aguardando_cliente!==true;
const carne = i => i.painel_preparo === true;
// Avulsas já chegam filtradas pelo servidor para o açougueiro autorizado.
// Enquanto pendentes, independem da previsão de entrega do pedido.
export const avulsasPendentesAcougue = avulsas => avulsas.filter(s => s.situacao === 'PENDENTE');
const decimal = v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v)>=0 ? Number(v) : null;
const moeda = v => v === null ? 'Não informado' : v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const peso = (v,u) => Number(v).toLocaleString('pt-BR',{minimumFractionDigits:u==='KG'?3:0,maximumFractionDigits:3})+' '+(u==='KG'?'kg':u);
export function valoresAcougue(i) {
  const total=decimal(i.valor_origem), qtd=decimal(i.qtd_origem), informado=decimal(i.preco_venda), designada=decimal(i.quantidade_designada);
  const unit=total!==null && qtd>0 ? total/qtd : informado;
  const porcao=total!==null && qtd===designada ? total : unit!==null && designada!==null ? unit*designada : null;
  return {unit,porcao,estimada:!(total!==null && qtd===designada)};
}
export function filaAcougue(rows,modo='pedido') {
  const base=rows.filter(i=>carne(i)&&pendente(i));
  const designacoes=new Map();
  for(const i of base){
    const k=String(i.designacao_id);
    if(!designacoes.has(k))designacoes.set(k,[]);
    designacoes.get(k).push(i);
  }
  const envio=g=>g.map(i=>Date.parse(i.designacao_enviada_em)).filter(Number.isFinite).sort((a,b)=>a-b)[0];
  const lotes=[...designacoes.values()].map(g=>({g,t:envio(g)}));
  const todosComEnvio=lotes.every(l=>l.t!==undefined);
  lotes.sort((a,b)=>(todosComEnvio?a.t-b.t:0)||cmp(a.g[0].designacao_id,b.g[0].designacao_id));
  // A classificação por pedido ou produto nunca atravessa a designação.
  return lotes.flatMap(({g})=>{
    g.sort((a,b)=>cmp(a.loja_id,b.loja_id)||cmp(a.pedido_id,b.pedido_id)||cmp(a.descricao,b.descricao)||cmp(a.item_id,b.item_id));
    const grupos=new Map();
    for(const i of g){
      const k=modo==='produto'?JSON.stringify([i.loja_id,i.sku||i.descricao,i.unidade_designada]):pedido(i);
      if(!grupos.has(k))grupos.set(k,[]);
      grupos.get(k).push(i);
    }
    const internos=[...grupos.values()];
    if(modo==='produto')internos.sort((a,b)=>cmp(a[0].descricao,b[0].descricao)||cmp(a[0].sku,b[0].sku)||cmp(a[0].loja_id,b[0].loja_id)||cmp(a[0].unidade_designada,b[0].unidade_designada));
    return internos.flat();
  });
}

// Pendências de atendimento são informativas, nunca uma trava global de preparo.
export function pendenciasClienteAcougue(rows){
  return rows.filter(i=>carne(i)&&!i.finalizado_em&&i.aguardando_cliente===true)
    .sort((a,b)=>cmp(a.designacao_id,b.designacao_id)||cmp(a.pedido_id,b.pedido_id)||cmp(a.item_id,b.item_id));
}
// O servidor continua sendo a autoridade sobre o encerramento integral da designação.
export function designacoesProntas(rows){
  const grupos=new Map();
  for(const x of rows.filter(i=>!i.finalizado_em)){
    if(!grupos.has(x.designacao_id))grupos.set(x.designacao_id,[]);
    grupos.get(x.designacao_id).push(x);
  }
  return [...grupos].filter(([d,g])=>d&&g.every(x=>x.canal_inicio==='ACOUGUE'&&['SEPARADO','DIVERGENCIA'].includes(x.situacao_separacao))&&!g.some(x=>x.aguardando_cliente||(x.sugestoes||[]).some(s=>s.situacao==='PENDENTE'))).map(([d])=>d);
}
// A confirmação continua no servidor. Uma recusa com o mesmo estado da fila
// não deve provocar a mesma mutação em todos os ciclos de leitura.
export function criarControleFinalizacoesAcougue({agora=Date.now,intervalo=120000}={}){
  const recusas=new Map();
  function planejar(rows,forcar=false){
    const prontos=designacoesProntas(rows), ativos=new Set(prontos.map(String));
    for(const chave of recusas.keys())if(!ativos.has(chave))recusas.delete(chave);
    const grupos=new Map();
    for(const i of rows){
      const chave=String(i.designacao_id);
      if(!ativos.has(chave))continue;
      if(!grupos.has(chave))grupos.set(chave,[]);
      const sugestoes=(i.sugestoes||[]).map(s=>JSON.stringify([
        s.id,s.situacao,s.decisao_cliente,s.quantidade_autorizada,s.decisao_em
      ])).sort();
      grupos.get(chave).push(JSON.stringify([
        i.item_id,i.revisao_execucao,i.revisao_conferencia,i.situacao_separacao,
        i.origem_superada,i.canal_inicio,i.finalizado_em,i.aguardando_cliente,sugestoes
      ]));
    }
    return prontos.map(d=>{
      const chave=String(d),assinatura=JSON.stringify((grupos.get(chave)||[]).sort());
      const anterior=recusas.get(chave);
      const esperar=!forcar&&anterior?.assinatura===assinatura&&agora()<anterior.ate;
      return {d,assinatura,tentar:!esperar,motivo:esperar?anterior.motivo:''};
    });
  }
  function recusar(d,assinatura,motivo){
    recusas.set(String(d),{assinatura,motivo,ate:agora()+intervalo});
  }
  function confirmar(d){recusas.delete(String(d));}
  return {planejar,recusar,confirmar};
}

const diaLocal = v=>new Date(v??Date.now()).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
const horaLocal = v=>new Date(v).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});
const historicoStatus={PREPARADO:'Preparado',INDISPONIVEL:'Indisponível',PARCIAL:'Parcial',RECUSADA:'Cliente recusou'};
export function resumoHistoricoAcougue(eventos){
  return {preparados:eventos.filter(x=>x.situacao==='PREPARADO').length,faltas:eventos.filter(x=>['INDISPONIVEL','PARCIAL'].includes(x.situacao)).length,recusas:eventos.filter(x=>x.situacao==='RECUSADA').length};
}
// O histórico é informativo; não participa da validação da fila ou de uma baixa.
// Guarda somente os totais da sessão e do dia vigente, nunca a lista de eventos.
export function criarResumoHistoricoAcougue({
  request,
  atual,
  agora = () => Date.now(),
  intervalo = 180000,
}) {
  let registro = null;
  let tentativa = null;
  let emCurso = null;
  let geracao = 0;

  function obter() {
    return atual() && registro?.dia === diaLocal(agora()) ? registro : null;
  }

  function invalidar() {
    geracao++;
    registro = null;
    tentativa = null;
    emCurso = null;
  }

  async function atualizar(forcar = false) {
    if (!atual()) return null;
    const inicio = agora();
    const dia = diaLocal(inicio);
    if (emCurso?.dia === dia) return emCurso.promise;
    if (!forcar && tentativa?.dia === dia && inicio - tentativa.em < intervalo) {
      return obter();
    }
    const g = ++geracao;
    tentativa = { dia, em: inicio };
    const promise = Promise.resolve().then(async () => {
      try {
        const h = await request('acougue_historico', { data: dia });
        if (!atual() || g !== geracao || dia !== diaLocal(agora())) return null;
        if (h.modo !== 'HISTORICO_ACOUGUE' || !Array.isArray(h.eventos) ||
            (h.data != null && h.data !== dia)) throw Error('Histórico não confirmado.');
        registro = { dia, em: agora(), totais: resumoHistoricoAcougue(h.eventos) };
        return registro;
      } catch {
        if (g === geracao) registro = null;
        return null;
      } finally {
        if (g === geracao) emCurso = null;
      }
    });
    emCurso = { dia, promise };
    return promise;
  }

  return { obter, atualizar, invalidar };
}

// inputmode solicita o teclado nativo sem converter códigos em números.
export function configurarCampoSugestao(campo,modo='codigo'){
  const descricao=modo==='descricao';
  campo.type='text';
  campo.inputMode=descricao?'text':'numeric';
  campo.placeholder=descricao?'Nome do produto':'SKU, EAN ou código de balança';
  campo.autocomplete='off';
  campo.spellcheck=false;
  campo.setAttribute('autocapitalize','off');
  campo.setAttribute('enterkeyhint','search');
}
// O tablet mantém a cadência ativa e reduz leituras quando a fila está vazia.
// Erros e pendências locais mantêm o intervalo curto; reconexão é tratada à parte.
export function intervaloConsultaAcougue({ valido, rows, avulsas, bloqueadas }) {
  const pendencia = rows.some(i => !i.finalizado_em) ||
    avulsas.some(i => i.situacao === 'PENDENTE') || bloqueadas.length > 0;
  return !valido || pendencia ? 30000 : 60000;
}
export function consultaAutomaticaAcougue({ agora, ultimaTentativa, intervalo, visivel, online, ocupado }) {
  return visivel && online && !ocupado && agora - ultimaTentativa >= intervalo;
}

export function abrirAcougue({host,atual,request,receberAtualizacao,aoMudarDesignacao}) {
  const el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;return n;};
  const bot=(t,fn,cls='sec')=>{const n=el('button',t,cls);n.type='button';n.onclick=fn;return n;};
  const root=el('div',null,'acougue-painel');
  const top=el('div',null,'acougue-topo'), status=el('p','','acougue-status'), body=el('div',null,'acougue-conteudo');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  let rows=[], avulsas=[], bloqueadas=[], atualId='', busy=false, encerrado=false, valido=false, modal=null, timer=null, mostrarPendencias=false;
  let ultimaTentativa = 0;
  const vivo=()=>!encerrado&&atual();
  const resumoDia = criarResumoHistoricoAcougue({ request, atual: vivo });
  const controleFinalizacoes=criarControleFinalizacoesAcougue();
  const atualizar=bot('Atualizar',()=>carregar(false,true));
  let modoFila='pedido';
  const chaveModo='bigmais:acougue:sequencia:v1';
  try{if(localStorage.getItem(chaveModo)==='produto')modoFila='produto';}catch{}
  const modos=el('div',null,'acougue-modos');modos.setAttribute('role','group');modos.setAttribute('aria-label','Sequência dos preparos');
  const porPedido=bot('Por pedido',()=>alternarSequencia('pedido'));
  const porProduto=bot('Por produto',()=>alternarSequencia('produto'));
  function atualizarModo(){porPedido.setAttribute('aria-pressed',String(modoFila==='pedido'));porProduto.setAttribute('aria-pressed',String(modoFila==='produto'));}
  function alternarSequencia(modo){
    if(!vivo()||busy||modal||modo===modoFila)return;
    modoFila=modo;atualId='';atualizarModo();
    try{localStorage.setItem(chaveModo,modoFila);}catch{}
    // Reconsultar antes de exibir o novo primeiro item, inclusive para assumir a designação correta.
    void carregar();
  }
  modos.append(porPedido,porProduto);atualizarModo();
  // O painel inteiro (incluindo diálogos) é a raiz da tela cheia; só o preparo fica em destaque.
  let foco=false, nativo=false, alternando=false;
  const filaCompacta=el('span','','acougue-foco-fila');
  const cheia=bot('Tela cheia',alternarFoco,'sec acougue-foco-toggle');
  cheia.setAttribute('aria-pressed','false');
  function definirFoco(ativo){
    foco=ativo;root.classList.toggle('acougue-foco',ativo);
    cheia.textContent=ativo?'Sair da tela cheia':'Tela cheia';
    cheia.setAttribute('aria-pressed',String(ativo));
  }
  function mudouTelaCheia(){
    if(document.fullscreenElement===root){nativo=true;return;}
    if(nativo){nativo=false;definirFoco(false);}
  }
  async function alternarFoco(){
    if(!vivo()||alternando)return;
    alternando=true;
    try{
      if(foco){
        if(document.fullscreenElement===root)await document.exitFullscreen();
        nativo=false;definirFoco(false);
      }else{
        definirFoco(true);
        // Fallback mantém o modo de foco em tablets/navegadores sem Fullscreen API.
        if(typeof root.requestFullscreen==='function'&&!document.fullscreenElement){
          try{await root.requestFullscreen();if(vivo())nativo=document.fullscreenElement===root;else if(document.fullscreenElement===root)await document.exitFullscreen();}catch{/* modo de foco CSS preservado */}
        }
      }
    }catch{if(vivo())status.textContent='Não foi possível sair da tela cheia. Use o controle do navegador.';}
    finally{alternando=false;}
  }
  function escaparFoco(e){
    if(e.key==='Escape'&&foco&&!nativo&&!modal){e.preventDefault();alternarFoco();}
  }
  document.addEventListener('fullscreenchange',mudouTelaCheia);
  document.addEventListener('keydown',escaparFoco);
  const hist=bot('Histórico',()=>historico());
  // Tablet: somente a previsão do dia vigente em São Paulo, recalculada a cada atualização.
  const recorte=i=>noPeriodoAcougue(i,'hoje');
  top.append(el('h2','Preparo de carnes'),filaCompacta,modos,atualizar,hist,cheia);
  root.append(top,status,body);host.replaceChildren(root);
  function bloquear(v){busy=v;for(const b of root.querySelectorAll('button'))if(b!==cheia)b.disabled=v||(!valido&&b.dataset.exigeFila==='sim');atualizar.disabled=v;}
  async function ler(){
    ultimaTentativa = Date.now();
    const [r,av]=await Promise.all([request('coletor_listar',{}),request('acougue_avulsas',{})]);
    if(!vivo())return false;
    if(r.modo!=='DEPARTAMENTOS'||!Array.isArray(r.itens))throw Error('Lista inválida.');
    if(av.modo!=='AVULSAS_ACOUGUE'||!Array.isArray(av.avulsas))throw Error('Fila avulsa indisponível.');
    avulsas=av.avulsas;bloqueadas=r.bloqueadas||[];
    rows=r.itens.filter(carne);valido=true;
    const i=fila()[0];
    if(i && !i._avulsa && !i.canal_inicio && !i.finalizado_em){
      const a=await request('coletor_abrir',{designacao_id:i.designacao_id});
      if(a.modo!=='ABERTURA'||a.designacao_id!==i.designacao_id)throw Error('Abertura não confirmada.');
      const novo=await request('coletor_listar',{});
      if(!vivo())return false;
      if(novo.modo!=='DEPARTAMENTOS'||!Array.isArray(novo.itens))throw Error('Lista inválida.');
      rows=novo.itens.filter(carne);
    }
    return true;
  }
  async function carregar(silencioso=false,forcarFinalizacao=false){
    if(!vivo()||busy||modal)return;
    bloquear(true);
    if(!silencioso)status.textContent='Consultando designações…';
    try {
      if (await ler()) {
        const conclusao = await concluirProntas(forcarFinalizacao);
        await resumoDia.atualizar(!silencioso || conclusao.alterou);
        if (!vivo()) return;
        status.textContent = conclusao.mensagem || (bloqueadas.length
          ? 'Registros locais preservados. Designações aguardando conciliação: ' + bloqueadas.map(x => '#'+x).join(', ')
          : 'Fila atualizada.');
        render();
      }
    }
    catch(e){valido=false;status.textContent='Consulta não confirmada. Atualize antes de preparar.';render();}
    finally{if(vivo())bloquear(false);}
  }
  function card(label,value){
    const n=el('div',null,'acougue-dado');n.append(el('span',label),el('strong',value));return n;
  }
  function fila(){
    const orig=filaAcougue(rows.filter(recorte),modoFila);
    const alternativas=rows.filter(recorte).filter(i=>!i.finalizado_em&&i.situacao_separacao!=='REVISAR')
      .flatMap(i=>(i.sugestoes||[]).filter(s=>s.situacao==='PENDENTE'&&s.decisao_cliente==='APROVADA'&&s.quantidade_autorizada!=null).map(s=>({...i,_sug:s,descricao:s.descricao,sku:s.sku,ean:s.ean,quantidade_designada:s.quantidade_autorizada,unidade_designada:s.unidade,observacao:s.observacao_autorizada})))
      .sort((a,b)=>cmp(a._sug.decisao_em||a._sug.criado_em,b._sug.decisao_em||b._sug.criado_em)||cmp(a._sug.id,b._sug.id));
    const livres=avulsasPendentesAcougue(avulsas).map(s=>({...s,_avulsa:s,_sug:s,designacao_id:null,item_id:null,quantidade_designada:s.quantidade,unidade_designada:s.unidade}));
    const prioritarias=[...livres,...alternativas].sort((a,b)=>cmp(a._sug.decisao_em||a._sug.criado_em,b._sug.decisao_em||b._sug.criado_em)||cmp(id(a),id(b)));
    const all=[...prioritarias,...orig.filter(i=>!alternativas.some(s=>s.designacao_id===i.designacao_id&&s.item_id===i.item_id))];
    const atual=all.find(i=>id(i)===atualId);
    // Preserve only the item already displayed; all others follow priority then chronological designation order.
    const f=atual?[atual,...all.filter(i=>id(i)!==atualId)]:all;
    atualId=f[0]?id(f[0]):'';return f;
  }
  function render(){
    if(!vivo())return;
    body.replaceChildren();
    const f=fila(),i=f[0], ativos=rows.filter(recorte).filter(x=>!x.finalizado_em);
    filaCompacta.textContent=i?'Na fila: '+f.length+' · '+Math.max(0,f.length-1)+' depois deste':'Nenhum preparo na fila';
    const resumo=el('div',null,'acougue-resumo');
    const registroResumo = resumoDia.obter();
    const totais = registroResumo?.totais ?? null;
    resumo.append(card('Na fila agora',String(f.length)),card('Preparados hoje',totais?String(totais.preparados):'—'),card('Indisponíveis / parciais hoje',totais?String(totais.faltas):'—'));
    const horaResumo = registroResumo ? ' Totais atualizados às ' + horaLocal(registroResumo.em) + '.' : ' Totais indisponíveis; consulte o histórico ou toque em Atualizar.';
    body.append(resumo,el('p','Fila atual: inclui o preparo em andamento e alternativas liberadas. Os totais do dia incluem designações encerradas, sugestões e avulsas; recusas são registradas à parte no histórico.' + horaResumo,'acougue-contador-nota'));
    const esperando=pendenciasClienteAcougue(ativos);
    if(esperando.length){
      const d=el('details',null,'acougue-pendencias-cliente');
      d.open=mostrarPendencias;d.addEventListener('toggle',()=>{mostrarPendencias=d.open;});
      d.append(el('summary',esperando.length+' item(ns) aguardando cliente · '+new Set(esperando.map(x=>x.designacao_id)).size+' designação(ões) · outros preparos liberados'));
      d.append(el('p','A gestão resolverá as sugestões. Não é necessário aguardar para preparar outros itens ou receber novas designações.','nota'));
      for(const x of esperando){
        const linha=el('div',null,'acougue-pendencia-cliente');
        linha.append(el('strong',x.descricao),el('p','Pedido #'+x.pedido_id+' · Designação #'+x.designacao_id,'nota'));
        d.append(linha);
      }
      body.append(d);
    }
    const revisao=ativos.filter(x=>x.situacao_separacao==='REVISAR');
    if(revisao.length)body.append(el('p',revisao.length+' item(ns) em revisão de origem. Consulte a gestão antes de preparar.','acougue-alerta'));
    if(!i){if(valido)aoMudarDesignacao?.('');const c=el('section',null,'painel acougue-sem-preparo');c.append(el('h2',valido?'Nenhum preparo disponível agora':'Fila indisponível'),el('p',!valido?'Atualize a fila antes de operar.':esperando.length?'A fila está livre. As pendências de cliente não impedem novas designações; os preparos aparecerão automaticamente.':'Nenhum preparo pendente para hoje. Novas designações e sugestões aparecerão automaticamente.'));body.append(c);}
    else{
      aoMudarDesignacao?.(i.iniciado_coletor_em?i.designacao_id:'');
      const layout=el('div',null,'acougue-layout'), main=el('article',null,'painel acougue-atual'), aside=el('aside',null,'painel acougue-lateral');
      const mesmos=ativos.filter(x=>x.designacao_id===i.designacao_id&&pedido(x)===pedido(i));
      const cab=el('div',null,'acougue-cabecalho');
      cab.append(el('span',i._sug?'SUGESTÃO · PRIORIDADE':'PREPARO ATUAL'),el('span','Pedido #'+i.pedido_id+(i._avulsa?' · Avulsa':i._sug?' · Alternativa autorizada': ' · '+Math.min(mesmos.length,mesmos.filter(x=>x.concluido_em).length+1)+' de '+mesmos.length)));
      main.append(cab);
      const produto=el('div',null,'acougue-produto');
      produto.append(el('h1',i.descricao),el('p','SKU '+(i.sku||'—')+' · EAN '+(i.ean||'—'),'acougue-codigo'));
      if(i._avulsa)produto.append(el('p','Sugestão avulsa do portal · sem designação','acougue-sugestao-destaque'));else if(i._sug)produto.append(el('p','Cliente autorizou · Original: '+(rows.find(x=>x.designacao_id===i.designacao_id&&x.item_id===i.item_id)?.descricao||'—'),'acougue-sugestao-destaque'));
      const quantidade=el('div',null,'acougue-peso');
      quantidade.append(el('strong',Number(i.quantidade_designada).toLocaleString('pt-BR',{minimumFractionDigits:i.unidade_designada==='KG'?3:0,maximumFractionDigits:3})),el('span',i.unidade_designada==='KG'?'kg':i.unidade_designada));
      produto.append(quantidade);
      const unidades=i._sug?null:referenciaUnidadesPeso(i);if(unidades)produto.append(el('p',textoReferenciaUnidadesPeso(i)));
      const v=i._avulsa?{unit:decimal(i.valor_unitario),porcao:decimal(i.valor_unitario)===null?null:Number(i.valor_unitario)*Number(i.quantidade_designada),estimada:false}:i._sug?{unit:null,porcao:null,estimada:false}:valoresAcougue(i), precos=el('div',null,'acougue-precos');
      if(!i._sug){precos.append(card(i.unidade_designada==='KG'?'Valor do kg':'Valor unitário',moeda(v.unit)),card('Valor da porção'+(v.estimada?' (estimado)':''),moeda(v.porcao)));produto.append(precos);}
      const obs=el('div',null,'acougue-obs');obs.append(el('small',i._sug?'PREPARO AUTORIZADO PELO CLIENTE':'OBSERVAÇÃO DE PREPARO'),el('p',i.observacao||(i._sug?'Sem instrução especial de corte ou preparo.':'Sem observação informada.')));produto.append(obs);
      const meta=el('div',null,'acougue-meta');
      meta.append(card('Pedido','#'+i.pedido_id),card('Rota',i.rota||'—'),card('Previsão',i.data_prevista?String(i.data_prevista).slice(0,10).split('-').reverse().join('/'):'—'),card('Loja',i.loja||'—'),card('Origem',i._avulsa?'Sugestão avulsa':'#'+i.designacao_id));
      produto.append(meta);main.append(produto);
      const a=el('div',null,'acougue-acoes');
      a.append(bot('Indisponível',()=>i._sug?resolver(i,'INDISPONIVEL'):indisponivel(i),'acougue-falta'),bot('Preparado',()=>i._sug?resolver(i,'PREPARADO'):confirmar(i),'acougue-ok'));for(const b of a.querySelectorAll('button')){b.dataset.exigeFila='sim';b.disabled=busy||!valido;}main.append(a);
      if(!valido)main.append(el('p','Atualize a fila antes de confirmar.','acougue-alerta'));
      const cabFila=el('div',null,'acougue-lateral-topo');
      cabFila.append(el('h2','Próximos preparos'),el('p',Math.max(0,f.length-1)+' na fila · '+mesmos.filter(x=>x.concluido_em).length+' de '+mesmos.length+' itens do pedido registrados.'));
      const lista=el('div',null,'acougue-lista');
      for(const [pos,x] of f.slice(1).entries()){
        const n=el('div',null,'acougue-fila'), texto=el('div');
        texto.append(el('strong',(x._sug?'SUGESTÃO · ':'')+x.descricao),el('p','Pedido #'+x.pedido_id+' · '+(x.rota||'—')+(x.designacao_id?' · Designação #'+x.designacao_id:' · Avulsa')));
        if(x.observacao)texto.append(el('p',x.observacao));
        n.append(el('span',String(pos+2).padStart(2,'0'),'acougue-num'),texto,el('span',peso(x.quantidade_designada,x.unidade_designada),'acougue-fila-peso'));lista.append(n);
      }
      if(f.length===1)lista.append(el('p','Nenhum outro preparo na fila.','nota'));
      aside.append(cabFila,lista,el('div',modoFila==='produto'?'Por designação → produto (SKU) · sugestões liberadas têm prioridade':'Por designação → pedido · sugestões liberadas têm prioridade','acougue-lateral-rodape'));
      layout.append(main,aside);body.append(layout);
    }
    const comSug=ativos.flatMap(x=>(x.sugestoes||[]).filter(s=>s.situacao!=='PENDENTE').map(s=>({x,s})));
    if(comSug.length){const n=el('section',null,'painel acougue-sugestoes');n.append(el('h2','Sugestões registradas'));for(const {x,s} of comSug)n.append(el('p','Pedido #'+x.pedido_id+' · '+s.descricao+' · '+s.situacao+' · SKU '+s.sku+' · EAN '+s.ean+' · '+(s.observacao_autorizada||'Sem instrução especial')));body.append(n);}

  }
  function dialog(titulo,abrirAgora=true){
    if(modal)modal.close();
    const d=el('dialog',null,'acougue-dialog');d.append(el('h2',titulo));root.append(d);modal=d;
    d.addEventListener('close',()=>{if(modal===d)modal=null;d.remove();});if(abrirAgora)d.showModal();return d;
  }
  function label(t,input){const n=el('label',t);n.append(input);return n;}
  function confirmar(i){
    if(!valido||busy)return;
    baixar(i,String(i.quantidade_designada),'','');
  }
  function indisponivel(i){
    if(!valido||busy)return;
    const d=dialog('Produto indisponível',false), codigo=el('input'), result=el('div',null,'acougue-catalogo'), aviso=el('p','','acougue-alerta');
    let modoBusca='codigo';
    configurarCampoSugestao(codigo,modoBusca);codigo.maxLength=100;codigo.autofocus=true;
    const alternarTeclado=bot('Pesquisar por descrição',()=>{
      codigo.blur();
      modoBusca=modoBusca==='codigo'?'descricao':'codigo';
      configurarCampoSugestao(codigo,modoBusca);
      alternarTeclado.textContent=modoBusca==='codigo'?'Pesquisar por descrição':'Pesquisar por código';
      codigo.focus();
    });
    result.setAttribute('aria-live','polite');
    let sugestao=null, buscando=false, espera=null, revisao=0, repetir=false;
    const vigente=()=>vivo()&&modal===d&&d.open;
    d.append(el('p',i.descricao+' · '+peso(i.quantidade_designada,i.unidade_designada)+' · Pedido #'+i.pedido_id));
    function agendar(){
      clearTimeout(espera);
      if(!vigente()||codigo.value.trim().length<2)return;
      espera=setTimeout(()=>{espera=null;consultar();},350);
    }
    async function consultar(){
      if(!vigente()||codigo.value.trim().length<2||sugestao)return;
      if(buscando){repetir=true;return;}
      const c=codigo.value.trim(), v=revisao;
      buscando=true;repetir=false;result.textContent='Consultando…';
      try{
        const r=await request('acougue_buscar',{designacao_id:i.designacao_id,item_id:i.item_id,codigo:c},AbortSignal.timeout(12000));
        if(!vigente()||v!==revisao||codigo.value.trim()!==c)return;
        result.replaceChildren();
        if(r.modo!=='CATALOGO_ACOUGUE'||!Array.isArray(r.produtos))throw Error('Consulta não confirmada.');
        if(!r.produtos.length){result.textContent='Nenhum produto localizado.';return;}
        for(const p of r.produtos){
          const n=bot('',()=>{
            revisao++;clearTimeout(espera);repetir=false;sugestao=p;
            result.replaceChildren(el('strong',p.descricao),el('p','SKU '+p.sku+' · EAN '+p.ean,'nota'));
            aviso.textContent='';
          },'sec acougue-catalogo-item');
          n.append(el('strong',p.descricao),el('span','SKU '+p.sku+' · EAN '+p.ean+(p.prioridade===1?' · Código de balança':'')));
          result.append(n);
        }
      }catch{if(vigente()&&v===revisao)result.textContent='Consulta indisponível. Toque em buscar para tentar novamente.';}
      finally{buscando=false;if(repetir&&vigente()&&!sugestao){repetir=false;agendar();}}
    }
    const buscar=bot('Buscar novamente',()=>{clearTimeout(espera);espera=null;consultar();});
    codigo.addEventListener('input',()=>{
      revisao++;sugestao=null;repetir=false;clearTimeout(espera);espera=null;aviso.textContent='';
      result.textContent=codigo.value.trim().length<2?'Digite ao menos dois caracteres.':'Buscando produtos…';agendar();
    });
    codigo.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();buscar.click();}});
    d.addEventListener('close',()=>{revisao++;clearTimeout(espera);repetir=false;});
    d.append(label('Sugestão (opcional)',codigo),alternarTeclado,el('p','A busca começa automaticamente. Para produtos de peso, digite também o EAN sem o último dígito.','nota'),result,buscar,el('p','A gestão confirmará a quantidade e o preparo com o cliente.','nota'),aviso);
    d.append(bot('Registrar indisponibilidade',()=>{
      if(codigo.value.trim()&&!sugestao){aviso.textContent='Selecione um produto ou limpe o código para registrar sem sugestão.';return;}
      const s=sugestao?.sku||'';d.close();baixar(i,'0','Indisponível no açougue',s,'','');
    },'acougue-falta'),bot('Voltar',()=>d.close()));
    // Abrir e focar no mesmo gesto do usuário; o campo já está configurado.
    d.showModal();codigo.focus();
  }
  async function resolver(i,situacao){
    if(!vivo()||busy||!valido)return;
    bloquear(true);valido=false;
    try{
      const r=i._avulsa?await request('acougue_resolver_avulsa',{id:String(i._avulsa.id),situacao}):await request('acougue_resolver',{designacao_id:i.designacao_id,item_id:i.item_id,sugestao_id:String(i._sug.id),situacao,decisao_em:i._sug.decisao_em});
      if(i._avulsa?(r.modo!=='AVULSA_RESOLVIDA'||r.id!==String(i._avulsa.id)):(r.modo!=='SUGESTAO_RESOLVIDA'||r.sugestao_id!==String(i._sug.id)))throw Error('Registro não confirmado.');
      atualId='';if(await ler()){const conclusao=await concluirProntas();await resumoDia.atualizar(true);if(!vivo())return;render();status.textContent=conclusao.mensagem||'Sugestão registrada.';}
    }catch(e){resumoDia.invalidar();valido=false;status.textContent=e.message||'Atualize antes de repetir.';render();}
    finally{if(vivo())bloquear(false);}
  }
  async function baixar(i,quantidade,motivo,sugestao,quantidade_sugestao='',observacao_sugestao=''){
    if(!vivo()||busy||!valido)return;
    bloquear(true);valido=false;
    status.textContent='Registrando preparo…';
    try{
      if(!await ler())return;
      const x=rows.find(r=>id(r)===id(i));
      if(!x||!pendente(x)||String(x.revisao_execucao)!==String(i.revisao_execucao)||String(x.revisao_conferencia)!==String(i.revisao_conferencia))throw Error('Item alterado. Confira a fila atualizada.');
      if(!x.canal_inicio){const a=await request('coletor_abrir',{designacao_id:x.designacao_id});if(a.modo!=='ABERTURA'||a.designacao_id!==x.designacao_id)throw Error('Abertura não confirmada.');}
      const r=await request('coletor_baixar',{designacao_id:x.designacao_id,item_id:x.item_id,quantidade:String(quantidade),motivo,sugestao,quantidade_sugestao,observacao_sugestao});
      if(r.modo!=='EXECUCAO'||r.item_id!==x.item_id||r.designacao_id!==x.designacao_id)throw Error('Registro não confirmado.');
      atualId='';valido=false;
      if(await ler()){const conclusao=await concluirProntas();await resumoDia.atualizar(true);if(!vivo())return;render();status.textContent=conclusao.mensagem||(r.local?'Registro salvo no equipamento, aguardando sincronização.':(sugestao?'Sugestão enviada à gestão. Aguarde a autorização do cliente.':'Registro confirmado no portal.'));}
    }catch(e){resumoDia.invalidar();valido=false;status.textContent=e.message||'Registro não confirmado. Atualize antes de repetir.';render();}
    finally{if(vivo())bloquear(false);}
  }
  async function concluirProntas(forcar=false){
    const encerradas=[], falhas=[];
    for(const {d,assinatura,tentar,motivo} of controleFinalizacoes.planejar(rows,forcar)){
      if(!vivo())break;
      if(!tentar){falhas.push('#'+d+': '+motivo);continue;}
      try{
        const r=await request('coletor_finalizar',{designacao_id:d});
        if(r.modo!=='FINALIZACAO'||String(r.designacao_id)!==String(d)||!r.finalizado_em||r.local)throw Error('Finalização não confirmada pelo servidor.');
        controleFinalizacoes.confirmar(d);
        encerradas.push(d);
      }catch(e){
        const detalhe=e.message||'Encerramento não confirmado.';
        controleFinalizacoes.recusar(d,assinatura,detalhe);
        falhas.push('#'+d+': '+detalhe);
      }
    }
    if(encerradas.length&&vivo())await ler();
    return {
      alterou:encerradas.length>0,
      mensagem:[encerradas.length?'Designações concluídas automaticamente: '+encerradas.map(x=>'#'+x).join(', ')+'.':'',falhas.length?'Encerramento pendente — '+falhas.join(' · '):''].filter(Boolean).join(' ')
    };
  }
  function historico(){
    const d=dialog('Histórico de preparos');d.classList.add('acougue-historico');
    const data=el('input'), busca=el('input'), estado=el('select'), resumo=el('div',null,'acougue-historico-resumo'), lista=el('div',null,'acougue-historico-lista'), msg=el('p','','nota');
    data.type='date';data.value=diaLocal();data.max=diaLocal();busca.placeholder='Pedido, produto, SKU ou EAN';busca.type='search';
    for(const [v,t] of [['','Todos os estados'],...Object.entries(historicoStatus)]){const o=el('option',t);o.value=v;estado.append(o);}
    const filtros=el('div',null,'acougue-historico-filtros');filtros.append(label('Data',data),label('Pesquisar',busca),label('Situação',estado));
    let registros=[],consulta=0;const vigente=()=>vivo()&&modal===d&&d.open;
    function desenhar(){
      if(!vigente())return;
      resumo.replaceChildren();lista.replaceChildren();
      const t=resumoHistoricoAcougue(registros);
      resumo.append(card('Preparados',String(t.preparados)),card('Indisponíveis / parciais',String(t.faltas)),card('Recusas',String(t.recusas)));
      const termo=norm(busca.value), filtrados=registros.filter(x=>(!estado.value||x.situacao===estado.value)&&(!termo||norm([x.pedido_id,x.descricao,x.sku,x.ean].join(' ')).includes(termo)));
      const grupos=new Map();
      for(const x of filtrados){const k=x.loja_id+':'+x.pedido_id;if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(x);}
      for(const items of grupos.values()){
        const grupo=el('section',null,'acougue-historico-pedido');grupo.append(el('h3','Pedido #'+items[0].pedido_id));
        for(const x of items){
          const linha=el('article',null,'acougue-historico-item estado-'+x.situacao.toLowerCase()), texto=el('div'), info=el('div',null,'acougue-historico-info');
          texto.append(el('strong',x.descricao),el('p',(x.origem==='SUGESTAO'?'Alternativa · ':x.origem==='AVULSA'?'Avulsa · ':'Produto original · ')+(x.designacao_id?'Designação #'+x.designacao_id+' · ':'')+'SKU '+(x.sku||'—')+' · EAN '+(x.ean||'—'),'nota'));
          if(x.observacao)texto.append(el('p','Preparo: '+x.observacao));
          if(x.origem==='SUGESTAO'&&x.decisao_cliente==='AGUARDANDO'&&x.situacao==='PREPARADO')texto.append(el('p','Histórico sem autorização registrada.','nota'));
          info.append(el('span',historicoStatus[x.situacao]||x.situacao,'acougue-historico-status'),el('strong',x.quantidade==null?'Quantidade não registrada':peso(x.quantidade,x.unidade)),el('small',horaLocal(x.momento)));
          if(x.solicitada!=null&&x.situacao!=='RECUSADA')info.append(el('small','Solicitado: '+peso(x.solicitada,x.unidade)));
          linha.append(texto,info);grupo.append(linha);
        }
        lista.append(grupo);
      }
      if(!filtrados.length)lista.append(el('p','Nenhum registro para os filtros selecionados.','nota'));
      msg.textContent=filtrados.length+' registro(s) exibido(s) de '+registros.length+' na data.';
    }
    async function consultar(){
      const v=++consulta, dia=data.value;registros=[];resumo.replaceChildren();lista.replaceChildren();msg.textContent='Consultando histórico…';
      if(!dia)return;
      try{const r=await request('acougue_historico',{data:dia});if(!vigente()||v!==consulta)return;if(r.modo!=='HISTORICO_ACOUGUE'||!Array.isArray(r.eventos))throw Error('Consulta não confirmada.');registros=r.eventos;desenhar();}
      catch(e){if(vigente()&&v===consulta)msg.textContent=e.message||'Não foi possível consultar o histórico.';}
    }
    data.onchange=consultar;busca.oninput=desenhar;estado.onchange=desenhar;
    d.append(filtros,resumo,msg,lista,bot('Fechar',()=>d.close()));consultar();
  }
  receberAtualizacao?.(r=>{if(vivo()&&!busy&&!modal){rows=r.filter(carne);valido=true;render();}});
  const reconectar=()=>{if(document.visibilityState==='visible'&&navigator.onLine)void carregar(true);};
  window.addEventListener('online',reconectar);document.addEventListener('visibilitychange',reconectar);
  const consultarPeriodicamente = () => {
    if (!vivo()) return;
    if (consultaAutomaticaAcougue({
      agora: Date.now(), ultimaTentativa,
      intervalo: intervaloConsultaAcougue({ valido, rows, avulsas, bloqueadas }),
      visivel: document.visibilityState === 'visible',
      online: navigator.onLine,
      ocupado: busy || Boolean(modal),
    })) void carregar(true);
  };
  carregar();timer=setInterval(consultarPeriodicamente,30000);
  return ()=>{encerrado=true;resumoDia.invalidar();clearInterval(timer);window.removeEventListener('online',reconectar);document.removeEventListener('visibilitychange',reconectar);document.removeEventListener('fullscreenchange',mudouTelaCheia);document.removeEventListener('keydown',escaparFoco);if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});definirFoco(false);modal?.close();root.remove();};
}
