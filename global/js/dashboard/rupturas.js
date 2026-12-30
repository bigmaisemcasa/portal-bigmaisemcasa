'use strict';
// A consulta integral deve reconciliar as linhas exibidas com os totais do servidor.
function portalValidarRupturasCompletas(d){
  if(!Array.isArray(d?.departamentos))throw Error('Resposta de rupturas inválida');
  let total=0;
  for(const a of d.departamentos){
    if(!Array.isArray(a.itens)||a.itens.length!==Number(a.produtos)||
       a.itens.some((x,i)=>Number(x.posicao)!==i+1||!Number.isSafeInteger(Number(x.rupturas))||Number(x.rupturas)<=0)||
       a.itens.reduce((sum,x)=>sum+Number(x.rupturas),0)!==Number(a.rupturas))
      throw Error('Relatório de rupturas incompleto');
    total+=Number(a.rupturas);
  }
  if(total!==Number(d.total_rupturas))throw Error('Total de rupturas divergente');
}
// PDF A4 paisagem, texto vetorial, sem biblioteca externa. Estoque opcional permanece local.
function portalRupturasPDF(d,estoque=null){
  portalValidarRupturasCompletas(d);
  const W=841.89,H=595.28,M=36,R=805.89;
  const red='0.70 0.07 0.20',ink='0.12 0.18 0.25',gray='0.33 0.39 0.46',line='0.83 0.87 0.91';
  const nf=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}),mf=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  const n=x=>x==null?'N/I':nf.format(Number(x)),money=x=>x==null?'N/I':mf.format(Number(x));
  const pct=(x,y)=>y>0?(100*Number(x)/Number(y)).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'N/I';
  const dt=x=>String(x||'').slice(0,10).split('-').reverse().join('/');
  const clean=s=>String(s??'').replace(/\s+/g,' ').trim().replace(/[–—−]/g,'-').replace(/·/g,'|').replace(/[^\x20-\x7e\xa0-\xff]/g,'?');
  const enc=s=>[...clean(s)].map(c=>c==='('||c===')'||c==='\\'?'\\'+c:c.charCodeAt(0)>127?'\\'+c.charCodeAt(0).toString(8).padStart(3,'0'):c).join('');
  const widths={i:.23,l:.23,I:.28,j:.25,t:.30,f:.30,r:.35,m:.89,w:.78,M:.87,W:.97,' ':.29,'.':.29,',':.29,':':.29,'-':.36,'/':.29};
  const width=(s,size,bold=false)=>[...clean(s)].reduce((a,c)=>a+(widths[c.normalize('NFD').replace(/[\u0300-\u036f]/g,'')]??(/[A-Z]/.test(c)?0.74:0.59)),0)*size*(bold?1.08:1);
  const wrap=(s,size,max,limit=99,bold=false)=>{
    const words=clean(s).split(' '),lines=[];let l='';
    for(let word of words){while(width(word,size,bold)>max){let k=1;while(k<word.length&&width(word.slice(0,k+1),size,bold)<=max)k++;if(l){lines.push(l);l='';}lines.push(word.slice(0,k));word=word.slice(k);}const next=l?l+' '+word:word;if(width(next,size,bold)>max){lines.push(l);l=word;}else l=next;}
    if(l)lines.push(l);if(lines.length>limit){lines.length=limit;while(width(lines[limit-1]+'...',size,bold)>max)lines[limit-1]=lines[limit-1].slice(0,-1);lines[limit-1]+='...';}return lines;
  };
  const text=(s,x,y,size=10,bold=false,color=ink)=>'BT '+color+' rg /F'+(bold?2:1)+' '+size+' Tf 1 0 0 1 '+x.toFixed(2)+' '+y.toFixed(2)+' Tm ('+enc(s)+') Tj ET\n';
  const rect=(x,y,w,h,color)=>color+' rg '+x+' '+y+' '+w+' '+h+' re f\n';
  const hr=y=>line+' RG 0.5 w '+M+' '+y+' m '+R+' '+y+' l S\n';
  const pages=[];
  function base(sec){
    let s=rect(0,H-50,W,50,red)+text('BIGMAIS EM CASA',M,H-31,13,true,'1 1 1')+text('GESTÃO DE ESTOQUE  /  USO INTERNO',W-290,H-30,9,true,'1 1 1');
    s+=text('Relatório de rupturas de estoque por departamento',M,H-76,17,true)+text(sec,M,H-99,12,true,red);
    wrap('Entrega ou retirada prevista: '+dt(d.inicio)+' a '+dt(d.fim)+' | '+(d.lojas||[]).join(' / '),10,770,2).forEach((v,i)=>s+=text(v,M,H-117-i*12,10,false,gray));
    return s+hr(H-143);
  }
  function header(cols,y){let s=rect(M,y-22,R-M,22,'0.91 0.93 0.96'),x=M;for(const c of cols){s+=text(c[0],x+5,y-15,8.5,true);x+=c[1];}return s;}
  function row(cols,vals,y,h,idx){let s=idx%2?rect(M,y-h,R-M,h,'0.97 0.98 0.99'):'',x=M;cols.forEach((c,i)=>{wrap(vals[i],9,c[1]-10,Math.floor((h-4)/11),i===0).forEach((l,j)=>s+=text(l,x+5,y-12-j*11,9,i===0));x+=c[1];});return s+hr(y-h);}
  const deps=d.departamentos||[];
  const grupos=[];for(let i=0;i<deps.length;i+=13)grupos.push(deps.slice(i,i+13));if(!grupos.length)grupos.push([]);
  for(const [ix,g] of grupos.entries()){
    let s=base('Visão executiva'+(grupos.length>1?' | '+(ix+1)+' de '+grupos.length:''));
    [['Rupturas integrais',n(d.total_rupturas)],['Pedidos afetados / sem cesta',n(d.pedidos_afetados)+' / '+n(d.pedidos_faturados)],['Valor original removido',money(d.valor_total)]].forEach((k,i)=>{let x=M+i*260;s+=rect(x,H-207,250,51,'0.95 0.96 0.97')+text(k[0],x+10,H-172,9,false,gray)+text(k[1],x+10,H-194,16,true);});
    const cols=[['Departamento',290],['Rupturas',100],['Part. total',100],['SKUs afetados',120],['Valor original',159.89]];
    let y=H-218;s+=header(cols,y);y-=22;
    for(const [i,a] of g.entries()){s+=row(cols,[a.departamento,n(a.rupturas),pct(a.rupturas,d.total_rupturas),n(a.produtos),money(a.valor)],y,22,i);y-=22;}
    if(!g.length)s+=text('Nenhuma ruptura elegível no período.',M+5,y-18,11);
    pages.push(s);
  }
  // Página própria: exclusões são categorias disjuntas; falta de valor é alerta separado.
  let ex=base('Registros não considerados no ranking');
  const excl=[
    ['Cortes integrais de composições',d.composicoes_excluidas,'SKUs de cestas/composições cadastradas, totalmente removidos. Não prova desmembramento.'],
    ['Outros motivos de remoção',d.outros_cortes,'Remoção integral de produto comum sem motivo Não encontrado, inclusive motivo ausente.'],
    ['Cortes fora do critério',d.cortes_inconsistentes,'Produtos comuns sinalizados como cortados, mas sem cumprir a condição de remoção integral original.'],
    ['Outros cortes de composição',d.cortes_composicao_nao_integrais,'SKUs de composição cortados sem cumprir a condição de remoção integral original.'],
    ['Outros cortes em pedidos com cesta',d.outros_cortes_pedidos_com_cesta??0,'Pedidos com cesta são analisados separadamente; confira os demais produtos nos detalhes do pedido.']
  ];
  const excCols=[['Categoria',251],['Ocorrências',93],['Interpretação',425.89]];
  let ey=H-165;ex+=header(excCols,ey);ey-=22;
  excl.forEach((x,i)=>{ex+=row(excCols,[x[0],n(x[1]),x[2]],ey,34,i);ey-=34;});
  ex+=text('Total de cortes excluídos: '+n(excl.reduce((a,x)=>a+Number(x[1]||0),0)),M,ey-22,13,true);
  ex+=rect(M,ey-92,R-M,49,'0.97 0.94 0.88')+text('Qualidade da informação (não é exclusão)',M+10,ey-61,10,true)+text(n(d.sem_valor)+' rupturas elegíveis sem valor original. Permanecem no ranking; o valor conhecido pode ser parcial.',M+10,ey-78,10);
  pages.push(ex);
  let met=base('Como interpretar os indicadores'),yy=H-170;
  const notes=[
    'Critério: item totalmente removido (qtd final zero), originalmente pedido e motivo Não encontrado. Todos os pedidos com cesta cadastrada são excluídos do ranking e analisados separadamente.',
    'Período: data prevista de entrega ou retirada. Apenas pedidos faturados com NF e data informadas e situação elegível, inclusive prontos para atendimento. Não inclui pedidos em separação nem cancelados.',
    'Ranking: todos os SKUs com ruptura por departamento, por ocorrências; desempate por valor original decrescente e SKU. Taxa de falta = faltas / linhas originalmente solicitadas do SKU no departamento. Ex.: 27 faltas em 100 linhas = 27%. Participação no departamento = faltas do SKU / faltas totais do departamento. Ex.: 27 de 90 = 30%.',
    'Quantidade removida é a original, em UN ou KG. Unidade conflitante = N/I. Valor original representa demanda removida, não prejuízo confirmado.',
    'Estoque C5: '+(estoque?'saldo da loja indicada, informado manualmente para a data/hora registrada. Vazio = N/I. Saldo positivo atual não comprova erro histórico.':'não incluído neste relatório.'),
    'Última atualização de pedido no recorte: '+(d.ultima_importacao?new Date(d.ultima_importacao).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'não informada')+'. Gerado em '+new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})+'. Dados históricos podem mudar por reimportação.'
  ];
  for(const p of notes){for(const l of wrap(p,11,750)){met+=text(l,M,yy,11);yy-=15;}yy-=13;}pages.push(met);
  for(const a of deps){
    const cols=[['#',25],['SKU',52],['Produto',estoque?210:280.89],['Solicit.',58],['Faltas',50],['Qtd. / unid.',76],['Taxa falta',66],['Part. depto',66],['Valor original',96]];
    if(estoque)cols.push(['C5',70.89]);
    const alturaLinha=30, inicioTabela=H-185, limiteInferior=70;
    const porPagina=Math.floor((inicioTabela-22-limiteInferior)/alturaLinha);
    const totalPaginas=Math.ceil(a.itens.length/porPagina);
    for(let pagina=0;pagina<totalPaginas;pagina++){
      let s=base(a.departamento+(totalPaginas>1?' | '+(pagina+1)+' de '+totalPaginas:''));
      s+=text(n(a.rupturas)+' rupturas | '+n(a.produtos)+' SKUs afetados | '+money(a.valor)+' valor original',M,H-165,11,true);
      let y=inicioTabela;s+=header(cols,y);y-=22;
      const itensPagina=a.itens.slice(pagina*porPagina,(pagina+1)*porPagina);
      for(const [i,x] of itensPagina.entries()){
      const vals=[String(x.posicao),x.sku,x.descricao,n(x.solicitadas),n(x.rupturas),x.quantidade==null?'N/I':n(x.quantidade)+' '+x.unidade,pct(x.rupturas,x.solicitadas),pct(x.rupturas,a.rupturas),money(x.valor)];
      if(estoque){const key=x.sku+'|'+x.unidade;vals.push(estoque.valores.has(key)?n(estoque.valores.get(key)):'N/I');}
        s+=row(cols,vals,y,alturaLinha,i);y-=alturaLinha;
      }
      s+=text('Solicit. = linhas originalmente solicitadas. Taxa falta = faltas / solicitadas. Part. depto = faltas do SKU / faltas do departamento.',M,55,8,false,gray);
      pages.push(s);
    }
  }
  const objs=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  const kids=[];for(const [i,s] of pages.entries()){
    const stream=s+hr(38)+text('Fonte: pedidos importados | Data prevista | '+(estoque?'C5 manual: '+estoque.data:'Sem estoque C5'),M,23,8,false,gray)+text('Pág. '+(i+1)+' / '+pages.length,R-72,23,8,true,gray),id=objs.length+1;
    kids.push(id+' 0 R');objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  }
  objs[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>';
  let pdf='%PDF-1.4\n%ASCII\n';const offs=[0];objs.forEach((o,i)=>{offs.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const xref=pdf.length;
  pdf+='xref\n0 '+offs.length+'\n0000000000 65535 f \n'+offs.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offs.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return pdf;
}
function portalDashboardRupturas({host,consultar,atual,filtros,lojas}){
  const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x;};
  host.classList.add('dash-ruptura-modal');
  const fmt=new Intl.NumberFormat('pt-BR');const num=x=>x==null?'N/I':fmt.format(Number(x));
  const taxa=(a,b)=>b>0?(100*a/b).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'N/I';
  const campo=(nome,input)=>{const l=el('label',nome);l.append(input);return l;};
  const loja=el('select');loja.append(new Option('Minhas lojas autorizadas',''),...lojas.map(l=>new Option(l.rotulo,l.id)));loja.value=filtros.p_loja||'';
  const ini=el('input'),fim=el('input');ini.type=fim.type='date';ini.value=filtros.p_inicio;fim.value=filtros.p_fim;
  const btn=el('button','Consultar rupturas'),baixar=el('button','Baixar PDF'),msg=el('p','','nota'),preview=el('div'),stock=el('input'),dataStock=el('input'),stocks=el('div',null,'dash-ruptura-stock');
  btn.type=baixar.type='button';baixar.disabled=true;stock.type='checkbox';dataStock.type='datetime-local';stocks.hidden=true;dataStock.disabled=true;msg.setAttribute('role','status');
  const controles=el('div',null,'dash-ruptura-filtros');controles.append(campo('Loja',loja),campo('Entrega prevista de',ini),campo('Até',fim),btn,baixar);
  const opcao=el('div',null,'dash-ruptura-filtros dash-ruptura-opcao');const check=el('label',null,'dash-ruptura-check');check.append(stock,el('span','Incluir estoque da C5'));opcao.append(check,campo('Data e hora da consulta C5',dataStock));
  const painelC5=el('section',null,'dash-ruptura-secao');painelC5.append(el('h4','Estoque C5 (opcional)'),opcao,el('p','Selecione uma única loja. Informe os saldos na unidade do produto; vazio = não informado, zero = saldo real. Dados usados apenas no PDF.','nota'),stocks);
  host.append(el('p','Todos os SKUs com rupturas por departamento · faltas integrais em pedidos faturados sem cesta, pela data prevista de entrega ou retirada.','nota'),controles,msg,preview,painelC5);
  let d=null,seq=0,inputs=new Map();
  function invalidar(){seq++;d=null;btn.disabled=false;baixar.disabled=true;preview.replaceChildren();stocks.replaceChildren();stocks.hidden=true;inputs=new Map();stock.checked=false;stock.disabled=true;dataStock.disabled=true;dataStock.value='';msg.textContent='Consulte o período e loja selecionados.';}
  ini.onchange=fim.onchange=loja.onchange=invalidar;stock.disabled=true;
  stock.onchange=()=>{stocks.hidden=!stock.checked;dataStock.disabled=!stock.checked;};
  function preencher(){
    preview.replaceChildren();stocks.replaceChildren();inputs=new Map();
    const cards=el('div',null,'dash-ruptura-cards');for(const [rotulo,valor] of [['Faltas integrais',num(d.total_rupturas)],['Pedidos afetados',num(d.pedidos_afetados)],['Departamentos',num(d.departamentos.length)],['Pedidos faturados sem cesta',num(d.pedidos_faturados)]]){const c=el('div',null,'dash-ruptura-indicador');c.append(el('span',rotulo),el('strong',valor));cards.append(c);}preview.append(cards,el('h4','Ranking por departamento'),el('p','Abra um departamento para conferir as faltas, as solicitações e a taxa de falta.','nota'));
    for(const a of d.departamentos){
      const grupo=el('details',null,'dash-ruptura-grupo');const summary=el('summary');summary.append(el('span',a.departamento),el('strong',num(a.rupturas)+' faltas'));grupo.append(summary);const lista=el('div',null,'dash-ruptura-lista');for(const x of a.itens){const linha=el('div',null,'dash-ruptura-linha');linha.append(el('span',x.posicao+'. '+x.sku+' — '+x.descricao),el('strong',num(x.rupturas)+' / '+num(x.solicitadas)+' · '+taxa(x.rupturas,x.solicitadas)));lista.append(linha);}grupo.append(lista);preview.append(grupo);
      for(const x of a.itens){const key=x.sku+'|'+x.unidade;if(inputs.has(key)||!['UN','KG'].includes(x.unidade))continue;
        const i=el('input');i.type='text';i.inputMode='decimal';i.placeholder='N/I';i.maxLength=18;inputs.set(key,i);stocks.append(campo(x.sku+' — '+x.descricao+' ('+x.unidade+')',i));}
    }
    const exclusoes=el('details',null,'dash-ruptura-grupo');exclusoes.append(el('summary','Registros excluídos do ranking e qualidade dos dados'));const lista=el('div',null,'dash-ruptura-lista');for(const [nome,n] of [['Cortes integrais de composição',d.composicoes_excluidas],['Outros motivos',d.outros_cortes],['Cortes fora do critério',d.cortes_inconsistentes],['Outros cortes de composição',d.cortes_composicao_nao_integrais],['Outros cortes em pedidos com cesta',d.outros_cortes_pedidos_com_cesta??0],['Pedidos com cesta (análise separada)',d.pedidos_com_cesta??0],['Rupturas sem valor (não excluídas)',d.sem_valor]]){const linha=el('div',null,'dash-ruptura-linha');linha.append(el('span',nome),el('strong',num(n)));lista.append(linha);}exclusoes.append(lista);preview.append(exclusoes);
    stock.disabled=!d.loja_id||!d.departamentos.length;baixar.disabled=false;
  }
  btn.onclick=async()=>{
    if(!atual()||!ini.value||!fim.value||ini.value>fim.value||(Date.parse(fim.value)-Date.parse(ini.value))/86400000>92){msg.textContent='Selecione um período válido de até 93 dias.';return;}
    invalidar();const id=++seq,par={p_inicio:ini.value,p_fim:fim.value,p_loja:loja.value||null};btn.disabled=true;msg.textContent='Consultando dados…';
    try{const a=await consultar(par);if(!atual()||id!==seq)return;if(!a||a.base_data!=='data_prevista'||a.inicio!==par.p_inicio||a.fim!==par.p_fim||a.loja_id!==par.p_loja||!Array.isArray(a.departamentos))throw Error('Resposta inválida');portalValidarRupturasCompletas(a);d=a;preencher();msg.textContent='Dados completos consultados. Confira e baixe o relatório.';}
    catch{if(atual()&&id===seq)msg.textContent='Consulta indisponível ou não autorizada.';}
    finally{if(atual()&&id===seq)btn.disabled=false;}
  };
  baixar.onclick=()=>{
    if(!atual()||!d)return;let estoque=null;
    if(stock.checked){
      if(!d.loja_id||!dataStock.value){msg.textContent='Informe a data e hora do estoque C5 de uma única loja.';return;}
      const valores=new Map();
      for(const [key,i] of inputs){const s=i.value.trim();if(!s)continue;if(!/^-?\d{1,12}(?:[,.]\d{1,3})?$/.test(s)){msg.textContent='Saldo inválido para SKU '+key.split('|')[0]+'. Use número com até três decimais.';i.focus();return;}valores.set(key,Number(s.replace(',','.')));}
      estoque={data:dataStock.value.slice(0,10).split('-').reverse().join('/')+' '+dataStock.value.slice(11,16)+' (Brasília)',valores};
    }
    try{const pdf=portalRupturasPDF(d,estoque),url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'})),a=el('a');a.href=url;a.download='rupturas-'+d.inicio+'-a-'+d.fim+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);msg.textContent='PDF gerado.';}
    catch{msg.textContent='Não foi possível gerar o PDF.';}
  };
  btn.click();
}
