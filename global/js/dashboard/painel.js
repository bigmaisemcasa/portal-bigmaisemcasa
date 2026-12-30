'use strict';
// Consulta real por demanda. Dados agregados e escopo definidos no servidor.
function portalCriarDashboard({podeAcessar, ocupado, contexto, consultar, consultarVisaoEntrega, consultarPrevisao, consultarRupturas, consultarComposicoes, consultarAcompanhamento, podeImportar=()=>false, montarImportacao}) {
  const root = document.getElementById('dashboardConteudo');
  let geracao=0, fecharJanela=null;
  const brl=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  const num=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3});
  const pct=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:2});
  const dinheiro=n=>n==null?'Indisponível':brl.format(n);
  const numero=n=>n==null?'—':num.format(n);
  const situacao=valor=>valor==null?'Não informado':String(valor).replace(/_/g,' ').trim().toLocaleLowerCase('pt-BR').replace(/^./u,c=>c.toLocaleUpperCase('pt-BR')).replace(/\bliberacao\b/g,'liberação').replace(/\bseparacao\b/g,'separação').replace(/\banalise\b/g,'análise').replace(/\bnao\b/g,'não').replace(/\bconcluida\b/g,'concluída').replace(/\bconcluido\b/g,'concluído');

  const pagamento=valor=>({ 'CARTAO APP':'Cartão app','CARTÃO APP':'Cartão app','PIX APP':'PIX app','POS':'POS','PICPAY':'PicPay' })[String(valor??'').trim().toUpperCase()]||situacao(valor);
  const data=d=>d?String(d).slice(0,10).split('-').reverse().join('/'):'—';
  const el=(tag,txt,classe)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=String(txt);if(classe)e.className=classe;return e;};
  // Ordenação local dos valores apresentados, sem nova consulta.
  const colador=new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
  function chaveOrdenacao(v){
    if(v==null)return null;
    if(typeof v==='number')return Number.isFinite(v)?v:null;
    const s=String(v).trim().replace(/\u2212/g,'-');
    if(!s||['—','Indisponível','Sem lançamento','Não informado','Não importado','Não importada'].includes(s))return null;
    if(/^\d{2}\/\d{2}\/\d{4}$/.test(s))return Number(s.split('/').reverse().join(''));
    const n=s.replace(/R\$\s*/g,'').replace(/\s/g,'').replace(/%$/,'');
    if(/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(n))return Number(n.replace(/\./g,'').replace(',','.'));
    return s;
  }
  function comparar(a,b,direcao){
    const x=chaveOrdenacao(a),y=chaveOrdenacao(b);
    if(x==null||y==null)return x==null?(y==null?0:1):-1;
    return direcao*(typeof x==='number'&&typeof y==='number'?x-y:colador.compare(String(x),String(y)));
  }
  function tabela(titulo,cabs,linhas,acaoLinha=null){
    const numerica=c=>/^(%|qtd\.|quantidade|valor|peso|linhas|unidades|rupturas|diferença|variação|previstos|entregues|lançados|saldo|necessário|fornecido|faltante|excedente|pedidos(?:$| com| sem)|estorno informado|est sem)/i.test(c);
    const sec=el('section',null,'dash-bloco');sec.append(el('h3',titulo));
    if(!linhas.length){sec.append(el('p','Nenhum registro no período.','nota'));return sec;}
    const wrap=el('div',null,'dash-tabela'),t=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');
    let coluna=-1,direcao=1,pagina=0,ordenadas=[...linhas];
    const porPagina=10,pag=el('div',null,'dash-paginacao'),ant=el('button','Anterior','sec'),prox=el('button','Próxima','sec'),cont=el('span',null,'nota');
    ant.type=prox.type='button';cont.setAttribute('aria-live','polite');
    ant.onclick=()=>{pagina=Math.max(0,pagina-1);preencher(ordenadas);};
    prox.onclick=()=>{pagina=Math.min(Math.ceil(ordenadas.length/porPagina)-1,pagina+1);preencher(ordenadas);};pag.append(ant,cont,prox);
    if(acaoLinha){const th=el('th','Ação','dash-acao-fixa');th.scope='col';tr.append(th);}
    const cabecalhos=cabs.map((c,idx)=>{
      const th=el('th',null,numerica(c)?'dash-numero':'');th.scope='col';th.setAttribute('aria-sort','none');
      const botao=el('button',null,'dash-ordenar');botao.type='button';
      const seta=el('span','↕');seta.setAttribute('aria-hidden','true');
      botao.append(el('span',c),seta);th.append(botao);tr.append(th);
      botao.addEventListener('click',()=>{
        direcao=coluna===idx?-direcao:1;coluna=idx;
        cabecalhos.forEach(({th,seta},i)=>{th.setAttribute('aria-sort',i!==coluna?'none':direcao===1?'ascending':'descending');seta.textContent=i!==coluna?'↕':direcao===1?'↑':'↓';});
        ordenadas=[...linhas].sort((a,b)=>comparar(a[coluna],b[coluna],direcao));pagina=0;preencher(ordenadas);
      });
      return {th,seta};
    });
    function preencher(rows){
      const fragmento=document.createDocumentFragment();
      const inicio=pagina*porPagina,fim=Math.min(inicio+porPagina,rows.length);
      for(const linha of rows.slice(inicio,fim)){
        const r=el('tr');
        if(acaoLinha){const td=el('td',null,'dash-acao-fixa');td.append(acaoLinha(linha));r.append(td);}
        for(const [idx,v] of linha.entries())r.append(el('td',v??'—',numerica(cabs[idx]||'')?'dash-numero':''));
        fragmento.append(r);
      }
      body.replaceChildren(fragmento);ant.disabled=pagina===0;prox.disabled=fim>=rows.length;cont.textContent=numero(inicio+1)+'–'+numero(fim)+' de '+numero(rows.length);
    }
    head.append(tr);t.append(head,body);preencher(ordenadas);
    wrap.append(t);sec.append(wrap);if(linhas.length>porPagina)sec.append(pag);return sec;
  }
  function cartao(rotulo,valor,nota=''){
    const e=el('div',null,'dash-kpi');e.append(el('span',rotulo),el('strong',valor),el('small',nota));return e;
  }
  function somarInformados(valores){
    const ns=valores.filter(v=>v!=null&&Number.isFinite(Number(v))).map(Number);
    return ns.length?ns.reduce((a,b)=>a+b,0):null;
  }
  function participacao(valor,total){
    if(valor==null||total==null||!Number.isFinite(Number(valor))||!Number.isFinite(Number(total))||Number(total)<=0)return null;
    return Number(valor)/Number(total);
  }
  const percentual=(valor,total)=>{const p=participacao(valor,total);return p==null?'—':pct.format(p);};
  function grafico(titulo,linhas,formatar=numero,opcoes={}){
    const sec=el('section',null,'dash-bloco');sec.append(el('h3',titulo));
    if(!linhas.length){sec.append(el('p','Nenhum registro no período.','nota'));return sec;}
    const total=Object.hasOwn(opcoes,'total')?opcoes.total:somarInformados(linhas.map(x=>x[1]));
    const nomeBase=opcoes.base||'total dos registros deste gráfico';
    sec.append(el('p','Base de cálculo: '+nomeBase+' · '+(total==null?'indisponível':formatar(total)),'dash-base nota'));
    const max=Math.max(1,...linhas.map(x=>Math.abs(Number(x[1])||0)));
    const escala=Math.max(1,...linhas.map(x=>Math.abs(participacao(x[1],total)||0)));
    const lista=el('div',null,'dash-participacoes');
    for(const [nome,valor] of linhas){
      const parte=participacao(valor,total),linha=el('div',null,'dash-participacao');
      const rotulo=el('span',nome,'dash-rotulo');
      const faixa=el('div',null,'dash-faixa'),barra=el('div',null,'dash-preenchimento');
      if(valor!=null&&Number.isFinite(Number(valor))){
        barra.style.width=(parte==null?Math.abs(Number(valor))/max:Math.abs(parte)/escala)*100+'%';
        barra.classList.toggle('negativa',Number(valor)<0);
      }else barra.style.width='0%';
      faixa.setAttribute('aria-hidden','true');faixa.append(barra);
      const val=el('strong',formatar(valor),'dash-valor'),per=el('strong',percentual(valor,total),'dash-percentual');
      linha.append(rotulo,faixa,val,per);lista.append(linha);
    }
    sec.append(lista);
    if(total==null||Number(total)<=0)sec.append(el('p','Percentual indisponível quando a base é nula ou não positiva; barras usam a escala do maior valor absoluto.','nota'));
    else if(escala>1)sec.append(el('p','Escala ampliada para representar valores superiores a 100% da base.','nota'));
    return sec;
  }
  function graficoLinha(titulo,linhas,inicio,fim,modo='pedidos'){
    const sec=el('section',null,'dash-bloco');
    sec.append(el('h3',titulo));
    const pontos=linhas.filter(x=>x.valor!=null);
    if(!pontos.length){sec.append(el('p','Sem faturamento informado no período.','nota'));return sec;}
    const total=somarInformados(pontos.map(p=>p.valor));
    const detalhe=el('details');
    detalhe.append(el('summary','Ver valores e participação por dia'),tabela('Valores diários',['Data','Pedidos','Valor','% do período',modo==='itens'?'Linhas sem valor':'Pedidos sem valor final'],linhas.map(p=>[data(p.data),numero(p.pedidos),dinheiro(p.valor),percentual(p.valor,total),numero(p.pendentes)])));
    sec.append(el('p','Base de cálculo: valor informado de todo o período · '+dinheiro(total),'dash-base nota'));
    if(inicio===fim){
      const k=el('div',null,'dash-kpis'),p=pontos[0];
      k.append(cartao((modo==='itens'?'Valor dos itens em ':'Faturamento de ')+data(p.data),dinheiro(p.valor),percentual(p.valor,total)+' do período'),cartao(modo==='itens'?'Pedidos com os itens':'Pedidos faturados',numero(p.pedidos)));
      if(modo==='pedidos')k.append(cartao('Tíquete médio',dinheiro(p.pedidos>p.pendentes?p.valor/(p.pedidos-p.pendentes):null)));
      sec.append(k,detalhe);return sec;
    }
    const ns='http://www.w3.org/2000/svg';
    const criar=(tag,attrs,txt)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(txt!=null)n.textContent=txt;return n;};
    const dias=Math.max(1,Math.round((Date.parse(fim)-Date.parse(inicio))/86400000));
    const largura=Math.max(720,220+(dias+1)*64),esq=142,dir=largura-26,top=42,base=220;
    const margemBarra=32;
    const maior=Math.max(0,...pontos.map(p=>Number(p.valor))),menor=Math.min(0,...pontos.map(p=>Number(p.valor)));
    const passo=10**Math.floor(Math.log10(Math.max(1,(maior-menor)/4)));
    const max=Math.max(passo,Math.ceil(maior/passo)*passo),min=Math.floor(menor/passo)*passo;
    const x=d=>esq+margemBarra+(Date.parse(d)-Date.parse(inicio))/86400000/dias*(dir-esq-2*margemBarra);
    const y=valor=>base-(Number(valor)-min)/(max-min)*(base-top);
    const svg=criar('svg',{viewBox:'0 0 '+largura+' 268',role:'img','aria-label':titulo,class:'dash-linha'});svg.style.minWidth=largura+'px';
    for(let a=0;a<=4;a++){
      const valor=min+(max-min)*a/4,yy=y(valor);
      svg.append(criar('line',{x1:esq,x2:dir,y1:yy,y2:yy,stroke:'#cbd5e1','stroke-dasharray':'3 4'}),criar('text',{x:esq-10,y:yy+4,'text-anchor':'end',class:'dash-eixo'},dinheiro(valor)));
    }
    const larguraBarra=Math.min(32,(dir-esq)/(dias+1)*0.65);
    for(const p of pontos){
      const xx=x(p.data),yy=y(p.valor),zero=y(0);
      const barra=criar('rect',{x:xx-larguraBarra/2,y:Math.min(yy,zero),width:larguraBarra,height:Math.max(2,Math.abs(zero-yy)),rx:2,fill:'#c62828',tabindex:0,'aria-label':data(p.data)+' '+dinheiro(p.valor)});
      const part=percentual(p.valor,total);barra.setAttribute('aria-label',data(p.data)+' '+dinheiro(p.valor)+' · '+part+' do período');
      barra.append(criar('title',{},data(p.data)+': '+dinheiro(p.valor)+' · '+part+' do período · '+numero(p.pedidos)+' pedidos'));svg.append(barra);
      if(part!=='—')svg.append(criar('text',{x:xx,y:Number(p.valor)<0?yy+13:yy-7,'text-anchor':'middle',class:'dash-eixo dash-percentual-svg'},part));
    }
    // Um rótulo para cada dia do período; não há amostragem de datas.
    for(let d=0;d<=dias;d++){
      const iso=new Date(Date.parse(inicio)+d*86400000).toISOString().slice(0,10);
      svg.append(criar('text',{x:x(iso),y:244,'text-anchor':'middle',class:'dash-eixo'},data(iso).slice(0,5)));
    }
    const wrap=el('div',null,'dash-grafico-scroll');wrap.append(svg);sec.append(wrap);
    sec.append(el('p','Passe o mouse ou focalize uma barra para consultar valor e participação. Em telas menores, deslize horizontalmente. Dias sem registros ficam em branco.','nota'),detalhe);return sec;
  }
  function graficoModalidade(r){
    const sec=el('section',null,'dash-bloco');sec.append(el('h3','Modalidade dos pedidos faturados'));
    const total=Number(r.pedidos),entregas=Number(r.entregas)||0,retiradas=Number(r.retiradas)||0;
    const outros=Math.max(0,total-entregas-retiradas);
    if(!total){sec.append(el('p','Nenhum pedido de entrega ou retirada.','nota'));return sec;}
    const ring=el('div',null,'dash-rosca');const p1=entregas/total*100,p2=(entregas+retiradas)/total*100;
    ring.style.background='conic-gradient(#d32f2f 0 '+p1+'%, #e4a23c '+p1+'% '+p2+'%, #64748b '+p2+'% 100%)';
    const center=el('div',null,'dash-rosca-centro');center.append(el('strong',numero(total)),el('small','Pedidos'));ring.append(center);
    const labels=el('div',null,'dash-rosca-label');labels.append(el('p','Entregas: '+numero(r.entregas)+' · '+percentual(r.entregas,total)),el('p','Retiradas: '+numero(r.retiradas)+' · '+percentual(r.retiradas,total)));
    if(outros)labels.append(el('p','Outras modalidades ou não informadas: '+numero(outros)+' · '+percentual(outros,total)));
    const wrap=el('div',null,'dash-rosca-wrap');wrap.append(ring,labels);sec.append(wrap);return sec;
  }
  const campo=(rotulo,input)=>{const label=el('label',rotulo);label.append(input);return label;};
  // A data padrão é o dia vigente no fuso operacional de São Paulo.
  function diaVigente(agora=new Date()){
    const formato = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const partes = Object.fromEntries(
      formato.formatToParts(agora).map(p => [p.type, p.value])
    );
    return partes.year+'-'+partes.month+'-'+partes.day;
  }
  function horaImportacao(d){
    const t=d?.ultima_importacao_confirmada;
    return t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'não informada';
  }
  function mensagemFechamento(d,loja){
    const r = d?.resumo;
    const i = d?.itens;
    const p = d?.a_faturar;
    if(!r||!p||d.base_data!=='data_prevista'||d.inicio!==d.fim)throw Error('Fechamento inválido');
    const n = Number(r.pedidos);
    const delta = r.inicial == null || r.final == null
      ? null
      : Number(r.inicial) - Number(r.final);
    const linhas=[
      '*FECHAMENTO DE VENDAS | '+data(d.inicio)+'*',
      loja,
      'Última importação: '+horaImportacao(d),
      '',
      'Faturamento: *'+dinheiro(n===0?0:r.valor_faturado)+'*',
      'Pedidos faturados: '+numero(n)+' | A faturar: '+numero(p.pedidos),
      'Entregas: '+numero(r.entregas)+' | Retiradas: '+numero(r.retiradas),
      'Tíquete médio: '+dinheiro(n>r.sem_final&&r.valor_faturado!=null?r.valor_faturado/(n-r.sem_final):null),
      '',
      'Valor inicial: '+dinheiro(r.inicial),
      'Valor final comparável: '+dinheiro(r.final),
      (delta!=null&&delta<0?'Acréscimo: ':'Redução: ')+dinheiro(delta==null?null:Math.abs(delta))+' ('+percentual(delta==null?null:Math.abs(delta),r.inicial)+')',
      'Comparação: '+numero(r.comparaveis)+' de '+numero(n)+' pedidos'
    ];
    if(i?.volumes_faturados!=null){
      linhas.push('Itens atendidos: '+numero(i.linhas_atendidas)+' | Volumes: '+numero(i.volumes_faturados));
      if(Number(i.linhas_volume_indefinido)>0||Number(i.pedidos_sem_itens)>0)linhas.push('Atenção: itens e volumes parciais; confira dados ausentes.');
    }
    if(Number(p.pedidos)>0)linhas.push('Valor atual a faturar: '+dinheiro(p.valor)+(Number(p.sem_valor)>0?' (parcial)':''));
    if(i&&i.rupturas_integrais!=null){
      linhas.push(
        '',
        '*Rupturas de estoque (sem pedidos com cesta)*',
        'Itens removidos por falta: '+numero(i.rupturas_integrais),
        'Pedidos afetados: '+numero(i.pedidos_afetados_ruptura),
        'Taxa de ruptura: '+percentual(i.rupturas_integrais,i.linhas_solicitadas_sem_cesta),
        'Valor original dos itens em falta: '+dinheiro(Number(i.rupturas_integrais)===0?0:i.valor_rupturas_integrais)
      );
      if(Number(i.rupturas_sem_valor)>0)linhas.push('Rupturas sem valor: '+numero(i.rupturas_sem_valor));
    }else linhas.push('Rupturas: indisponíveis para este acesso.');
    if(Number(p.pedidos)>0||Number(r.sem_final)>0||Number(r.comparaveis)!==n)linhas.push('Atenção: fechamento parcial; confira pendências e nova importação.');
    return linhas.join('\n');
  }
  function mensagemDiaria(d,loja){
    const r = d?.resumo;
    const n = Number(r?.pedidos);
    if(!d?.data||!r||!Number.isSafeInteger(n)||n<0)throw Error('Previsão inválida');
    const entregas = Number(r.entregas);
    const retiradas = Number(r.retiradas);
    const faturados = Number(r.faturados);
    const pendentes = Number(r.a_faturar);
    const faltam = Number(r.sem_valor);
    if(![entregas,retiradas,faturados,pendentes,faltam].every(v=>Number.isSafeInteger(v)&&v>=0)||entregas+retiradas!==n||faturados+pendentes!==n||faltam>n)throw Error('Totais inconsistentes');
    const linhas=['*PREVISÃO DE VENDAS | '+data(d.data)+'*',loja,'Última importação: '+horaImportacao(d)];
    if(!n)return [...linhas,'','Nenhum pedido elegível para a previsão nesta data. Confira a importação.'].join('\n');
    linhas.push(
      '',
      'Venda prevista: *'+dinheiro(r.valor_previsto)+'*',
      'Pedidos: '+numero(n),
      'Entregas: '+numero(entregas)+' ('+percentual(entregas,n)+')',
      'Retiradas: '+numero(retiradas)+' ('+percentual(retiradas,n)+')',
      'Valor médio por pedido: '+dinheiro(n>faltam&&r.valor_previsto!=null?Number(r.valor_previsto)/(n-faltam):null),
      'Já faturados: '+numero(faturados)+' | A faturar: '+numero(pendentes)
    );
    // Compatibilidade com servidor anterior: dados ausentes nunca são exibidos como zero.
    const itens = r.itens;
    const volumes = r.volumes;
    const peso = r.linhas_peso;
    const indefinidas = r.linhas_indefinidas;
    const semItens = r.pedidos_sem_itens;
    if([itens,peso,indefinidas,semItens].every(v=>v!=null&&Number.isSafeInteger(Number(v))&&Number(v)>=0)&&volumes!=null&&Number.isFinite(Number(volumes))&&Number(volumes)>=0){
      linhas.push('Itens: '+numero(itens)+' | Volumes: '+numero(volumes));
      if(Number(indefinidas)>0||Number(semItens)>0)linhas.push('Atenção: carga parcial ('+numero(indefinidas)+' linhas indefinidas; '+numero(semItens)+' pedidos sem itens).');
    }else linhas.push('Itens e volumes: indisponíveis.');
    if(faltam>0)linhas.push('Atenção: '+numero(faltam)+' pedidos sem valor informado; previsão parcial.');
    return linhas.join('\n');
  }
  function desenhar(){
    const h=el('div',null,'dash-titulo'),acoes=el('div',null,'dash-acoes-topo');
    const ajuda=el('a','Manual do Dashboard','dash-link-manual sec');ajuda.href='docs/MANUAL-DASHBOARD.html';ajuda.target='_blank';ajuda.rel='noopener noreferrer';
    const relatorio=el('button','Resumo diário','sec'),importar=el('button','Importar pedidos');
    relatorio.type=importar.type='button';relatorio.setAttribute('aria-haspopup','dialog');importar.setAttribute('aria-haspopup','dialog');
    importar.hidden=!podeImportar();acoes.append(relatorio,importar,ajuda);h.append(el('h2','Dashboard'),acoes);
    const aviso=el('p',null,'dash-aviso');
    const form=el('form',null,'dash-filtros');
    const loja=el('select');loja.append(new Option('Minhas lojas autorizadas',''));
    for(const l of contexto()?.lojas||[])loja.append(new Option(l.rotulo,l.id));
    const inicio=el('input'),fim=el('input');for(const d of [inicio,fim]){d.type='date';}
    const consultarBtn=el('button','Consultar');consultarBtn.type='submit';
    const limpar=el('button','Limpar','sec');limpar.type='button';
    form.append(campo('Loja',loja),campo('De',inicio),campo('Até',fim),consultarBtn,limpar);
    const status=el('p',null,'nota');status.setAttribute('role','status');
    const tabs=el('div',null,'dash-abas');tabs.setAttribute('aria-label','Indicadores do Dashboard');
    const conteudo=el('div',null,'dash-conteudo');
    const nomes=['Visão geral','Comercial','Produtos','Produtividade','Entregas','Conciliação','Composições','Acompanhamento'];
    const permissoes=["consultar_dashboard","consultar_dashboard_comercial","consultar_dashboard_produtos","consultar_dashboard_produtividade","consultar_dashboard_entregas","consultar_dashboard_conciliacao","consultar_dashboard_composicoes","consultar_dashboard_acompanhamento"];
    const permite=i=>contexto()?.dashboard_catalogo!=='v1'||contexto()?.acoes?.includes(permissoes[i]);
    let ativa=0,v=null,sequencia=0,lojaConsultada=null,aplicados=null,cache={};
    const modo=()=>ativa===0?'entrega':'fiscal';
    const botoes=nomes.map((nome,i)=>{const b=el('button',nome,'sec');b.type='button';b.addEventListener('click',()=>{if(podeAcessar()&&permite(i)&&!consultarBtn.disabled){const anterior=modo();ativa=i;if(modo()!==anterior)carregar(true);else render();}});tabs.append(b);return b;});
    function render(){
      if(!podeAcessar())return;
      if(!permite(ativa))ativa=0;
      botoes.forEach((b,i)=>{b.hidden=!permite(i);b.classList.toggle('sec',i!==ativa);b.setAttribute('aria-pressed',String(i===ativa));});
      aviso.textContent=modo()==='entrega'?'Visão geral: data prevista de entrega ou retirada. Faturamento exige NF válida e situação elegível. Operação: pedidos agendados para o período, inclusive cancelados.':'Vendas: data da nota fiscal. Operação: data do pedido ou previsão de entrega. Pós-venda: data da solicitação. Valores informados excluem campos ausentes.';
      conteudo.replaceChildren();if(!v)return;
      const r=v.resumo,i=v.itens||{},c=v.conciliacao,o=v.operacional,pv=v.posvenda;
      const ranking=(titulo,rows,totalPedidos=r.pedidos,totalValor=r.valor_faturado)=>tabela(titulo,['Nome','Pedidos','Valor informado','% pedidos','% valor'],rows.map(x=>[x.nome,numero(x.pedidos),dinheiro(x.valor),percentual(x.pedidos,totalPedidos),percentual(x.valor,totalValor)]));
      if(ativa===0){
        const k=el('div',null,'dash-kpis');
        const conhecidos=r.pedidos-r.sem_final;
        k.append(cartao('Pedidos faturados',numero(r.pedidos),'A faturar (habilitados): '+numero(v.a_faturar?.pedidos)),
          cartao('Faturamento',dinheiro(r.valor_faturado), 'A faturar: '+dinheiro(v.a_faturar?.pedidos===0?0:v.a_faturar?.valor)+(r.sem_final?' · '+numero(r.sem_final)+' faturados sem valor':'')+(v.a_faturar?.sem_valor?' · '+numero(v.a_faturar.sem_valor)+' pendentes sem valor':'')),
          cartao('Tíquete médio',dinheiro(conhecidos>0&&r.valor_faturado!=null?r.valor_faturado/conhecidos:null),'Faturamento ÷ pedidos com valor final'));
        if(permite(2))k.append(cartao('Linhas de produtos atendidas',numero(i.linhas_atendidas),'Linhas com quantidade final positiva, sem corte'));
        const comparacao=el('div',null,'dash-kpis');
        const delta=r.inicial==null||r.final==null?null:r.inicial-r.final;
        comparacao.append(cartao('Valor inicial comparável',dinheiro(r.inicial),numero(r.comparaveis)+' pedidos com ambos os valores'));
        if(r.comparaveis!==conhecidos||r.final!==r.valor_faturado)comparacao.append(cartao('Valor final comparável',dinheiro(r.final),'Mesmo conjunto do valor inicial'));
        // Se a população comparável coincide com a informada, o faturamento já representa o valor final.
        comparacao.append(cartao(delta!=null&&delta<0?'Acréscimo sobre o inicial':'Redução sobre o inicial',dinheiro(delta==null?null:Math.abs(delta)),delta==null?'Comparação indisponível':percentual(Math.abs(delta),r.inicial)+' do valor inicial'));
        const cobertura=el('p','Comparáveis: '+numero(r.comparaveis)+' de '+numero(r.pedidos)+' pedidos · '+percentual(r.comparaveis,r.pedidos)+(r.sem_final?' · '+numero(r.sem_final)+' sem valor final':'')+(r.comparaveis===conhecidos&&r.final===r.valor_faturado?' · Valor final comparável igual ao faturamento':'')+'.','dash-base nota');
        const descontos=[['Promoções','promocao'],['Cupons','cupom'],['Total de descontos de produtos','produtos'],['Desconto de frete','frete'],['Cashback','cashback']];
        const tabelaDescontos=tabela('Descontos e cashback',['Tipo','Valor informado','% do faturamento','Pedidos com desconto','% dos pedidos','Pedidos sem informação'],descontos.map(([nome,chave])=>[nome,dinheiro(r['desconto_'+chave]),percentual(r['desconto_'+chave],r.valor_faturado),numero(r['pedidos_'+chave]),percentual(r['pedidos_'+chave],r.pedidos),numero(r.pedidos-r['cobertura_'+chave])]));
        tabelaDescontos.append(el('p','Promoções e cupons podem compor o total de descontos de produtos. Frete e cashback são exibidos separadamente. Não some as categorias nem desconte novamente do faturamento.','nota'));
        const op=el('div',null,'dash-kpis');op.append(cartao('Pedidos previstos',numero(o.recebidos),'Data prevista de entrega ou retirada'),cartao('Cancelados',numero(o.cancelados),'Data prevista'),cartao('Sem critério de faturamento',numero(o.sem_criterio_fiscal),'Não cancelados; data prevista'));
        conteudo.append(k,el('h3','Comparação inicial × final'),comparacao,cobertura,...(v.inicio===v.fim?[]:[graficoLinha('Faturamento por data prevista',v.diario,v.inicio,v.fim)]),graficoModalidade(r),tabelaDescontos);
        if(permite(5))conteudo.append(el('p','Devoluções, trocas e estornos estão detalhados na aba Conciliação; não são abatidos novamente do faturamento.','nota'));
        conteudo.append(el('h3','Operação · data prevista de atendimento'),op,grafico('Pedidos por status',v.status.map(x=>[situacao(x.nome),x.quantidade]),numero,{total:o.recebidos,base:'pedidos previstos no período'}),el('p','Pedidos faturados com previsão para o mesmo dia da compra: '+numero(r.mesmo_dia)+' · '+percentual(r.mesmo_dia,r.com_previsao)+' dos '+numero(r.com_previsao)+' pedidos com previsão informada.','nota'));
        if(permite(2)){
          conteudo.append(
            tabela('Movimentação dos produtos',['Indicador','Resultado'],[
              ['Linhas originalmente pedidas',numero(i.linhas_originais)],
              ['Inclusões registradas',numero(i.inclusoes_origem)],
              ['Inclusões atendidas · sem cesta',numero(i.incluidos)],
              ['Inclusões atendidas · com cesta',numero(i.inclusoes_pendentes)],
              ['Cortes registrados (todos os pedidos)',numero(i.cortes_origem)],
              ['Cortes em pedidos com cesta',numero(i.cortes_pedidos_com_cesta)],
              ['Cortes em pedidos sem cesta',numero(i.cortados)],
              ['Faltas registradas · pedidos sem cesta',numero(i.rupturas)],
              ['Cestas removidas (linhas)',numero(i.composicoes_pendentes)],
              ['Cestas removidas marcadas como falta',numero(i.rupturas_composicao_pendentes)],
              ['Pedidos com cesta analisados separadamente',numero(i.pedidos_com_cesta)]
            ]),
            tabela('Valores das alterações',['Indicador','Resultado'],[
              ['Inclusões atendidas · sem cesta',dinheiro(i.valor_incluido)],
              ['Inclusões atendidas · com cesta',dinheiro(i.valor_inclusoes_pendentes)],
              ['Valor original dos cortes em pedidos sem cesta',dinheiro(i.valor_cortado)],
              ['Valor original das cestas removidas',dinheiro(i.valor_composicoes_pendentes)],
              ['Variação de valor por peso (final − inicial)',dinheiro(i.variacao_kg)]
            ]),
            el('p','Uma linha é um registro de produto no pedido, não uma unidade física. Cortes e inclusões podem ser classificados em mais de um indicador; não some as categorias de detalhe aos totais. Pedidos com cesta são analisados em Composições pelo valor integral do pedido; cortes, inclusões e variações por peso não entram nos rankings de alterações comuns.','nota'),
            tabela('Qualidade dos dados',['Ocorrência','Resultado'],[
              ['Itens atendidos sem valor final',numero(i.linhas_atendidas_sem_valor)],
              ['Itens cortados ou sem quantidade final, com valor residual',numero(i.linhas_inativas_com_valor)],
              ['Itens incluídos, mas não atendidos',numero(i.inclusoes_nao_atendidas)]
            ])
          );
        }
      }else if(ativa===1){
        conteudo.append(el('p','Cobertura: bairro '+numero(v.cobertura.bairro)+' de '+numero(r.pedidos)+' pedidos; cliente identificado '+numero(v.cobertura.cliente)+'. Rankings de pedidos faturados por valor informado; CPF não é enviado.','nota'),grafico('Top bairros · valor',v.bairros.slice(0,10).map(x=>[x.nome,x.valor]),dinheiro,{total:r.valor_faturado,base:'faturamento informado de todas as modalidades'}),ranking('Top 20 bairros',v.bairros),ranking('Top 20 clientes identificados',v.clientes),grafico('Formas de pagamento · pedidos faturados',v.pagamentos.map(x=>[pagamento(x.nome),x.quantidade]),numero,{total:r.pedidos,base:'pedidos faturados (inclui não informados)'}),grafico('Status do pagamento',v.status_pagamento.map(x=>[situacao(x.nome),x.quantidade]),numero,{total:r.pedidos,base:'pedidos faturados (inclui não informados)'}),el('p','A forma de pagamento é a classificação registrada no pedido, não uma confirmação de liquidação financeira.','nota'));
      }else if(ativa===2){
        const rel=el('button','Relatório de rupturas (PDF)');rel.type='button';rel.setAttribute('aria-haspopup','dialog');
        rel.onclick=()=>{if(!permite(2)||!v)return;const j=janela('Relatório de rupturas por departamento',rel);if(j)portalDashboardRupturas({host:j.corpo,consultar:consultarRupturas,atual:()=>j.atual()&&permite(2),filtros:{p_inicio:v.inicio,p_fim:v.fim,p_loja:lojaConsultada},lojas:contexto()?.lojas||[]});};
        const bloco=el('div',null,'dash-bloco');bloco.append(el('h3','Controle de rupturas e estoque'),el('p','Todos os SKUs com rupturas por departamento: data prevista de entrega ou retirada, faltas integrais de pedidos faturados sem cesta. Estoque C5 opcional.','nota'),rel);conteudo.append(bloco);
        if(permite(6))conteudo.append(el('p','Consulte a aba Composições para analisar cestas e kits por pedido.','nota'));
        const prod=(titulo,rows,q,val)=>tabela(titulo,['SKU','Produto','Unidade','Quantidade removida','Valor removido','Faturado no SKU','% do valor dos cortes','Rupturas','% das rupturas'],rows.map(x=>[x.sku,x.descricao,x.unidade,numero(x[q]),dinheiro(x[val]),dinheiro(x.quantidade>0?x.valor:0),percentual(x[val],i.valor_cortado),numero(x.rupturas),percentual(x.rupturas,i.rupturas)]));
        conteudo.append(grafico('Top produtos por valor informado',v.vendidos.slice(0,10).map(x=>[x.descricao,x.valor]),dinheiro,{total:i.valor_total_ranking_produtos,base:'valor informado de todos os produtos elegíveis ao ranking'}),tabela('Top 20 vendidos',['SKU','Produto','Unidade','Quantidade','Valor','% do valor dos produtos'],v.vendidos.map(x=>[x.sku,x.descricao,x.unidade,numero(x.quantidade),dinheiro(x.valor),percentual(x.valor,i.valor_total_ranking_produtos)])),prod('Top 20 produtos removidos · por valor',v.cortes,'qtd_cortada','valor_cortado',true),tabela('Top 20 produtos incluídos · por valor',['SKU','Produto','Unidade','Quantidade incluída','Valor das inclusões','Faturado no SKU','% do valor das inclusões','Inclusões (linhas)','% das inclusões sem cesta'],v.inclusoes.map(x=>[x.sku,x.descricao,x.unidade,numero(x.qtd_incluida),dinheiro(x.valor_incluido),dinheiro(x.valor),percentual(x.valor_incluido,i.valor_incluido),numero(x.inclusoes),percentual(x.inclusoes,i.incluidos)])),tabela('Top 20 variações KG por diferença absoluta em R$',['SKU','Produto','Peso inicial (KG)','Peso final (KG)','Diferença (KG)','Variação peso %','Valor inicial','Valor final','Diferença (R$)','Variação %'],v.peso.map(x=>[x.sku,x.descricao,numero(x.peso_inicial),numero(x.peso_final),numero(x.variacao_qtd),percentual(x.variacao_qtd,x.peso_inicial),dinheiro(x.peso_valor_inicial),dinheiro(x.peso_valor_final),dinheiro(x.variacao_valor),percentual(x.variacao_valor,x.peso_valor_inicial)])),el('p','Os percentuais usam o total da categoria no período, não apenas o Top 20. % das inclusões sem cesta = linhas incluídas e atendidas daquele SKU / todas as linhas incluídas e atendidas em pedidos sem cesta. Faturado no SKU é a soma dos valores das linhas ativas do mesmo produto e unidade em todos os pedidos fiscais do recorte; não somar os rankings entre si. Rankings de cortes, inclusões e variações de peso excluem todos os pedidos com cesta. O ranking de vendas por SKU mantém todos os itens efetivamente faturados. Ruptura na origem = não encontrado. Variações excluem cortes e inclusões; peso e valor usam pares completos, diferença = final menos inicial; positivo indica acréscimo, negativo indica redução.','nota'));
      }else if(ativa===3){
        const sep=v.separadores||[],ident=sep.filter(x=>x.chapa),cob=somarInformados(ident.map(x=>x.pedidos))||0;
        const k=el('div',null,'dash-kpis');k.append(cartao('Pedidos com separador identificado',numero(cob),percentual(cob,r.pedidos)+' dos faturados'),cartao('Sem atribuição individual',numero(r.pedidos-cob),'Ausentes, múltiplos ou a conferir'));
        conteudo.append(el('h3','Produtividade por separador comercial'),k,tabela('Separadores · pedidos faturados',['Loja','Chapa','Separador','Pedidos','Linhas atendidas','UN','KG','Valor dos pedidos','% dos pedidos'],sep.map(x=>[x.loja,x.chapa||'—',x.nome,numero(x.pedidos),numero(x.linhas),numero(x.un),numero(x.kg),dinheiro(x.valor),percentual(x.pedidos,r.pedidos)])),el('p','Fonte: SEPARADORES de Rotas, data da NF. Chapa identifica o responsável; pedidos com mais de um responsável não são atribuídos individualmente. Reimporte nova extração para completar a cobertura. Valor do pedido não é comissão; sem medida de tempo não se calcula produtividade por hora.','nota'));
      }else if(ativa===4){
        if(Array.isArray(v.entregadores)){
          const mot=v.entregadores.filter(x=>x.funcao==='MOTORISTA'),aju=v.entregadores.filter(x=>x.funcao==='AJUDANTE');
          const tm=somarInformados(mot.map(x=>x.quantidade)),ta=somarInformados(aju.map(x=>x.quantidade));
          const km=el('div',null,'dash-kpis');km.append(cartao('Entregas lançadas por motoristas',numero(tm),'Todos os canais · data do lançamento'),cartao('Atendimentos lançados por ajudantes',numero(ta),'Base separada; não somar aos motoristas'));
          const mostraComissao=v.comissoes_autorizadas===true;
          const comissao=rows=>somarInformados(rows.map(x=>x.comissao));
          const ausentes=rows=>rows.reduce((a,x)=>a+Number(x.sem_comissao||0),0);
          if(mostraComissao)km.append(cartao('Comissões dos motoristas',dinheiro(comissao(mot)),numero(ausentes(mot))+' lançamentos sem valor'),cartao('Comissões dos ajudantes',dinheiro(comissao(aju)),numero(ausentes(aju))+' lançamentos sem valor'),cartao('Total de comissões registradas',dinheiro(comissao([...mot,...aju])),'Soma dos valores registrados · não equivale a pagamento'));
          const porPessoa=(titulo,rows,total)=>tabela(titulo,['Loja','Colaborador','Dias com lançamento','Entregas lançadas','Média por dia','% da função',...(mostraComissao?['Comissão registrada','Sem comissão informada']:[])],rows.map(x=>[x.loja,x.nome||'Não informado',numero(x.dias),numero(x.quantidade),numero(x.quantidade!=null&&x.dias>0?Number(x.quantidade)/x.dias:null),percentual(x.quantidade,total),...(mostraComissao?[dinheiro(x.comissao),numero(x.sem_comissao)]:[])]));
          conteudo.append(el('h3','Entregadores · desempenho registrado'),km,porPessoa('Motoristas por loja',mot,tm),porPessoa('Ajudantes por loja',aju,ta),el('p','Média = quantidade lançada ÷ dias distintos com lançamento, por colaborador e loja. Participação = quantidade ÷ total da mesma função no período e escopo. Ajudantes podem registrar as mesmas entregas dos motoristas; não somar os dois. Não representa produtividade por hora ou confirmação individual de pedidos.','nota'));
        }else conteudo.append(el('p','Detalhamento de entregadores indisponível.','dash-aviso'));
        const previstos=v.turnos_previstos||[],totalPrev=somarInformados(previstos.map(x=>x.pedidos));
        conteudo.append(tabela('Atendimentos por turno · data prevista',['Loja','Modalidade','Turno','Habilitados','Faturados','A faturar','Valor previsto','Valor faturado','Status Entregue','% habilitados','Sem valor'],previstos.map(x=>[x.loja,situacao(x.modalidade),situacao(x.turno),numero(x.pedidos),numero(x.faturados),numero(x.a_faturar),dinheiro(x.valor),dinheiro(x.faturados===0?0:x.valor_faturado),numero(x.concluidos),percentual(x.pedidos,totalPrev),numero(x.sem_valor)])),el('p','Habilitados = faturados + a faturar. Todos pela data prevista. Valor previsto é o valor atual dos habilitados, não deve ser somado ao faturado. Status Entregue é o último status importado. % = habilitados do turno / total de habilitados no período e lojas selecionados.','nota'));
        const k=el('div',null,'dash-kpis');
        k.append(cartao('Taxas de entrega',dinheiro(r.taxa_entrega),numero(r.sem_taxa)+' pedidos sem taxa informada no total'),cartao('Taxas de retirada',dinheiro(r.taxa_retirada),'Soma das taxas informadas'),cartao('Valor faturado · entregas',dinheiro(r.valor_entrega)),cartao('Valor faturado · retiradas',dinheiro(r.valor_retirada)));
        conteudo.append(k,grafico('Top rotas · valor informado',v.rotas.slice(0,10).map(x=>[x.nome,x.valor]),dinheiro,{total:r.valor_entrega,base:'valor faturado de entregas'}),ranking('Top rotas',v.rotas,r.entregas,r.valor_entrega),el('p','Pedidos importados: modalidade ENTREGA, conclusão pelo status ENTREGUE e data prevista. Lançamentos de motoristas (sem ajudantes) podem incluir Televendas e outros canais. O saldo entre bases é apenas comparativo, não indica falha nem identifica entregas de outros canais. Sem lançamento não significa zero entregas.','nota'),tabela('Último lançamento de motoristas por loja',['Loja','Última data'],(v.cobertura_entregas||[]).map(x=>[x.loja,x.ultima_data?data(x.ultima_data):'Sem lançamento'])),tabela('Entregas agendadas × lançamentos dos motoristas',['Loja','Data','Previstos (importados)','Entregues (importados)','% conclusão dos importados','Lançados (todos os canais)','Lançados menos entregues'],v.entregas.map(e=>[e.loja,data(e.data),numero(e.previstos),numero(e.concluidos),percentual(e.concluidos,e.previstos),e.lancados==null?'Sem lançamento':numero(e.lancados),numero(e.diferenca)])));
      }else if(ativa===7){
        portalDashboardAcompanhamento({host:conteudo,consultar:consultarAcompanhamento,filtros:{p_inicio:v.inicio,p_fim:v.fim,p_loja:lojaConsultada},podeAcessar:()=>podeAcessar()&&permite(7)&&ativa===7,el,tabela,cartao,numero,dinheiro,data,grafico,graficoLinha,percentual});
      }else if(ativa===6){
        portalDashboardComposicoes({host:conteudo,consultar:consultarComposicoes,filtros:{p_inicio:v.inicio,p_fim:v.fim,p_loja:lojaConsultada},podeAcessar:()=>podeAcessar()&&permite(6)&&ativa===6,el,tabela,cartao,numero,dinheiro,data,percentual});
      }else{
        const k=el('div',null,'dash-kpis');k.append(cartao('Conciliados',numero(c.corretos),percentual(c.corretos,r.pedidos)+' dos faturados'),cartao('Divergentes',numero(c.divergentes),percentual(c.divergentes,r.pedidos)+' dos faturados'),cartao('Pendentes de conferência',numero(c.pendentes),percentual(c.pendentes,r.pedidos)+' dos faturados'));
        const pos=el('div',null,'dash-kpis');pos.append(cartao('Devoluções concluídas',numero(pv.devolucoes_concluidas),'Protocolos DEV'),cartao('Trocas concluídas',numero(pv.trocas_concluidas),'Protocolos TRC'),cartao('Estornos concluídos',dinheiro(pv.valor_estornos_concluidos),numero(pv.estornos_concluidos)+' protocolos · '+numero(pv.estornos_sem_valor)+' sem valor válido'),cartao('Aguardando financeiro',dinheiro(pv.valor_estornos_pendentes),numero(pv.estornos_pendentes_sem_valor)+' sem valor válido'),cartao('Estornos vinculados a DEV',numero(pv.estornos_vinculados),'Não somar DEV e EST como perda dupla'));
        conteudo.append(el('p','Conferência matemática: soma dos valores finais dos produtos + taxa − desconto total de produtos − cashback. Conciliado = valor calculado igual ao informado; divergente = diferença; pendente = dados insuficientes. Não confirma pagamento nem entrega.','dash-aviso'),k,grafico('Conferência de valores dos pedidos',[['Conciliados',c.corretos],['Divergentes',c.divergentes],['Pendentes',c.pendentes]],numero,{base:'pedidos submetidos à conciliação'}),tabela('Até 100 divergências e pendências',['Loja','Pedido','Informado','Calculado','Diferença','% do valor informado'],v.divergencias.map(x=>[x.loja,x.pedido,dinheiro(x.informado),dinheiro(x.calculado),dinheiro(x.diferenca),percentual(x.diferenca,x.informado)])),el('h3','Pós-venda · data da solicitação'),pos,grafico('Motivos das devoluções',v.motivos_posvenda.filter(x=>x.tipo==='DEV').map(x=>[situacao(x.motivo),x.quantidade]),numero,{base:'registros de devolução do período'}),tabela('Trocas, devoluções e estornos',['Tipo','Status','Quantidade','% do tipo','Estorno informado','Valor devolvido informado em EST','EST sem valor válido','Pedido localizado','DEV vinculada'],v.solicitacoes.map(x=>[String(x.tipo??'').replace(/_/g,' '),situacao(x.status),numero(x.quantidade),percentual(x.quantidade,somarInformados(v.solicitacoes.filter(s=>s.tipo===x.tipo).map(s=>s.quantidade))),dinheiro(x.valor_estorno),dinheiro(x.valor_devolvido_registrado),numero(x.sem_valor),numero(x.pedidos_localizados),numero(x.dev_vinculadas)])),tabela('Motivos por tipo',['Tipo','Motivo','Quantidade','% do tipo'],v.motivos_posvenda.map(x=>[x.tipo,situacao(x.motivo),numero(x.quantidade),percentual(x.quantidade,somarInformados(v.motivos_posvenda.filter(m=>m.tipo===x.tipo).map(m=>m.quantidade)))])),el('p','Conciliação: soma dos valores finais das linhas + taxa informada − desconto total de produtos − cashback. Linhas inativas com valor residual exigem conferência; não as descarte silenciosamente. Pós-venda por data da solicitação e status atual, não por data de pagamento. Valor devolvido e estorno são campos distintos do mesmo EST, não somar. Não deduzimos automaticamente os estornos do faturamento: falta validar se já foram refletidos na origem e a data financeira efetiva.','nota'));
      }
    }
    async function carregar(reutilizar=false){
      if(!podeAcessar()||ocupado())return;
      if(!reutilizar||!aplicados){
        if((inicio.value&&!fim.value)||(!inicio.value&&fim.value)||inicio.value>fim.value){status.textContent='Informe um período válido.';return;}
        if(inicio.value&&((Date.parse(fim.value)-Date.parse(inicio.value))/86400000>92)){status.textContent='Selecione até 93 dias.';return;}
        aplicados={p_inicio:inicio.value||null,p_fim:fim.value||null,p_loja:loja.value||null};cache={};
      }
      const m=modo(),s=++sequencia,g=geracao,filtros={...aplicados};
      v=null;render();status.textContent='Consultando dados…';consultarBtn.disabled=true;
      try{
        const filtroLoja=filtros.p_loja,rotuloLoja=filtroLoja?(contexto()?.lojas||[]).find(x=>x.id===filtroLoja)?.rotulo||filtroLoja:'Todas as lojas autorizadas';
        const d=cache[m]||await (m==='entrega'?consultarVisaoEntrega:consultar)(filtros);
        if(g!==geracao||s!==sequencia||!podeAcessar())return;
        if(!d||!d.resumo||!d.operacional||!Array.isArray(d.status)||(permite(2)&&!d.itens)||(m==='entrega'&&d.base_data!=='data_prevista')||(m==='fiscal'&&permite(5)&&(!d.conciliacao||!d.posvenda)))throw Error('Resposta incompleta');
        v=d;cache[m]=d;lojaConsultada=filtroLoja;
        if(!reutilizar){inicio.value=d.inicio;fim.value=d.fim;aplicados={...filtros,p_inicio:d.inicio,p_fim:d.fim};}
        status.textContent='Consulta por '+(m==='entrega'?'entrega ou retirada prevista':'data NF (vendas)')+': '+data(d.inicio)+' a '+data(d.fim)+' · '+rotuloLoja+' · '+numero(d.resumo.pedidos)+' pedidos faturados. Base disponível: '+data(d.base_inicio)+' a '+data(d.base_fim)+' · Última atualização dos pedidos: '+(d.ultima_importacao?new Date(d.ultima_importacao).toLocaleString('pt-BR'):'não informada')+'.';
        render();
      }catch(e){if(g===geracao&&s===sequencia){v=null;conteudo.replaceChildren();status.textContent='Consulta indisponível. Confira sua sessão, o período e tente novamente.';}}
      finally{if(g===geracao&&s===sequencia)consultarBtn.disabled=false;}
    }
    function janela(titulo,origem,classe=''){
      if(fecharJanela||!podeAcessar()||ocupado())return null;
      const dlg=el('dialog',null,'dash-grupos-dialog dash-janela '+classe),topo=el('div',null,'dash-janela-topo'),corpo=el('div',null,'dash-janela-corpo');
      if(typeof dlg.showModal!=='function'){status.textContent='Atualize o navegador para abrir esta janela.';return null;}
      dlg.setAttribute('aria-label',titulo);
      const fecharBtn=el('button','Fechar','sec');fecharBtn.type='button';topo.append(el('h3',titulo),fecharBtn);dlg.append(topo,corpo);root.append(dlg);
      let liberar=()=>true,limparJanela=()=>{},apos=()=>{},encerrada=false;
      const atual=()=>!encerrada&&dlg.isConnected&&podeAcessar();
      function fechar(forcar=false){
        if(encerrada||(!forcar&&!liberar()))return;
        encerrada=true;fecharJanela=null;limparJanela();if(dlg.open)dlg.close();dlg.remove();
        if(!forcar&&podeAcessar()){origem.focus();apos();}
      }
      fecharBtn.onclick=()=>fechar();dlg.addEventListener('cancel',e=>{e.preventDefault();fechar();});
      fecharJanela=()=>fechar(true);
      try{dlg.showModal();}catch{fechar(true);status.textContent='Não foi possível abrir a janela.';return null;}
      return {corpo,atual,fecharBtn,configurar:(c,l,a)=>{liberar=c;limparJanela=l;apos=a;}};
    }
    relatorio.onclick=()=>{
      const j=janela('Resumo diário para WhatsApp',relatorio,'dash-resumo-dialog');if(!j)return;
      const dia=el('input'),lojaRel=el('select'),tipo=el('select'),gerar=el('button','Gerar resumo'),copiar=el('button','Copiar mensagem','sec'),texto=el('textarea'),msg=el('p',null,'nota');
      dia.type='date';dia.value=diaVigente();dia.required=true;tipo.append(new Option('Abertura · previsão','abertura'),new Option('Fechamento · resultado','fechamento'));
      lojaRel.append(...Array.from(loja.options,o=>new Option(o.text,o.value)));lojaRel.value=loja.value;
      gerar.type=copiar.type='button';copiar.disabled=true;texto.readOnly=true;texto.rows=10;texto.setAttribute('aria-label','Mensagem para WhatsApp');msg.setAttribute('role','status');
      const filtros=el('div',null,'dash-filtros');filtros.append(campo('Tipo de mensagem',tipo),campo('Data prevista de atendimento',dia),campo('Loja',lojaRel),gerar);
      j.corpo.append(el('p','Abertura: pedidos habilitados para separação ou em etapas posteriores, com pagamento confirmado ou POS a receber no atendimento; exclui análise e cancelamento. Fechamento: faturamento, comparação inicial/final e rupturas. Ambas pela data prevista. Confira a última importação concluída.','nota'),filtros,texto,copiar,msg);
      let seq=0;
      function invalidar(){seq++;texto.value='';copiar.disabled=true;gerar.disabled=false;msg.textContent='Gere o resumo com os filtros escolhidos.';}
      dia.onchange=lojaRel.onchange=invalidar;tipo.onchange=()=>{invalidar();texto.rows=tipo.value==='fechamento'?18:12;};
      async function consultarDia(){
        if(!j.atual()||ocupado()||!dia.value)return;
        const n=++seq,dt=dia.value,lj=lojaRel.value||null,rotulo=lojaRel.selectedOptions[0]?.text||'Minhas lojas autorizadas';
        gerar.disabled=true;copiar.disabled=true;texto.value='';msg.textContent='Consultando dados reais…';
        try{const fim=tipo.value==='fechamento';const d=fim?await consultarVisaoEntrega({p_inicio:dt,p_fim:dt,p_loja:lj}):await consultarPrevisao({p_data:dt,p_loja:lj});
          if(!j.atual()||n!==seq)return;
          if(fim?(d?.inicio!==dt||d?.fim!==dt):d?.data!==dt)throw Error('Data divergente');
          texto.value=fim?mensagemFechamento(d,rotulo):mensagemDiaria(d,rotulo);copiar.disabled=false;msg.textContent='Confira a mensagem e copie para enviar manualmente.';
        }catch{if(j.atual()&&n===seq)msg.textContent='Consulta indisponível. Tente novamente.';}
        finally{if(j.atual()&&n===seq)gerar.disabled=false;}
      }
      gerar.onclick=consultarDia;
      copiar.onclick=async()=>{if(!j.atual()||copiar.disabled||!texto.value)return;try{await navigator.clipboard.writeText(texto.value);if(j.atual())msg.textContent='Mensagem copiada.';}catch{texto.focus();texto.select();msg.textContent='Selecione e copie a mensagem manualmente.';}};
      consultarDia();
    };
    importar.onclick=async()=>{
      if(!podeImportar()||typeof montarImportacao!=='function')return;
      const j=janela('Importar pedidos',importar);if(!j)return;
      let encerrar=null,confirmado=false;
      j.configurar(()=>!encerrar||encerrar.podeNavegar(),()=>encerrar?.(),()=>{if(confirmado)carregar();});
      j.corpo.append(el('p','A importação atualiza a base compartilhada do portal, respeitando todas as lojas autorizadas, não apenas o filtro do Dashboard.','nota'));
      const host=el('div');j.corpo.append(host);host.textContent='Verificando autorização…';
      try{
        const f=await montarImportacao({host,atual:j.atual,aoConcluir:()=>{confirmado=true;}});
        if(!j.atual()){f?.();return;}
        encerrar=f;
      }catch{if(j.atual())host.textContent='Importação indisponível ou não autorizada. Confira sua sessão.';}
    };
    form.addEventListener('submit',e=>{e.preventDefault();carregar();});
    limpar.addEventListener('click',()=>{loja.value='';inicio.value='';fim.value='';carregar();});
    root.replaceChildren(h,aviso,form,status,tabs,conteudo);render();carregar();
  }
  function abrir(){if(podeAcessar()&&root){fecharJanela?.();geracao++;desenhar();}}
  function fechar(){geracao++;fecharJanela?.();root?.replaceChildren();}
  return {abrir,fechar};
}
