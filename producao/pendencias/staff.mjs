import {preferenciaTrocaRotulo} from './preferencia.mjs?v=20270101';
// O resumo compartilhado apresenta escolhas e _observacoes sem repetir o histórico.
import {resumoSolicitacao} from './operacao-ui.mjs?v=20270101-operacao';
import {numeroWhatsApp,linkWhatsApp,convitePendencias} from './operacao-regras.mjs?v=20270101-operacao';
import {conferirCaptura,unidadeComercial} from './importar-backoffice.mjs?v=20270101';
import {alternativasDe,escolhaDe,quantidadeProporcional,unidadeExibicao} from './valores.mjs?v=20270101-compacto';
import { localizarSkusNoTexto } from './central-regras.mjs?v=20270101';
import { totaisPendencias } from './valores.mjs?v=20270101-compacto';
// Gestão de pendências: usa a sessão do portal e não grava na base oficial de pedidos.
const el = (tag,text,cls) => {
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
};
const money = n => Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const qty = n => Number(n).toLocaleString('pt-BR',{maximumFractionDigits:3});
const data = n => new Date(n).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'});
function button(text,handler,cls) {
  const b=el('button',text,cls);b.type='button';b.onclick=handler;return b;
}
function label(text,input) {const l=el('label',text);l.append(input);return l;}
function number(value,step,min,max) {
  const n=el('input');n.type='number';n.step=step;n.min=min;n.max=max;n.required=true;
  n.inputMode='decimal';n.value=value==null?'':String(value);return n;
}
// A validação não depende do estado disabled do fieldset durante o envio.
function validNumber(input) {
  const n=input.valueAsNumber, min=Number(input.min), max=Number(input.max), step=Number(input.step);
  return input.value!==''&&Number.isFinite(n)&&n>=min&&n<=max&&Math.abs((n-min)/step-Math.round((n-min)/step))<1e-6;
}
export function abrirPendencias({host,pedidoPk,rpc,atual,centralRpc=null,onClose=null,captura=null}) {
  const css = new URL('./pendencias.css?v=20270101-operacao',import.meta.url).href;
  if (![...document.querySelectorAll('link[rel="stylesheet"]')].some(l=>l.href===css)) {
    const l=el('link');l.rel='stylesheet';l.href=css;document.head.append(l);
  }
  const root=el('section',null,'pendencias-dev pend-editor');
  const aviso=el('p','Consultando o pedido…','pend-nota');
  aviso.setAttribute('role','status');aviso.setAttribute('aria-live','polite');
  const controls=el('fieldset'), linkArea=el('div'), content=el('div');
  let temRascunho=()=>false, linkId=null, capturaPendente=captura;
  const descartar=()=>!temRascunho()||confirm('Descartar a seleção ainda não enviada?');
  const voltar=button(onClose?'Voltar à central':'Fechar pendências',()=>{if(!busy&&descartar()){host.replaceChildren();onClose?.();}});
  const vivo=()=>root.isConnected&&atual();
  let busy=false;
  const call=(op,dados={})=>rpc(op,pedidoPk,dados);
  const topo=el('div',null,'pend-editor-topo');topo.append(el('h2','Conferir pendências'),voltar);
  root.append(topo,el('p','Confira os produtos e preços antes de enviar.','pend-nota'),aviso,linkArea,controls);
  controls.append(content);host.replaceChildren(root);
  function msg(t,erro=false){if(vivo()){aviso.textContent=t;aviso.classList.toggle('pend-erro',erro);}}
  async function run(fn){
    if(busy||!vivo())return;
    busy=true;controls.disabled=true;voltar.disabled=true;
    try{await fn();}catch(e){msg(e?.message||'Operação não concluída. Tente novamente.',true);}
    finally{busy=false;if(vivo()){controls.disabled=false;voltar.disabled=false;}}
  }
  async function showLink(d,numero){
    const url=new URL('./index.html',import.meta.url);url.hash=d.codigo;
    linkId=String(d.id);
    const card=el('section',null,'pend-card pend-envio'),acoes=el('div',null,'pend-acoes');
    const input=el('input');input.type='text';input.readOnly=true;input.value=url.href;input.setAttribute('aria-label','Link individual do pedido');
    const mensagem=convitePendencias(numero,url.href,d.expira_em);
    const copy=async(text)=>{try{await navigator.clipboard.writeText(text);msg('Copiado. Confira o destinatário antes de enviar.');}catch{input.focus();input.select();msg('Selecione e copie o link manualmente.',true);}};
    const tel=el('input');tel.type='tel';tel.placeholder='DDD + telefone do cliente';tel.maxLength=25;
    const enviar=button('Enviar pelo WhatsApp',()=>{
      const destino=linkWhatsApp(tel.value,mensagem);
      if(!destino){msg('Informe um telefone válido.',true);return;}
      if(!confirm('Confira se este é o WhatsApp correto do cliente. O WhatsApp abrirá a mensagem para sua revisão; o envio não é automático.'))return;
      window.open(destino,'_blank','noopener,noreferrer');
    },'pend-primario');
    enviar.disabled=true;tel.oninput=()=>{enviar.disabled=!numeroWhatsApp(tel.value);};
    const estadoTel=el('p','Consultando contato do pedido…','pend-nota');
    const detalhes=el('details',null,'pend-ajuste');detalhes.append(el('summary','Link e outras formas de envio'),input);
    const open=el('a','Abrir página do cliente');open.href=url.href;open.target='_blank';open.rel='noopener noreferrer';
    detalhes.append(button('Copiar link',()=>copy(url.href)),button('Copiar mensagem',()=>copy(mensagem)),open);
    const setor=el('div',null,'pend-setor');
    acoes.append(enviar);card.append(el('h3','Link pronto para enviar'),el('p','Prazo até '+data(d.expira_em)+' · O link pode ser recuperado enquanto estiver vigente.','pend-nota'),label('WhatsApp do cliente (confira antes de enviar)',tel),estadoTel,acoes,setor,detalhes);
    linkArea.replaceChildren(card);
    try{
      const contatos=await call('contatos');
      if(!vivo()||!card.isConnected)return;
      const telefone=numeroWhatsApp(contatos.telefone_cliente);
      if(telefone){tel.value=telefone;estadoTel.textContent='Telefone da importação atual do pedido. Confirme o destinatário.';}
      else estadoTel.textContent='Pedido sem telefone importado. Informe o telefone confirmado do cliente.';
      tel.oninput();
      const status=el('p',contatos.telefone_setor?'WhatsApp de retorno do setor configurado.':'WhatsApp de retorno do setor ainda não configurado.','pend-nota');setor.append(status);
      if(contatos.pode_configurar){
        const config=el('details',null,'pend-ajuste'),numeroSetor=el('input');numeroSetor.type='tel';numeroSetor.maxLength=25;numeroSetor.value=contatos.telefone_setor||'';
        config.append(el('summary','Configurar WhatsApp do setor nesta loja'),label('Número de retorno do setor',numeroSetor),button('Salvar número do setor',()=>run(async()=>{
          const n=numeroWhatsApp(numeroSetor.value);if(!n)throw Error('Informe o DDD e número do setor.');
          if(!confirm('Salvar este número como contato de retorno desta loja?'))return;
          await call('configurar_setor',{telefone:n});if(vivo()&&card.isConnected){status.textContent='WhatsApp de retorno do setor configurado.';config.open=false;msg('Contato do setor atualizado.');}
        })));setor.append(config);
      }
    }catch{if(vivo()&&card.isConnected)estadoTel.textContent='Contato indisponível. Informe o telefone confirmado manualmente.';}
  }
  async function recuperar(h,numero){
    let r=await call('recuperar',{id:h.id});
    if(r.estado==='legado'){
      if(!confirm('Este link antigo não possui código recuperável. Gerar um novo endereço com o mesmo prazo? O endereço anterior será invalidado.'))return;
      r=await call('recuperar',{id:h.id,renovar_legado:true});
    }
    if(!r.codigo)throw Error('Não foi possível recuperar o link.');
    await showLink(r,numero);
  }
  function render(d,importados=null,catalogo=new Map(),prepararManual=false){
    if(!vivo())return;
    temRascunho=()=>false;
    if(linkId&&!d.historico.some(h=>String(h.id)===linkId&&h.estado==='aguardando')){linkId=null;linkArea.replaceChildren();}
    content.replaceChildren();
    content.append(el('h3','Pedido #'+d.pedido+' · Loja '+d.loja),el('p','Situação: '+(d.status||'—')+' · Preferência: '+preferenciaTrocaRotulo(d.preferencia),'pend-nota'));
    const history=el('section',null,'pend-historico-compacto');
    const refresh=button('Atualizar respostas',()=>{if(descartar())run(load);});
    const header=el('div',null,'pend-editor-topo');header.append(el('h3','Sugestões e respostas'),refresh);history.append(header);
    const estados={aguardando:'Aguardando cliente',respondido:'Respondido',cancelado:'Cancelado',expirado:'Expirado',processado:'Processado'};
    const atualSolicitacao=d.historico.find(h=>['aguardando','respondido'].includes(h.estado))||d.historico[0];
    function solicitacao(h,anterior=false){
      const box=el('div',null,'pend-card pend-solicitacao');
      const t=el('div',null,'pend-editor-topo');t.append(el('span',estados[h.estado]||h.estado,'pend-estado pend-estado-'+h.estado),el('small',h.respondido_em?'Respondido '+data(h.respondido_em):h.estado==='aguardando'?'Prazo '+data(h.expira_em):'Enviado '+data(h.criado_em)));box.append(t);
      box.append(resumoSolicitacao(h));
      const acoes=el('div',null,'pend-acoes');
      if(h.estado==='aguardando'){
        acoes.append(button('Enviar / recuperar link',()=>run(()=>recuperar(h,d.pedido)),'pend-primario'),button('Cancelar link',()=>run(async()=>{if(!confirm('Cancelar o link de pendências?'))return;await call('cancelar',{id:h.id});if(vivo()){linkArea.replaceChildren();await load();}})));
      }else if(h.estado==='respondido'){
        acoes.append(button('Marcar como processado',()=>run(async()=>{if(!confirm('Confirmar conferência das escolhas? Isso não modifica o pedido oficial.'))return;await call('processar',{id:h.id});if(vivo()){linkArea.replaceChildren();await load();}}),'pend-primario'));
      }
      if(acoes.childNodes.length)box.append(acoes);return box;
    }
    if(atualSolicitacao)history.append(solicitacao(atualSolicitacao));
    const anteriores=d.historico.filter(h=>h!==atualSolicitacao);
    if(anteriores.length){
      const old=el('details',null,'pend-ajuste');old.append(el('summary','Solicitações anteriores ('+anteriores.length+')'));
      old.addEventListener('toggle',()=>{if(old.open&&old.childNodes.length===1)for(const h of anteriores){const bloco=el('details',null,'pend-ajuste');bloco.append(el('summary',(estados[h.estado]||h.estado)+' · '+data(h.criado_em)));bloco.addEventListener('toggle',()=>{if(bloco.open&&bloco.childNodes.length===1)bloco.append(solicitacao(h,true));});old.append(bloco);}});history.append(old);
    }
    if(atualSolicitacao)content.append(history);
    if(d.historico.some(h=>h.estado==='respondido'||h.estado==='aguardando'))return;
    if(atualSolicitacao&&!importados&&!prepararManual&&String(d.status).toUpperCase()!=='CANCELADO'){
      content.append(button('Nova preparação manual',()=>render(d,null,new Map(),true)));return;
    }
    if(String(d.status).toUpperCase()==='CANCELADO'){content.append(el('p','Pedido cancelado: emissão bloqueada.'));return;}
    if(!d.itens.length){content.append(el('p','Nenhum item elegível na importação.'));return;}
    const reference=el('details',null,'pend-card pend-secundario');
    reference.append(el('summary','Importar SKUs de texto ou imagem (opcional)'),el('p','Cole texto do sistema ou uma captura. A imagem permanece no navegador. O reconhecimento de texto depende do suporte local do navegador; confirme os SKUs e quantidades antes de emitir.','pend-nota'));
    const imageInput=el('input');imageInput.type='file';imageInput.accept='image/png,image/jpeg,image/webp';
    const preview=el('img');preview.className='pend-preview';preview.alt='Imagem de referência';preview.hidden=true;
    const texto=el('textarea');texto.rows=3;texto.maxLength=50000;texto.placeholder='Cole o texto com os SKUs dos produtos indisponíveis';
    const candidatosTexto=el('p','','pend-nota');
    const aplicarTexto=button('Localizar SKUs no pedido',()=>{
      const r=localizarSkusNoTexto(texto.value,d.itens);
      if(!r.encontrados.length){candidatosTexto.textContent='Nenhum SKU único identificado. Confira o texto ou selecione manualmente.'+(r.ambiguos.length?' Ambíguos: '+r.ambiguos.join(', '):'');return;}
      const ids=new Set(r.encontrados);
      const descr=state.filter(x=>ids.has(String(x.item.id))).map(x=>x.item.sku+' · '+x.item.descricao).join('\n');
      if(!confirm('Selecionar '+ids.size+' candidato(s)? As quantidades devem ser conferidas.\n'+descr))return;
      for(const x of state)if(ids.has(String(x.item.id))){x.check.checked=true;x.check.onchange();}
      selecionadosApenas.checked=true;filtrar();atualizarResumo();
      candidatosTexto.textContent=ids.size+' SKU(s) localizado(s). Confira as quantidades.'+(r.ambiguos.length?' Ambíguos não selecionados: '+r.ambiguos.join(', '):'');
    });
    let arquivoImagem=null,ocrGeracao=0;
    const reconhecer=button('Reconhecer texto da imagem',()=>run(async()=>{
      if(!arquivoImagem)throw Error('Selecione uma imagem.');
      if(typeof globalThis.TextDetector!=='function'||typeof createImageBitmap!=='function')throw Error('OCR local não disponível neste navegador. Cole o texto reconhecido pelo sistema ou selecione os itens manualmente.');
      const g=ocrGeracao,bitmap=await createImageBitmap(arquivoImagem);
      try{
        const linhas=await new globalThis.TextDetector().detect(bitmap);
        if(vivo()&&g===ocrGeracao){texto.value=linhas.map(x=>x.rawValue||'').join('\n').slice(0,50000);candidatosTexto.textContent='Confira o texto reconhecido e clique em Localizar SKUs.';}
      }finally{bitmap.close();}
    }));
    reconhecer.disabled=typeof globalThis.TextDetector!=='function'||typeof createImageBitmap!=='function';
    function showImage(file){
      if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024){msg('Selecione PNG, JPEG ou WebP de até 8 MB.',true);return;}
      arquivoImagem=file;const g=++ocrGeracao;
      const reader=new FileReader();
      reader.onload=()=>{if(vivo()&&preview.isConnected&&g===ocrGeracao){preview.src=reader.result;preview.hidden=false;}};
      reader.readAsDataURL(file);
    }
    imageInput.onchange=()=>showImage(imageInput.files[0]);
    reference.tabIndex=0;reference.addEventListener('paste',e=>{
      const f=[...(e.clipboardData?.files||[])].find(x=>x.type.startsWith('image/'));
      if(f){e.preventDefault();showImage(f);}
    });
    reference.append(imageInput,preview,reconhecer,el('p',reconhecer.disabled?'OCR de imagem indisponível neste navegador. Você pode colar texto com SKUs.':'O reconhecimento é local e não envia imagens ao servidor.','pend-nota'),texto,aplicarTexto,candidatosTexto);
    const ferramentas=el('details',null,'pend-ferramentas');ferramentas.append(el('summary','Adicionar itens ou outras formas de importação'),reference);content.append(ferramentas);
    const search=el('input');search.type='search';search.placeholder='Filtrar SKU ou descrição';
    ferramentas.append(label('Localizar produto',search));
    const rows=el('div'), selected=el('p','0 selecionados','pend-nota'), state=[];
    const auto=new Map((importados||d.candidatos||[]).map(x=>[String(x.id),x]));
    if(importados)content.append(el('p',importados.length+' pendências do Backoffice · Confira as alternativas e preços.','pend-origem'));
    const selecionadosApenas=el('input');selecionadosApenas.type='checkbox';selecionadosApenas.checked=auto.size>0;
    if(!auto.size)ferramentas.open=true;
    if(!importados)content.append(el('p',auto.size?auto.size+' candidato(s) do coletor.':'Selecione os produtos que precisam de aprovação.','pend-nota'));
    ferramentas.append(label('Mostrar somente selecionados',selecionadosApenas));
    for(const item of d.itens){
      const card=el('section',null,'pend-card pend-item-editor');
      const check=el('input');check.type='checkbox';
      const title=el('label');title.className='pend-item-titulo';title.append(check,document.createTextNode(item.descricao));
      card.append(title);
      const edit=el('fieldset');edit.hidden=true;edit.disabled=true;
      const step=['UN','UNIDADE','UNIDADES'].includes(String(item.unidade).toUpperCase())?'1':'0.001';
      const candidato=auto.get(String(item.id));
      const q=number(candidato?.qtd??item.qtd,step,step,item.qtd), p=number(importados&&candidato?candidato.preco:item.preco==null?null:Math.round(Number(item.preco)*100)/100,'0.01','0','100000');
      if(candidato){check.checked=true;edit.hidden=false;edit.disabled=false;card.append(el('p',qty(candidato.qtd)+' '+unidadeExibicao(item.unidade)+' em falta · '+money(p.value)+' / '+unidadeExibicao(item.unidade)+(candidato.motivo?' · '+candidato.motivo:''),'pend-nota'));if(candidato.precoDivergente)card.append(el('p','Preço diferente da base; confira.','pend-erro'));}
      const grid=el('div',null,'pend-grid');grid.append(label('Quantidade indisponível',q),label('Preço original unitário',p));
      const original=el('details',null,'pend-ajuste');original.append(el('summary','Ajustar quantidade ou preço original · SKU '+item.sku),grid);
      const mode=el('select');
      for(const [value,text] of [['','Definir sugestão'],['sem','Sem sugestão disponível'],['com','Com sugestão de substituição']]){
        const o=el('option',text);o.value=value;mode.append(o);
      }
      mode.required=true;
      const sug=el('fieldset');sug.hidden=true;sug.disabled=true;sug.className='pend-sug';
      const sku=el('input');sku.type='text';sku.maxLength=40;sku.placeholder='SKU da sugestão';sku.required=true;
      const result=el('p','Informe o SKU e consulte o catálogo.','pend-alternativa-nome');
      const sQ=number(null,'0.001','0.001','10000'),sP=number(null,'0.01','0','100000');
      const entry={item,card,check,edit,q,p,mode,sku,sQ,sP,produto:null,extras:[],autoQtd:false};
      const notaQtd=el('p','','pend-nota');
      function preencherQuantidade(produto,informada=null){
        entry.autoQtd=informada==null;
        sQ.value=quantidadeProporcional(q.value,produto.unidade,informada);
        notaQtd.textContent=entry.autoQtd?'Quantidade proporcional estimada; ajuste se necessário.':'';
      }
      sQ.addEventListener('input',()=>{entry.autoQtd=false;notaQtd.textContent='Quantidade ajustada para conferência.';});
      q.addEventListener('input',()=>{if(entry.produto&&entry.autoQtd)preencherQuantidade(entry.produto);for(const a of entry.extras)if(a.produto&&a.autoQtd)a.aq.value=quantidadeProporcional(q.value,a.produto.unidade);});
      if(candidato?.sugestao_sku){mode.value='com';sug.hidden=false;sug.disabled=false;sku.value=candidato.sugestao_sku;result.textContent='Sugestão informada na separação. Localize no catálogo para conferir.';}
      sku.addEventListener('input',()=>{entry.produto=null;result.textContent='Consulte o SKU novamente.';});
      function aplicarProduto(produto){
        entry.produto=produto;sku.value=produto.sku;
        result.textContent=produto.sku+' · '+produto.descricao+' · '+(produto.unidade||'');
        const integer=['UN','UNIDADE','UNIDADES'].includes(String(produto.unidade).toUpperCase());
        sQ.step=integer?'1':'0.001';sQ.min=sQ.step;
        preencherQuantidade(produto);
        sP.value='';atualizarResumo();
      }
      const lookup=button('Localizar SKU',()=>run(async()=>{
        const value=sku.value.trim();
        if(!value||value===item.sku)throw Error('Informe um SKU de substituição diferente do original.');
        const produto=await call('sku',{sku:value});
        if(!vivo()||sku.value.trim()!==value)return;
        aplicarProduto(produto);
      }));
      const gridSug=el('div',null,'pend-grid');gridSug.append(label('Quantidade de referência',sQ),label('Preço por unidade de venda',sP));
      const trocar=el('details',null,'pend-ajuste');trocar.append(el('summary','Trocar ou buscar produto'),label('SKU da sugestão',sku),lookup);
      sug.append(result,gridSug,notaQtd,trocar);
      if(centralRpc){
        const termo=el('input');termo.type='search';termo.maxLength=80;termo.placeholder='SKU, EAN ou descrição';
        const achados=el('div',null,'pend-sug-resultados');
        const consultarSugestoes=(busca)=>run(async()=>{
          const produtos=await centralRpc('sugestoes',{pedido_pk:String(pedidoPk),item_id:String(item.id),...(busca?{termo:busca}:{})});
          if(!vivo()||!achados.isConnected)return;
          achados.replaceChildren(el('p',produtos.length?'Candidatos do catálogo. Confirme estoque e preço.':'Nenhum candidato. Tente outra descrição.','pend-nota'));
          for(const produto of produtos){
            const linha=el('div',null,'pend-sug-linha');
            linha.append(el('span',produto.sku+' · '+produto.descricao+' · '+(produto.unidade||'')+(produto.origem==='equivalencia'?' · Equivalência cadastrada':'')),button('Usar',()=>{aplicarProduto(produto);achados.replaceChildren();}));
            achados.append(linha);
          }
        });
        trocar.append(button('Sugerir produtos semelhantes',()=>consultarSugestoes('')),label('Buscar no catálogo',termo),button('Buscar',()=>{const t=termo.value.trim();if(t.length<3){msg('Digite pelo menos três caracteres.',true);return;}consultarSugestoes(t);}),achados);
        termo.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const t=termo.value.trim();if(t.length>=3)consultarSugestoes(t);}});
      }
      const extras=el('div');
      function adicionarAlternativa(capturada=null){
        if(entry.extras.length>=9){msg('Máximo de dez alternativas.',true);return;}
        const box=el('fieldset',null,'pend-sug'),k=el('input');k.maxLength=40;k.value=capturada?.sku||'';
        const info=el('p','Confirme o SKU no catálogo.','pend-nota');
        const aq=number(null,'0.001','0.001','10000'),ap=number(capturada?.preco??null,'0.01','0','100000');
        const extra={k,aq,ap,produto:null,box,autoQtd:false};
        function preencher(produto,orig=null){
          extra.produto=produto;k.value=produto.sku;info.textContent=produto.descricao+' · '+produto.unidade;
          aq.step=unidadeComercial(produto.unidade)==='UN'?'1':'0.001';aq.min=aq.step;
          extra.autoQtd=orig?.qtd==null;aq.value=quantidadeProporcional(q.value,produto.unidade,orig?.qtd);
          ap.value=orig?.preco??'';
        }
        aq.addEventListener('input',()=>{extra.autoQtd=false;});
        k.oninput=()=>{extra.produto=null;info.textContent='Consulte o SKU novamente.';atualizarResumo();};
        const alterar=el('details',null,'pend-ajuste');alterar.open=!capturada||!catalogo.has(capturada.sku);alterar.append(el('summary','Alterar SKU'),label('SKU da alternativa',k),button('Conferir SKU',()=>run(async()=>{const valor=k.value.trim(),produto=await call('sku',{sku:valor});if(vivo()&&box.isConnected&&k.value.trim()===valor){preencher(produto);alterar.open=false;atualizarResumo();}})));
        const camposAlt=el('div',null,'pend-grid');camposAlt.append(label('Quantidade de referência',aq),label('Preço por unidade de venda',ap));box.append(info,camposAlt,alterar,button('Remover alternativa',()=>{entry.extras=entry.extras.filter(a=>a!==extra);box.remove();atualizarResumo();}));
        extras.append(box);entry.extras.push(extra);
        if(capturada){const cat=catalogo.get(capturada.sku);if(cat)preencher(cat,capturada);else info.textContent='SKU não localizado de forma única: '+capturada.sku+'. Confira ou remova.';}
      }
      sug.append(extras,button('Adicionar outra alternativa',()=>{adicionarAlternativa();atualizarResumo();}));
      if(importados&&candidato){
        if(candidato.estado_sugestoes==='sem_sugestao')mode.value='sem';
        else if(candidato.sugestoes.length){
          mode.value='com';sug.hidden=false;sug.disabled=false;
          const [primeira,...outras]=candidato.sugestoes,cat=catalogo.get(primeira.sku);
          sku.value=primeira.sku;sP.value=primeira.preco;
          if(cat){entry.produto=cat;result.textContent=cat.sku+' · '+cat.descricao+' · '+cat.unidade+' (Backoffice)';sQ.step=unidadeComercial(cat.unidade)==='UN'?'1':'0.001';sQ.min=sQ.step;preencherQuantidade(cat,primeira.qtd);}
          else{result.textContent='SKU não localizado de forma única: '+primeira.sku+'. Confira.';trocar.open=true;}
          for(const alt of outras)adicionarAlternativa(alt);
        }else{card.append(el('p','Sugestões não verificadas. Defina manualmente antes de emitir.','pend-nota'));}
      }
      if(!entry.produto)trocar.open=true;
      mode.addEventListener('change',()=>{sug.hidden=mode.value!=='com';sug.disabled=sug.hidden;if(!entry.produto)trocar.open=true;});
      edit.append(original,label('Tratamento',mode),sug);
      card.append(edit);rows.append(card);state.push(entry);
      check.onchange=()=>{
        edit.hidden=!check.checked;edit.disabled=!check.checked;
        selected.textContent=state.filter(x=>x.check.checked).length+' selecionados';
        filtrar();atualizarResumo();
      };
    }
    let paginaEditor=0;const navEditor=el('div',null,'pend-acoes');
    function filtrar(){
      const term=search.value.trim().toLocaleLowerCase('pt-BR');
      const visiveis=state.filter(x=>term?String(x.item.sku+' '+x.item.descricao).toLocaleLowerCase('pt-BR').includes(term):!selecionadosApenas.checked||x.check.checked);
      paginaEditor=Math.min(paginaEditor,Math.max(0,Math.ceil(visiveis.length/8)-1));
      const vis=new Set(visiveis.slice(paginaEditor*8,(paginaEditor+1)*8));for(const x of state)x.card.hidden=!vis.has(x);
      navEditor.replaceChildren();if(visiveis.length>8){const a=button('Anterior',()=>{paginaEditor--;filtrar();}),b=button('Próxima',()=>{paginaEditor++;filtrar();});a.disabled=paginaEditor===0;b.disabled=(paginaEditor+1)*8>=visiveis.length;navEditor.append(a,el('small','Itens '+(paginaEditor*8+1)+'–'+Math.min(visiveis.length,(paginaEditor+1)*8)+' de '+visiveis.length),b);}
    }
    search.addEventListener('input',()=>{paginaEditor=0;filtrar();});selecionadosApenas.onchange=()=>{paginaEditor=0;filtrar();};
    selected.textContent=state.filter(x=>x.check.checked).length+' selecionados';filtrar();
    const prazo=number(20,'1','5','1440');
    const resumo=el('p','Selecione produtos e confira os valores.','pend-total');
    resumo.setAttribute('aria-live','polite');
    temRascunho=()=>state.some(x=>x.check.checked);
    function montarDados(){
      const list=state.filter(x=>x.check.checked);
      const dados=[], valores=[];
      for(const x of list){
        if(!validNumber(x.q)||!validNumber(x.p)||!x.mode.value)throw Error('Confira quantidade, preço e opção de substituição do SKU '+x.item.sku+'.');
        const i={id:x.item.id,qtd:x.q.value,preco:x.p.value};
        const v={id:x.item.id,qtd:i.qtd,preco:i.preco,sugestao:null};
        if(x.mode.value==='com'){
          if(!x.produto||x.produto.sku!==x.sku.value.trim()||!validNumber(x.sQ)||!validNumber(x.sP))throw Error('Confira SKU, quantidade e preço da sugestão de '+x.item.sku+'.');
          Object.assign(i,{sku_sug:x.produto.sku,qtd_sug:x.sQ.value,preco_sug:x.sP.value});
          const alternativas=[{sku:i.sku_sug,qtd:i.qtd_sug,preco:i.preco_sug}];
          for(const a of x.extras){if(!a.produto||a.produto.sku!==a.k.value.trim()||!validNumber(a.aq)||!validNumber(a.ap))throw Error('Confira demais alternativas: '+x.item.sku);alternativas.push({sku:a.produto.sku,qtd:a.aq.value,preco:a.ap.value});}
          const skus=new Set(alternativas.map(a=>a.sku));if(skus.size!==alternativas.length||skus.has(x.item.sku))throw Error('Alternativa duplicada ou igual ao original.');
          i.sugestoes=alternativas;v.sugestoes=alternativas;v.sugestao=alternativas[0];
        }
        dados.push(i);valores.push(v);
      }
      return {dados,valores};
    }
    function atualizarResumo(){
      try{
        const {valores}=montarDados();
        if(!valores.length){resumo.textContent='Selecione produtos e confira os valores.';return;}
        const t=totaisPendencias(valores);
        resumo.textContent=valores.length+' itens · Original em falta: '+money(t.original/100)+' · Referência das primeiras sugestões: '+money(t.substituicoes/100);
      }catch{resumo.textContent='Complete as quantidades, preços e sugestões dos itens selecionados para conferir os valores.';}
    }
    rows.addEventListener('input',atualizarResumo);
    rows.addEventListener('change',atualizarResumo);
    const rodape=el('div',null,'pend-editor-rodape');const prazoOp=el('details',null,'pend-ajuste');prazoOp.append(el('summary','Prazo do link · 20 min (padrão)'),label('Prazo para resposta (minutos)',prazo));
    content.append(rows,navEditor);rodape.append(selected,resumo,prazoOp);content.append(rodape);
    const send=button('Gerar link para envio',()=>run(async()=>{
      const {dados,valores}=montarDados();
      if(!dados.length)throw Error('Selecione pelo menos um produto indisponível.');
      if(!validNumber(prazo))throw Error('Prazo entre 5 e 1440 minutos.');
      if(!confirm('Gerar link para '+dados.length+' item(ns), com prazo de '+prazo.value+' minutos? Confira as sugestões antes de confirmar.'))return;
      const result=await call('criar',{minutos:prazo.value,itens:dados});
      if(!vivo())return;
      if(!result?.codigo)throw Error('Servidor não confirmou a emissão.');
      temRascunho=()=>false;
      await showLink(result,d.pedido);await load();
    }), 'pend-primario');
    rodape.append(send);atualizarResumo();
  }
  async function load(){
    const d=centralRpc?await centralRpc('preparar',{pedido_pk:String(pedidoPk)}):await call('consulta');
    if(!vivo())return;
    if(capturaPendente){const importados=conferirCaptura(capturaPendente,d);const produtos=capturaPendente.skus.length?await call('skus',{skus:capturaPendente.skus}):[];if(!vivo())return;const cat=new Map(produtos.map(x=>[x.sku,x]));capturaPendente=null;render(d,importados,cat);msg('Captura importada para conferência. Nenhum dado gravado.');}
    else{render(d);msg('Consulta concluída.');}
  }
  run(load);
  return {podeNavegar:()=>!busy&&!temRascunho(),atualizarDados:()=>{if(!busy&&descartar())return run(load);}};
}
