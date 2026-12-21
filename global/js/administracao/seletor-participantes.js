'use strict';
/**
 * Seletor compacto de participantes para Agenda e Novo Evento.
 * Nada é gravado automaticamente. IDs e permissões são validados no servidor.
 */
function portalSeletorParticipantes({host,opcoes=[],selecionados=[],maximo=30}) {
  const lista=Array.isArray(opcoes)?opcoes.filter(x=>x&&typeof x.id==='string'&&typeof x.nome==='string'):[];
  const selecionado=new Set(selecionados);
  host.replaceChildren();
  host.classList.add('seletor-participantes');
  const topo=document.createElement('div');topo.className='partic-topo';
  const resumo=document.createElement('span');resumo.className='partic-resumo';
  const abrir=document.createElement('button');abrir.className='sec';abrir.type='button';abrir.textContent='Escolher pessoas';abrir.setAttribute('aria-expanded','false');
  topo.append(resumo,abrir);
  const chips=document.createElement('div');chips.className='partic-chips';chips.setAttribute('aria-live','polite');
  const painel=document.createElement('div');painel.className='partic-painel';painel.hidden=true;
  const buscar=document.createElement('input');buscar.type='search';buscar.placeholder='Pesquisar colaborador pelo nome';buscar.setAttribute('aria-label','Filtrar colaboradores disponíveis');buscar.autocomplete='off';
  const cont=document.createElement('div');cont.className='partic-opcoes';
  const dica=document.createElement('p');dica.className='nota';dica.textContent='É possível selecionar até 30 pessoas. O responsável principal não muda.';
  painel.append(buscar,cont,dica);
  host.append(topo,chips,painel);
  const nome=id=>lista.find(x=>x.id===id)?.nome||id;
  function render(){
    const ids=[...selecionado];
    resumo.textContent=ids.length?ids.length+' participante(s) selecionado(s)':'Nenhum participante adicional';
    chips.replaceChildren();
    if(ids.length){
      for(const id of ids.slice(0,4)){
        const tag=document.createElement('span');tag.className='partic-chip';
        tag.textContent=nome(id);chips.append(tag);
      }
      if(ids.length>4){const demais=document.createElement('span');demais.className='partic-chip';demais.textContent='+'+(ids.length-4)+' outras pessoas';chips.append(demais);}
    }
    cont.replaceChildren();
    const termo=buscar.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    const filtrados=lista.filter(x=>x.nome.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(termo));
    for(const item of filtrados.slice(0,80)){
      const label=document.createElement('label');label.className='partic-opcao';
      const check=document.createElement('input');check.type='checkbox';check.value=item.id;check.checked=selecionado.has(item.id);
      check.setAttribute('aria-label','Selecionar '+item.nome);
      check.onchange=()=>{
        if(check.checked&&selecionado.size>=maximo){check.checked=false;return;}
        if(check.checked)selecionado.add(item.id);else selecionado.delete(item.id);
        render();
      };
      const texto=document.createElement('span');texto.textContent=item.nome;
      label.append(check,texto);cont.append(label);
    }
    if(!filtrados.length)cont.textContent='Nenhum colaborador encontrado.';
    else if(filtrados.length>80){const mais=document.createElement('p');mais.className='nota';mais.textContent='Refine a busca para visualizar as demais pessoas.';cont.append(mais);}
  }
  abrir.onclick=()=>{
    painel.hidden=!painel.hidden;abrir.setAttribute('aria-expanded',String(!painel.hidden));
    if(!painel.hidden){render();buscar.focus();}
  };
  buscar.oninput=render;
  render();
  return {obter:()=>[...selecionado],definir:(ids=[])=>{selecionado.clear();ids.forEach(x=>selecionado.add(x));render();},fechar:()=>{painel.hidden=true;abrir.setAttribute('aria-expanded','false');},destruir:()=>{host.replaceChildren();}};
}
