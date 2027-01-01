import {linkWhatsApp,respostaWhatsApp} from './operacao-regras.mjs?v=20270101-operacao';
import { alternativasDe, escolhaDe, unidadeExibicao } from './valores.mjs?v=20270101-compacto';
import { avisoAlternativa, iniciarPrazo, formatarPrazo, montarResposta } from './cliente-regras.mjs?v=20270101-profissional';
const API = 'https://vhjmucuhtgljqskxuhim.supabase.co/rest/v1/rpc/bigmais_pendencias_cliente_v1';
const KEY = 'sb_publishable_VrgM4wlYYBrB48E6fAnHjw_8Qlgmc6d';
const aviso = document.getElementById('aviso');
const host = document.getElementById('conteudo');
const codigo = location.hash.slice(1);
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const dinheiro = n => Number(n).toLocaleString('pt-BR', {style:'currency',currency:'BRL'});
const quantidade = n => Number(n).toLocaleString('pt-BR', {maximumFractionDigits:3});
let pararPrazo=()=>{};
const precoUnitario=s=>dinheiro(s.preco)+' / '+unidadeExibicao(s.unidade);
async function rpc(acao, escolhas = {}) {
  const r = await fetch(API, {
    method:'POST', headers:{apikey:KEY,'Content-Type':'application/json'},
    body:JSON.stringify({p_acao:acao,p_codigo:codigo,p_escolhas:escolhas}),
    cache:'no-store',referrerPolicy:'no-referrer'
  });
  if (!r.ok) throw Error('Falha de comunicação.');
  return r.json();
}
function concluir(jaRespondido=false,temOutra=false,dados={}){
  pararPrazo();host.replaceChildren();
  aviso.textContent=jaRespondido?'Este link já foi respondido.':'Resposta registrada';
  const card=el('section',null,'pend-card pend-conclusao');
  card.append(el('span','✓','pend-sucesso'),el('h2',jaRespondido?'Resposta anterior preservada':'Obrigado pela sua resposta!'),el('p','Nossa equipe dará continuidade ao seu pedido.'));
  if(temOutra)card.append(el('p',avisoAlternativa,'pend-aviso-alternativa'));
  const destino=linkWhatsApp(dados.telefone_setor,respostaWhatsApp(dados.pedido||''));
  if(destino&&dados.pedido){const voltar=el('a','Retornar ao WhatsApp','pend-whats');voltar.href=destino;voltar.rel='noopener noreferrer';card.append(voltar,el('p','A mensagem de confirmação será aberta no WhatsApp.','pend-nota'));}
  else card.append(el('p','O contato de retorno ainda não foi configurado para esta loja.','pend-nota'));
  card.append(el('p','A equipe conferirá as escolhas antes de atualizar seu pedido.','pend-nota'));host.append(card);
}
function render(d,atrasoMs=0){
  if(d.estado==='respondido')return concluir(true,false,d);
  if(d.estado!=='aguardando'||!Array.isArray(d.itens)||!d.itens.length){host.replaceChildren();aviso.textContent='Link indisponível, vencido ou cancelado. Entre em contato com nossa equipe.';return;}
  aviso.textContent='Pedido #'+d.pedido;
  const form=el('form'),campos=el('fieldset'),choices=new Map(),observacoes=new Map(),cards=[];
  let enviando=false,expirado=false,indice=0,buscando=0;
  const topo=el('div',null,'pend-prazo-topo'),tempo=el('strong','--:--','pend-tempo');tempo.setAttribute('role','timer');tempo.setAttribute('aria-label','Tempo restante para responder');
  const tempoBox=el('div',null,'pend-relogio');tempoBox.append(el('span','Tempo restante'),tempo);
  const progresso=el('p','','pend-progresso');progresso.setAttribute('aria-live','polite');
  const barra=el('progress');barra.max=d.itens.length;barra.value=0;barra.setAttribute('aria-label','Produtos respondidos');
  const info=el('div',null,'pend-prazo-info');info.append(progresso,barra);topo.append(info,tempoBox);
  const erro=el('p','','pend-erro');erro.setAttribute('role','alert');erro.hidden=true;
  const revisao=el('section',null,'pend-card pend-revisao');revisao.hidden=true;
  const anterior=el('button','Voltar'),proximo=el('button','Continuar','pend-primario'),enviar=el('button','Confirmar respostas','pend-primario');
  anterior.type=proximo.type='button';enviar.type='submit';
  const nav=el('div',null,'pend-cliente-nav');nav.append(anterior,proximo,enviar);
  const temOutra=()=>[...choices.values()].some(v=>v.startsWith('outro:'));
  function sync(){
    const final=indice===d.itens.length,completos=choices.size===d.itens.length;
    progresso.textContent=final?'Revisão final · '+choices.size+' de '+d.itens.length:'Produto '+(indice+1)+' de '+d.itens.length;
    barra.value=choices.size;
    anterior.disabled=indice===0||enviando||expirado;
    proximo.hidden=final;proximo.textContent=indice===d.itens.length-1?'Revisar respostas':'Continuar';
    proximo.disabled=final||!choices.has(String(d.itens[indice]?.id))||enviando||expirado||buscando>0;
    enviar.hidden=!final;enviar.disabled=!completos||enviando||expirado||buscando>0;
  }
  function montarRevisao(){
    revisao.replaceChildren(el('h2','Confira suas respostas'),el('p',d.itens.length+' produtos respondidos. Revise antes de confirmar.','pend-nota'));
    const listaRevisao=el(d.itens.length>12?'details':'div',null,'pend-revisao-lista');if(d.itens.length>12)listaRevisao.append(el('summary','Ver todos os '+d.itens.length+' produtos'));revisao.append(listaRevisao);
    for(const [j,i] of d.itens.entries()){
      const id=String(i.id),e=choices.get(id),s=escolhaDe(i,e),linha=el('div',null,'pend-revisao-item');
      const descricao=s?s.descricao+' · '+precoUnitario(s):e==='retirar'?'Retirar item pendente':e?.startsWith('outro:')?'Solicitado: '+e.slice(6):'Ainda não respondido';
      const texto=el('div');texto.append(el('strong',i.descricao),el('p',descricao,'pend-nota'));
      const nota=observacoes.get(id)?.trim();if(nota)texto.append(el('p','Observação: '+nota,'pend-nota'));
      const editar=el('button','Editar');editar.type='button';editar.onclick=()=>mostrar(j);linha.append(texto,editar);listaRevisao.append(linha);
    }
    if(temOutra())revisao.append(el('p',avisoAlternativa,'pend-aviso-alternativa'));
  }
  function mostrar(n,scroll=true){
    indice=n;cards.forEach((c,j)=>{c.hidden=j!==n;});revisao.hidden=n!==d.itens.length;
    if(!revisao.hidden)montarRevisao();sync();
    if(scroll){form.scrollIntoView({block:'start'});(cards[n]||revisao).querySelector('h2')?.focus({preventScroll:true});}
  }
  anterior.onclick=()=>{if(indice>0&&!expirado)mostrar(indice-1);};
  proximo.onclick=()=>{if(!expirado&&indice<d.itens.length&&choices.has(String(d.itens[indice].id)))mostrar(indice+1);};
  for(const i of d.itens){
    const card=el('section',null,'pend-card pend-cliente-item'),nome=el('h2',i.descricao);nome.tabIndex=-1;
    card.append(el('p','Produto indisponível','pend-tag'),nome,el('p',quantidade(i.qtd)+' '+unidadeExibicao(i.unidade)+' em falta','pend-original'));
    const id=String(i.id),outroBox=el('div',null,'pend-outro');outroBox.hidden=true;
    const outro=el('textarea');outro.rows=2;outro.maxLength=240;outro.placeholder='Descreva o produto desejado ou deixe uma observação';outro.setAttribute('aria-label','Produto desejado ou observações');
    const busca=el('input');busca.type='search';busca.maxLength=80;busca.placeholder='Ex.: detergente neutro';busca.setAttribute('aria-label','Buscar produto semelhante');
    const buscar=el('button','Buscar');buscar.type='button';
    const resultados=el('div',null,'pend-busca-cliente-resultados'),statusBusca=el('p','','pend-nota');statusBusca.setAttribute('role','status');
    const buscaLinha=el('div',null,'pend-busca-cliente');buscaLinha.append(busca,buscar);
    const selecionado=el('div',null,'pend-selecionado');selecionado.hidden=true;
    let geracao=0,produto=null,modo='',emBusca=false;const cache=new Map();
    function atualizarOutro(){
      const t=outro.value.trim();
      if(modo==='outro'){
        const pedido=produto?('SKU '+produto.sku+' — '+produto.descricao).slice(0,240):t;
        if(pedido.length>=3)choices.set(id,'outro:'+pedido);else choices.delete(id);
        if(produto&&t)observacoes.set(id,t);else observacoes.delete(id);
      }else{if(t)observacoes.set(id,t);else observacoes.delete(id);}
      sync();
    }
    outro.addEventListener('input',atualizarOutro);
    busca.addEventListener('input',()=>{geracao++;resultados.replaceChildren();statusBusca.textContent='';});
    async function consultar(){
      const termo=busca.value.trim();if(termo.length<3){statusBusca.textContent='Digite pelo menos 3 caracteres.';return;}
      if(emBusca||enviando||expirado)return;
      const g=++geracao;emBusca=true;buscar.disabled=true;buscando++;sync();statusBusca.textContent='Buscando…';resultados.replaceChildren();
      try{
        const k=termo.toLowerCase();let r=cache.get(k);
        if(!r){r=await rpc('buscar_produtos',{item_id:id,termo});if(r.estado==='ok'&&cache.size<12)cache.set(k,r);}
        if(g!==geracao||outroBox.hidden||enviando||expirado)return;
        if(r.estado!=='ok'||!Array.isArray(r.produtos)){statusBusca.textContent='Busca indisponível. Descreva sua preferência abaixo.';return;}
        statusBusca.textContent=r.produtos.length?'Escolha um produto semelhante.':'Nenhum resultado. Descreva o produto abaixo.';
        for(const p of r.produtos){
          const bot=el('button',p.descricao,'pend-produto-encontrado');bot.type='button';
          bot.onclick=()=>{
            if(expirado)return;produto=p;selecionado.hidden=false;selecionado.replaceChildren(el('strong',p.descricao));
            const limpar=el('button','Remover');limpar.type='button';limpar.onclick=()=>{produto=null;selecionado.hidden=true;atualizarOutro();};selecionado.append(limpar);
            atualizarOutro();resultados.replaceChildren();statusBusca.textContent='Produto selecionado. Se quiser, acrescente uma observação abaixo.';
          };resultados.append(bot);
        }
      }catch{if(g===geracao)statusBusca.textContent='Não foi possível buscar. Descreva o produto abaixo.';}
      finally{emBusca=false;buscar.disabled=expirado;buscando--;sync();}
    }
    buscar.onclick=consultar;busca.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void consultar();}});
    outroBox.append(el('p','Busque um produto semelhante ao original. Se desejar um produto muito diferente, descreva-o no campo abaixo.','pend-instrucao'),buscaLinha,statusBusca,resultados,selecionado);
    const alternativas=alternativasDe(i);
    card.append(el('h3',alternativas.length?'Como deseja prosseguir?':'Nenhuma sugestão disponível','pend-subtitulo'));
    function opcao(value,t,sub=null,cls=''){
      const label=el('label',null,'pend-opcao '+cls),input=el('input');input.type='radio';input.name='item-'+id;input.value=value;
      const texto=el('span',null,'pend-opcao-texto');texto.append(el('strong',t));if(sub)texto.append(el('small',sub));
      input.addEventListener('change',()=>{
        modo=value;outroBox.hidden=value!=='outro';geracao++;resultados.replaceChildren();
        if(value==='outro'){notaBox.open=true;atualizarOutro();}
        else{choices.set(id,value);atualizarOutro();}
      });label.append(input,texto);card.append(label);
    }
    for(const s of alternativas)opcao(Array.isArray(i.sugestoes)?'alternativa:'+s.sku:'aceitar',s.descricao,precoUnitario(s),'pend-opcao-aceitar');
    opcao('retirar','Retirar o item',null,'pend-opcao-curta');
    opcao('outro','Solicitar outro produto',null,'pend-opcao-curta');
    const notaBox=el('details',null,'pend-observacoes');notaBox.append(el('summary','Observações / outro produto (opcional)'),outro);
    card.append(outroBox,notaBox);campos.append(card);cards.push(card);
  }
  const rodape=el('div',null,'pend-cliente-rodape');rodape.append(nav,el('p','O preço exibido é por unidade de venda ou kg. O valor final será apurado na separação.','pend-nota'));
  form.append(topo,erro,campos,revisao,rodape);host.replaceChildren(form);mostrar(0,false);
  pararPrazo=iniciarPrazo({expiraEm:d.expira_em,agoraServidor:d.agora_servidor||new Date().toISOString(),atrasoMs,
    onTick:s=>{tempo.textContent=formatarPrazo(s);tempoBox.classList.toggle('pend-prazo-urgente',s<=120);},
    onExpire:()=>{expirado=true;campos.disabled=true;revisao.querySelectorAll('button').forEach(b=>b.disabled=true);erro.hidden=false;erro.textContent='O prazo terminou e não será possível realizar as substituições por este link. Entre em contato com nossa equipe.';sync();}
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(enviando || choices.size!==d.itens.length || buscando>0 || expirado || indice!==d.itens.length)return;
    enviando=true;campos.disabled=true;revisao.querySelectorAll('button').forEach(b=>b.disabled=true);erro.hidden=true;sync();
    try{
      const result=await rpc('responder',montarResposta(choices,observacoes));
      if(result.estado==='respondido')concluir(false,temOutra(),result);
      else if(result.estado==='ja_respondido')concluir(true,false,result);
      else{pararPrazo();host.replaceChildren();aviso.textContent='Este link não está mais disponível.';}
    }catch{
      erro.hidden=false;erro.textContent=expirado?'O prazo terminou. Entre em contato com nossa equipe.':'Não foi possível confirmar. Tente novamente.';
      enviando=false;campos.disabled=expirado;revisao.querySelectorAll('button').forEach(b=>b.disabled=expirado);sync();
    }
  });
}
if (!/^[0-9a-f]{32}$/.test(codigo)) aviso.textContent='Link inválido.';
else { const inicio=performance.now();rpc('consulta').then(d=>render(d,performance.now()-inicio)).catch(()=>{
  aviso.textContent='Não foi possível consultar. Confira sua conexão e tente novamente.';
  const b=el('button','Tentar novamente');b.onclick=()=>location.reload();host.append(b);
}); }
// Navegar para outro link na mesma aba nunca reutiliza escolhas ou token anteriores.
window.addEventListener('hashchange',()=>{pararPrazo();location.reload();});
window.addEventListener('pagehide',()=>pararPrazo());
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
