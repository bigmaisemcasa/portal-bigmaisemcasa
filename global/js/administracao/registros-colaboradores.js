'use strict';

const portalTiposRegistroReal = [
  ['reuniao', 'Reunião', 'evento'],
  ['alinhamento', 'Alinhamento', 'evento'],
  ['compromisso', 'Compromisso', 'evento'],
  ['demanda', 'Demanda', 'evento'],
  ['treinamento', 'Treinamento', 'evento'],
  ['reconhecimento', 'Reconhecimento', 'evento'],
  ['feedback', 'Feedback', 'privado'],
  ['acompanhamento', 'Acompanhamento', 'privado'],
  ['falta_justificada', 'Falta justificada', 'geral'],
  ['falta_injustificada', 'Falta injustificada', 'geral'],
  ['atraso', 'Atraso', 'geral'],
  ['advertencia_verbal', 'Advertência verbal', 'disciplinar'],
  ['advertencia_escrita', 'Advertência escrita', 'disciplinar'],
  ['suspensao', 'Suspensão', 'disciplinar'],
  ['atestado', 'Atestado', 'atestado'],
  ['ferias', 'Férias', 'descanso'],
  ['folga', 'Folga', 'descanso'],
  ['outro', 'Outro registro', 'geral'],
];
const portalCategoriasRegistroReal = [
  ['evento', 'Eventos e compromissos'],
  ['privado', 'Feedback e acompanhamento'],
  ['geral', 'Ocorrências funcionais e disciplinares'],
  ['atestado', 'Atestados'],
  ['descanso', 'Férias e folgas'],
];
// Agrupamento visual: mantém a categoria interna e a autorização de cada tipo.
function portalCategoriaVisualRegistro(grupo) {
  return grupo === 'disciplinar' ? 'geral' : grupo;
}
function portalCorRegistro(tipo) {
  const grupo = portalTiposRegistroReal.find((x) => x[0] === tipo)?.[2];
  return grupo === 'descanso' ? tipo : grupo || '';
}
function portalTiposRegistroAutorizados(acoes) {
  return portalTiposRegistroReal.filter(
    ([t, , g]) =>
      acoes.includes(portalAcaoRegistroReal(t, false, true)) ||
      (g === 'evento' && acoes.includes('gerenciar_eventos'))
  );
}
// O atalho exige leitura e escrita da categoria correspondente; o servidor valida novamente.
function portalModosRegistroRapido(acoes) {
  const tem = (a) => acoes.includes(a);
  const registro = portalTiposRegistroReal.some(([t, , g]) =>
    g !== 'evento' && tem(portalAcaoRegistroReal(t, false, true)) &&
    tem(portalAcaoRegistroReal(t, false, false))
  );
  return [
    ...(registro ? ['registro'] : []),
    ...(tem('gerenciar_eventos') && tem('consultar_agenda') ? ['evento'] : []),
  ];
}
function portalTiposCadastroRapido(acoes, modo) {
  return portalTiposRegistroAutorizados(acoes).filter(([t, , g]) =>
    modo === 'evento' ? g === 'evento' && acoes.includes('gerenciar_eventos') && acoes.includes('consultar_agenda') :
    modo === 'registro' ? g !== 'evento' && acoes.includes(portalAcaoRegistroReal(t, false, false)) : true
  );
}
const portalFrequenciasRegistroReal = [
  ['unica', 'Não se repete'],
  ['diaria', 'Diariamente'],
  ['semanal', 'Semanalmente'],
  ['quinzenal', 'A cada 15 dias'],
  ['mensal', 'Mensalmente'],
  ['anual', 'Anualmente'],
];
function portalAcaoRegistroReal(tipo, compartilhar, escrita) {
  const grupo = portalTiposRegistroReal.find((x) => x[0] === tipo)?.[2];
  if (!grupo) return null;
  if (grupo === 'disciplinar') return escrita ? 'registrar_advertencias' : 'consultar_advertencias';
  if (grupo === 'atestado') return escrita ? 'registrar_atestados' : 'consultar_atestados';
  if (grupo === 'descanso') return escrita ? 'gerenciar_ferias_folgas' : 'consultar_ferias_folgas';
  if (compartilhar && grupo === 'evento') return escrita ? 'gerenciar_eventos' : 'consultar_agenda';
  return escrita ? 'gerenciar_registros_funcionais' : 'consultar_registros_funcionais';
}
function portalPrepararRegistroReal(campos, dados) {
  const grupo = portalTiposRegistroReal.find((x) => x[0] === campos.tipo)?.[2],
    evento = ['evento', 'privado'].includes(grupo);
  const compartilhar = grupo === 'evento' && campos.compartilhar_agenda === true;
  const data = (v) =>
    typeof v === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;
  const hora = (v) => /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v);
  const inicio = campos.data_inicio,
    fim = campos.data_fim || null,
    obs = String(campos.observacao || '').trim();
  const titulo = evento ? String(campos.titulo || '').trim() : null,
    hi = evento ? campos.hora_inicio || null : null,
    hf = evento ? campos.hora_fim || null : null;
  const freq = compartilhar ? campos.frequencia || 'unica' : 'unica',
    ate = compartilhar && freq !== 'unica' ? campos.repetir_ate || null : null;
  if (
    !grupo ||
    !dados.vigente ||
    !dados.acoes.includes(portalAcaoRegistroReal(campos.tipo, compartilhar, true))
  )
    throw Error('Categoria não autorizada.');
  if (
    !data(inicio) ||
    inicio < dados.inicio_vinculo ||
    (fim && (!data(fim) || fim < inicio)) ||
    obs.length > 500
  )
    throw Error('Confira datas e observação.');
  if (
    evento &&
    (!titulo ||
      titulo.length > 120 ||
      !!hi !== !!hf ||
      (hi && (!hora(hi) || !hora(hf) || ((fim || inicio) === inicio && hf <= hi))))
  )
    throw Error('Confira título e horários.');
  if (
    !portalFrequenciasRegistroReal.some((x) => x[0] === freq) ||
    (ate && (!data(ate) || ate < inicio))
  )
    throw Error('Confira a frequência e o encerramento.');
  if (compartilhar && obs && !dados.acoes.includes('gerenciar_registros_funcionais'))
    throw Error('Observação privada exige permissão de registros funcionais.');
  return {
    tipo: campos.tipo,
    ferias_marcadas: campos.tipo === 'ferias' && campos.ferias_marcadas === true,
    data_inicio: inicio,
    data_fim: fim,
    observacao: obs,
    titulo,
    hora_inicio: hi,
    hora_fim: hf,
    compartilhar_agenda: compartilhar,
    frequencia: freq,
    repetir_ate: ate,
  };
}
function portalValidarRegistrosReais(d, p) {
  const data = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const permitidas = new Set(
    portalTiposRegistroReal.flatMap(([t]) => [
      portalAcaoRegistroReal(t, false, false),
      portalAcaoRegistroReal(t, false, true),
      portalAcaoRegistroReal(t, true, false),
      portalAcaoRegistroReal(t, true, true),
    ])
  );
  if (
    !d ||
    d.pessoa !== p.id ||
    d.loja !== p.loja ||
    !data(d.hoje) ||
    !data(d.inicio_vinculo) ||
    typeof d.vigente !== 'boolean' ||
    !Array.isArray(d.acoes) ||
    d.acoes.some((a) => !permitidas.has(a)) ||
    !Array.isArray(d.registros) ||
    d.registros.length > 200 ||
    d.registros.some(
      (r) =>
        !r ||
        typeof r.id !== 'string' ||
        !data(r.data_inicio) ||
        (r.data_fim !== null && !data(r.data_fim)) ||
        (r.ferias_marcadas !== undefined && typeof r.ferias_marcadas !== 'boolean') ||
        typeof r.compartilhar_agenda !== 'boolean' ||
        !d.acoes.includes(portalAcaoRegistroReal(r.tipo, r.compartilhar_agenda, false)) ||
        (r.compartilhar_agenda &&
          !['evento'].includes(portalTiposRegistroReal.find((x) => x[0] === r.tipo)?.[2])) ||
        !portalFrequenciasRegistroReal.some((x) => x[0] === r.frequencia) ||
        !Number.isFinite(Date.parse(r.criado_em)) ||
        (r.observacao !== null && typeof r.observacao !== 'string') ||
        (r.compartilhar_agenda &&
          !d.acoes.includes('consultar_registros_funcionais') &&
          r.observacao !== null)
    )
  )
    throw Error('Resposta de registros inválida ou não autorizada.');
  return d;
}
function portalIconeRegistro(tipo) {
  const desenhos = {
    editar: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z'],
    excluir: ['M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7M14 10v7'],
    evento: [
      'M8 3v4M16 3v4M3 10h18',
      'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
    ],
    privado: ['M4 4h16v12H9l-5 4Z', 'M8 8h8M8 12h5'],
    geral: ['M9 3h6v4H9Z', 'M9 5H5v16h14V5h-4M8 11h8M8 15h8'],
  };
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
    class: 'col-registro-icone',
  }))
    svg.setAttribute(k, v);
  for (const d of desenhos[tipo] || desenhos.geral) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
function portalPodeAlterarRegistroReal(r, dados) {
  const a = dados?.acoes || [];
  return (
    r?.pode_alterar === true &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(r.revisao || '') &&
    a.includes(portalAcaoRegistroReal(r.tipo, r.compartilhar_agenda, false)) &&
    a.includes(portalAcaoRegistroReal(r.tipo, r.compartilhar_agenda, true))
  );
}

// Relatório exclusivo de férias: somente campos autorizados, sem observações privadas.
function portalValidarRelatorioFerias(d, contexto, pessoa = null) {
  const data = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v));
  const lojas = new Set((contexto?.lojas || []).map(l => l.id));
  if (!d || !data(d.hoje) || !Array.isArray(d.itens) || d.itens.length > 5000 ||
    new Set(d.itens.map(i => i?.id)).size !== d.itens.length || d.itens.some(i =>
      !i || !['id','pessoa','nome','cargo','loja','loja_rotulo'].every(k => typeof i[k] === 'string') ||
      (i.chapa !== null && typeof i.chapa !== 'string') || !lojas.has(i.loja) ||
      (pessoa !== null && i.pessoa !== pessoa) || !data(i.inicio) || !data(i.fim) || i.fim < i.inicio ||
      typeof i.ferias_marcadas !== 'boolean' || !Number.isSafeInteger(i.dias) || i.dias < 1 ||
      i.dias !== (Date.parse(i.fim)-Date.parse(i.inicio))/86400000+1)) throw Error('Relatório de férias inválido ou fora do escopo.');
  return d.itens;
}
function portalImprimirFerias(itens, titulo, detalhe) {
  if (!itens.length) throw Error('Nenhum registro de férias disponível para impressão.');
  const individual = titulo === 'Relatório individual de férias';
  const frame = document.createElement('iframe');
  frame.title = 'Impressão do relatório de férias';
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  document.body.append(frame);
  const remover = () => frame.remove();
  try {
    const w = frame.contentWindow, doc = frame.contentDocument;
    doc.open();
    doc.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de férias</title></head><body></body></html>');
    doc.close();
    const criar = (tag, value, classe) => {
      const n = doc.createElement(tag);
      if (value !== undefined) n.textContent = value;
      if (classe) n.className = classe;
      return n;
    };
    doc.head.append(criar('style', `
      @page { size: A4 ${individual ? 'portrait' : 'landscape'}; margin: 15mm; }
      * { box-sizing: border-box; }
      body { margin: 0; color: #172333; font: 10pt/1.45 Arial, sans-serif; }
      header { border-bottom: 2px solid #b90035; padding-bottom: 12pt; margin-bottom: 16pt; }
      .marca { color: #b90035; font-size: 12pt; font-weight: bold; letter-spacing: .5pt; }
      h1 { margin: 5pt 0; font-size: 20pt; }
      p { margin: 3pt 0; }
      .meta { color: #475569; font-size: 9pt; }
      .resumo { display: flex; gap: 10pt; margin: 14pt 0; break-inside: avoid; }
      .indicador { flex: 1; border: 1px solid #cbd5e1; border-radius: 5pt; padding: 9pt; }
      .indicador strong { display: block; font-size: 17pt; }
      .ficha { margin: 10pt 0; padding: 10pt; border: 1px solid #cbd5e1; border-radius: 5pt; break-inside: avoid; }
      table { width: 100%; border-collapse: collapse; font-size: 9pt; }
      th { background: #edf1f5; text-align: left; color: #172333; }
      th, td { border-bottom: 1px solid #cbd5e1; padding: 7pt 5pt; vertical-align: top; overflow-wrap: anywhere; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; }
      .marcada { color: #166534; font-weight: bold; }
      .pendente { color: #92400e; font-weight: bold; }
      footer { border-top: 1px solid #cbd5e1; margin-top: 18pt; padding-top: 7pt; font-size: 8pt; color: #475569; }
      * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    `));
    const cab = criar('header');
    cab.append(criar('div', 'BIGMAIS EM CASA', 'marca'), criar('h1', titulo),
      criar('p', detalhe, 'meta'), criar('p', 'Emitido em ' + new Date().toLocaleString('pt-BR', {timeZone:'America/Sao_Paulo'}), 'meta'));
    doc.body.append(cab);
    if (individual) {
      const ficha = criar('section', undefined, 'ficha'), i = itens[0];
      ficha.append(criar('strong', i.nome), criar('p', 'Chapa: ' + (i.chapa || '—') + '  |  Cargo atual: ' + (i.cargo || '—')));
      doc.body.append(ficha);
    }
    const resumo = criar('section', undefined, 'resumo');
    const marcadas = itens.filter(i => i.ferias_marcadas).length;
    for (const [rotulo, valor] of [
      ...(individual ? [] : [['Colaboradores', new Set(itens.map(i => i.pessoa)).size]]),
      ['Períodos', itens.length], ['Marcados', marcadas], ['Não marcados', itens.length - marcadas]
    ]) {
      const bloco = criar('div', undefined, 'indicador');
      bloco.append(criar('strong', valor), criar('span', rotulo));
      resumo.append(bloco);
    }
    doc.body.append(resumo);
    const tabela = criar('table'), head = tabela.createTHead().insertRow(), body = tabela.createTBody();
    const dt = v => v.split('-').reverse().join('/');
    for (const nome of [...(individual ? [] : ['Colaborador', 'Chapa', 'Cargo atual']), 'Loja do registro', 'Início', 'Fim', 'Dias', 'Confirmação']) {
      head.append(criar('th', nome));
    }
    for (const i of itens) {
      const tr = body.insertRow();
      for (const v of [...(individual ? [] : [i.nome, i.chapa || '—', i.cargo || '—']), i.loja_rotulo, dt(i.inicio), dt(i.fim), i.dias]) {
        tr.insertCell().textContent = v;
      }
      const estado = tr.insertCell();
      estado.textContent = i.ferias_marcadas ? 'Marcadas' : 'Não marcadas';
      estado.className = i.ferias_marcadas ? 'marcada' : 'pendente';
    }
    doc.body.append(tabela, criar('footer', 'Gestão de colaboradores · Relatório de uso interno'));
    w.addEventListener('afterprint', remover, {once:true});
    w.focus();
    w.print();
  } catch (err) {
    remover();
    throw err;
  }
}

function portalCriarRegistrosReais({
  post,
  sessao,
  contexto,
  podeAcessar,
  ocupado,
  definirOcupado,
  aoSalvarEvento,
}) {
  const $ = (id) => document.getElementById(id),
    dlg = $('colRegistroDialog'),
    form = $('colRegistroForm');
  let pessoa = null,
    dados = null,
    geracao = 0,
    emCurso = false,
    assinatura = '',
    edicao = null,
    modoEvento = false,
    modoCadastroRapido = '',
    host = null,
    slot = null,
    seletorParticipantes = null,
    opcoesParticipantes = [];
  const conteudo = $('colRegistroConteudo'),
    origemConteudo = conteudo.parentElement,
    referencia = conteudo.nextSibling;
  const aberto = () => (host ? host.open && slot && !slot.hidden : dlg.open);
  const escopo = () => JSON.stringify([contexto()?.perfil, contexto()?.acoes, contexto()?.lojas]);
  const podeConsultar = () =>
    podeAcessar() &&
    [
      'consultar_registros_funcionais',
      'consultar_advertencias',
      'consultar_atestados',
      'consultar_ferias_folgas',
      'consultar_agenda',
    ].some((a) => contexto()?.acoes?.includes(a));
  const vigente = (t, g) =>
    sessao() === t && g === geracao && podeConsultar() && assinatura === escopo() && aberto();
  const data = (v) => (v ? v.split('-').reverse().join('/') : '—');
  const categoria = $('colRegistroCategoria'),
    tipo = $('colRegistroTipo'),
    comp = $('colRegistroCompartilhar'),
    freq = $('colRegistroFreq');

  // Regras compartilhadas, com validação final no servidor.
  const regrasDlg = $('colFeriasRegrasDialog'), regrasForm = $('colFeriasRegrasForm'), regrasMsg = $('colFeriasRegrasMsg');
  let regrasSessao = null, regrasEscopo = '', regrasPodeEditar = false, regrasSolicitacao = 0;
  let validacaoChave = '', validacaoGeracao = 0, sugestaoFerias = null;
  const diasSemana = ['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
  const camposRegra = { antes_feriado:'Feriado', antes_repouso:'Descanso', aviso:'Aviso', pagamento:'Pagamento', minimo:'Minimo' };
  const podeRegras = () => podeAcessar() && (contexto()?.acoes || []).some(a=>['consultar_ferias_folgas','gerenciar_ferias_folgas'].includes(a));
  function regrasVigentes(t,g) { return regrasDlg.open && t===sessao() && g===regrasSolicitacao && regrasEscopo===escopo() && podeRegras(); }
  function montarDias(id,selecionados) {
    const wrap=$(id);wrap.replaceChildren();
    diasSemana.forEach((nome,i)=>{
      const label=document.createElement('label'),check=document.createElement('input');
      label.className='acCheck';check.type='checkbox';check.value=String(i+1);check.checked=selecionados.includes(i+1);
      label.append(check,document.createTextNode(' '+nome));wrap.append(label);
    });
  }
  const lerDias=id=>[...$(id).querySelectorAll('input:checked')].map(el=>Number(el.value));
  function preencherRegra(r,hoje) {
    $('colFeriasRegraVigencia').min=hoje;
    $('colFeriasRegraVigencia').value=r.vigencia>hoje?r.vigencia:hoje;
    montarDias('colFeriasRegraDias',r.dias_inicio);montarDias('colFeriasRegraRepousos',r.repouso);
    $('colFeriasRegraJornada').checked=r.usar_jornada;
    for(const [key,id] of Object.entries(camposRegra)) $('colFeriasRegra'+id).value=r[key];
    $('colFeriasRegraEspeciais').value=r.datas_especiais.join('\n');
    $('colFeriasRegraMotivo').value='';
  }
  async function abrirRegras() {
    if(!podeRegras() || ocupado()) return;
    const t=sessao(),g=++regrasSolicitacao;regrasSessao=t;regrasEscopo=escopo();regrasPodeEditar=false;
    $('colFeriasRegrasCampos').disabled=true;$('colFeriasRegraHistorico').replaceChildren();
    regrasMsg.textContent='Consultando regras...';if(!regrasDlg.open)regrasDlg.showModal();
    try {
      const {data:r}=await post('/rest/v1/rpc/bigmais_exp_ferias_regras_listar_v1',{},true);
      if(!regrasVigentes(t,g))return;
      if(!r?.atual||!Array.isArray(r.historico))throw Error('Resposta inválida.');
      regrasPodeEditar=r.editar===true;preencherRegra(r.atual,r.hoje);
      $('colFeriasRegrasCampos').disabled=!regrasPodeEditar;
      for(const item of r.historico) {
        const p=document.createElement('p'),titulo=document.createElement('strong');
        titulo.textContent=(item.vigencia>r.hoje?'Programada: ':'Vigência: ')+data(item.vigencia);
        p.append(titulo,document.createTextNode(' · '+item.motivo+' · '+item.dias_inicio.map(i=>diasSemana[i-1]).join(', ')+' · aviso '+item.aviso+'d · pagamento '+item.pagamento+'d'+(item.autor?' · '+item.autor:'')));
        if(regrasPodeEditar){const b=document.createElement('button');b.type='button';b.className='sec';b.textContent='Usar como base';b.onclick=()=>preencherRegra(item,r.hoje);p.append(' ',b);}
        $('colFeriasRegraHistorico').append(p);
      }
      regrasMsg.textContent=regrasPodeEditar?'Alterações geram uma nova versão das regras.':'Consulta das regras — alteração exclusiva de administradores autorizados.';
    }catch(err){if(regrasVigentes(t,g))regrasMsg.textContent=err.message||'Consulta indisponível.';}
  }
  $('colFeriasRegras').onclick=abrirRegras;
  $('colFeriasRegrasFechar').onclick=()=>regrasDlg.close();
  regrasDlg.addEventListener('close',()=>{regrasSolicitacao++;regrasSessao=null;regrasPodeEditar=false;});
  regrasForm.onsubmit=async ev=>{
    ev.preventDefault();
    if(!regrasPodeEditar||!regrasVigentes(regrasSessao,regrasSolicitacao))return;
    const t=regrasSessao,g=regrasSolicitacao;
    const p={vigencia:$('colFeriasRegraVigencia').value,dias_inicio:lerDias('colFeriasRegraDias'),repouso:lerDias('colFeriasRegraRepousos'),usar_jornada:$('colFeriasRegraJornada').checked,datas_especiais:$('colFeriasRegraEspeciais').value.split(/\s+/).filter(Boolean),motivo:$('colFeriasRegraMotivo').value.trim()};
    for(const [key,id] of Object.entries(camposRegra))p[key]=Number($('colFeriasRegra'+id).value);
    if(!p.dias_inicio.length||!p.repouso.length||p.datas_especiais.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)){regrasMsg.textContent='Confira os dias e as datas especiais.';return;}
    $('colFeriasRegrasCampos').disabled=true;
    try {
      const {data:r}=await post('/rest/v1/rpc/bigmais_exp_ferias_regras_salvar_v1',{p_dados:p},true);
      if(!regrasVigentes(t,g))return;
      if(!r?.id)throw Error('Gravação não confirmada.');
      validacaoChave='';await abrirRegras();
      if(regrasDlg.open&&sessao()===t&&escopo()===regrasEscopo)regrasMsg.textContent='Nova regra registrada com sucesso.';
    }catch(err){if(regrasVigentes(t,g)){regrasMsg.textContent=err.message||'Não foi possível salvar.';$('colFeriasRegrasCampos').disabled=false;}}
  };
  function feriasInalteradas(inicio,fim){return edicao?.tipo==='ferias'&&edicao.data_inicio===inicio&&(edicao.data_fim||'')===(fim||'');}
  async function consultarFerias(inicio,fim){
    const {data:r}=await post('/rest/v1/rpc/bigmais_exp_ferias_validar_v1',{p_pessoa:pessoa.id,p_inicio:inicio,p_fim:fim},true);
    if(typeof r?.valido!=='boolean')throw Error('Validação de férias indisponível.');
    return r;
  }
  function mostrarValidacao(r){
    const el=$('colRegistroFeriasResumo'),b=$('colRegistroFeriasSugestao');
    sugestaoFerias=r.sugestao||null;b.hidden=!sugestaoFerias;
    el.textContent=(r.valido?'Data válida. ':r.motivo+' ')+(r.sugestao?'Próxima data válida: '+data(r.sugestao)+'. ':'')+(r.dias?'Duração: '+r.dias+' dias corridos. Retorno previsto: '+data(r.retorno)+'. Aviso até '+data(r.aviso_ate)+'. Pagamento até '+data(r.pagamento_ate)+'.':'');
    el.style.color=r.valido?'#166534':'#b91c1c';
  }
  async function preverFerias(){
    const wrap=$('colRegistroFeriasValidacao'),el=$('colRegistroFeriasResumo'),b=$('colRegistroFeriasSugestao');
    const ativa=tipo.value==='ferias'&&!!pessoa&&aberto()&&!form.hidden;wrap.hidden=!ativa;
    if(!ativa){validacaoChave='';validacaoGeracao++;return;}
    const inicio=$('colRegistroData').value,fim=$('colRegistroFim').value,t=sessao(),key=JSON.stringify([t,pessoa.id,inicio,fim,edicao?.id,geracao]);
    if(key===validacaoChave)return;
    validacaoChave=key;const g=++validacaoGeracao;b.hidden=true;sugestaoFerias=null;el.style.color='';
    if(feriasInalteradas(inicio,fim)){el.textContent='Período já cadastrado. As datas originais serão preservadas.';return;}
    if(!inicio||!fim){el.textContent='Informe início e término para validar as férias.';return;}
    if(fim<inicio){el.textContent='A data final não pode anteceder o início.';return;}
    el.textContent='Validando regras de férias...';
    try{
      const r=await consultarFerias(inicio,fim);
      if(g===validacaoGeracao&&t===sessao()&&aberto()&&assinatura===escopo()&&podeConsultar())mostrarValidacao(r);
    }catch(err){if(g===validacaoGeracao&&t===sessao()&&aberto()){el.textContent=err.message||'Validação indisponível.';validacaoChave='';}}
  }
  $('colRegistroFeriasSugestao').onclick=()=>{
    if(!sugestaoFerias||tipo.value!=='ferias'||!pessoa||ocupado()||emCurso)return;
    const i=$('colRegistroData'),f=$('colRegistroFim'),delta=Date.parse(f.value)-Date.parse(i.value);
    if(!Number.isFinite(delta)||delta<0)return;
    i.value=sugestaoFerias;f.value=new Date(Date.parse(sugestaoFerias)+delta).toISOString().slice(0,10);preverFerias();
  };

  function limpar() {
    validacaoGeracao++;validacaoChave='';
    seletorParticipantes?.destruir();seletorParticipantes=null;opcoesParticipantes=[];
    geracao++;
    pessoa = null;
    dados = null;
    assinatura = '';
    edicao = null;
    modoEvento = false;
    modoCadastroRapido = '';
    $('colRegistroHistorico').hidden = false;
    $('colRegistroHistoricoTitulo').hidden = false;
    $('colRegistroImprimirFerias').hidden = true;
    $('colRegistroNovo').hidden = true;
    $('colRegistroNovoEvento').hidden = true;
    $('colRegistroFormTitulo').textContent = 'Novo registro';
    $('colRegistroCancelarEdicao').hidden = true;
    $('colRegistroEdicaoAviso').hidden = true;
    if (dlg.open) dlg.close();
    if (host) {
      origemConteudo.insertBefore(conteudo, referencia);
      host = null;
      slot = null;
    }
    $('colRegistroNome').textContent = '';
    $('colRegistroMsg').textContent = '';
    $('colRegistroHistorico').replaceChildren();
    form.reset();
    categoria.replaceChildren();
    tipo.replaceChildren();
    form.hidden = true;
  }
  function sync() {
    if(regrasDlg.open&&(regrasSessao!==sessao()||regrasEscopo!==escopo()||!podeRegras()))regrasDlg.close();
    if (!aberto()) return;
    if (!podeConsultar() || assinatura !== escopo()) {
      limpar();
      return;
    }
    const ocupadoAgora = ocupado() || emCurso;
    const bloqueado = ocupadoAgora || (!dados?.vigente && !edicao);
    for (const el of form.querySelectorAll('input,select,textarea,button')) el.disabled = bloqueado;
    for (const b of $('colRegistroHistorico').querySelectorAll('button'))
      b.disabled = ocupadoAgora || !dados;
    $('colRegistroCancelarEdicao').disabled = ocupadoAgora;
    $('colRegistroNovo').disabled = ocupadoAgora;
    $('colRegistroImprimirFerias').disabled = ocupadoAgora;
    $('colRegistroNovoEvento').disabled = ocupadoAgora;
    $('colRegistroFechar').disabled = emCurso;
    if (!bloqueado) {
      tipo.disabled = !categoria.value;
      atualizarCampos(false);
      if (modoEvento) {
        categoria.disabled = true;
        comp.checked = true;
        comp.disabled = true;
      }
      if (edicao?.agenda_alteracoes > 0)
        for (const el of [
          categoria,
          tipo,
          $('colRegistroData'),
          $('colRegistroFim'),
          comp,
          freq,
          $('colRegistroAte'),
        ])
          el.disabled = true;
    }
  }
  function atualizarCampos(redefinir) {
    if (!dados) return;
    const grupo = portalTiposRegistroReal.find((x) => x[0] === tipo.value)?.[2];
    categoria.dataset.corRegistro = portalCategoriaVisualRegistro(categoria.value);
    tipo.dataset.corRegistro = portalCorRegistro(tipo.value);
    const evento = ['evento', 'privado'].includes(grupo);
    const podeAgenda = grupo === 'evento' && dados.acoes.includes('gerenciar_eventos');
    const podePrivado = dados.acoes.includes('gerenciar_registros_funcionais');
    if (redefinir) comp.checked = podeAgenda;
    if (modoEvento && podeAgenda) comp.checked = true;
    if (!podeAgenda) comp.checked = false;
    if (podeAgenda && !podePrivado) comp.checked = true;
    $('colRegistroEvento').hidden = !evento;
    $('colRegistroParticipantesWrap').hidden = !podeAgenda || !comp.checked || !!edicao;
    $('colRegistroFeriasWrap').hidden = tipo.value !== 'ferias';
    $('colRegistroFeriasMarcadas').disabled = tipo.value !== 'ferias';
    if (tipo.value !== 'ferias') $('colRegistroFeriasMarcadas').checked = false;
    $('colRegistroCompartilharWrap').hidden = !podeAgenda;
    comp.disabled = !podeAgenda || !podePrivado;
    $('colRegistroRecorrencia').hidden = !comp.checked;
    $('colRegistroAteWrap').hidden = !comp.checked || freq.value === 'unica';
    $('colRegistroObsWrap').hidden = comp.checked && !podePrivado;
    $('colRegistroObs').disabled = comp.checked && !podePrivado;
    $('colRegistroTituloEvento').required = evento;
    $('colRegistroAte').min = $('colRegistroData').value;
    preverFerias();
  }
  function montarTipos() {
    tipo.replaceChildren(new Option('Selecione o tipo', ''));
    if (dados)
      for (const [t, n, g] of portalTiposCadastroRapido(dados.acoes, modoCadastroRapido))
        if (portalCategoriaVisualRegistro(g) === categoria.value) tipo.add(new Option(n, t));
    if (tipo.options.length === 2) tipo.selectedIndex = 1;
    tipo.disabled = !categoria.value;
    atualizarCampos(true);
  }
  function montar(d) {
    dados = portalValidarRegistrosReais(d, pessoa);
    seletorParticipantes?.destruir();seletorParticipantes=null;opcoesParticipantes=[];
    edicao = null;
    form.reset();
    $('colRegistroFormTitulo').textContent = 'Novo registro';
    $('colRegistroCancelarEdicao').hidden = true;
    $('colRegistroEdicaoAviso').hidden = true;
    $('colRegistroSalvar').textContent = 'Salvar registro';
    $('colRegistroImprimirFerias').hidden = !!modoCadastroRapido || !dados.acoes.includes('consultar_ferias_folgas');
    const hist = $('colRegistroHistorico');
    hist.replaceChildren();
    for (const r of dados.registros) {
      const box = document.createElement('div');
      box.className = 'painel secao-original-dev';
      const titulo = document.createElement('strong'),
        tipoInfo = portalTiposRegistroReal.find((x) => x[0] === r.tipo);
      titulo.textContent = tipoInfo[1] + (r.titulo ? ' · ' + r.titulo : '');
      titulo.className = 'col-registro-titulo';
      box.dataset.corRegistro = portalCorRegistro(r.tipo);
      titulo.prepend(
        portalIconeRegistro(['evento', 'descanso'].includes(tipoInfo[2]) ? 'evento' : tipoInfo[2])
      );
      box.append(titulo);
      const linha = document.createElement('p');
      linha.className = 'nota';
      linha.textContent =
        data(r.data_inicio) +
        (r.data_fim ? ' a ' + data(r.data_fim) : '') +
        (r.hora_inicio ? ' · ' + r.hora_inicio + ' às ' + r.hora_fim : '') +
        (!r.ciclo_atual ? ' · Vínculo anterior' : '');
      box.append(linha);
      if (r.tipo === 'ferias') {
        const estado = document.createElement('span');
        estado.className = 'col-equipe-badge col-ferias-status';
        estado.dataset.confirmado = String(r.ferias_marcadas === true);
        estado.textContent = r.ferias_marcadas === true ? 'Marcadas' : 'Não marcadas';
        box.append(estado);
      }
      if (r.compartilhar_agenda) {
        const p = document.createElement('p');
        p.className = 'nota';
        p.textContent =
          'Compartilhado · ' +
          portalFrequenciasRegistroReal.find((x) => x[0] === r.frequencia)[1] +
          (r.repetir_ate ? ' até ' + data(r.repetir_ate) : '');
        box.append(p);
      }
      if (r.agenda_alteracoes > 0) {
        const p = document.createElement('p');
        p.className = 'nota';
        p.textContent =
          'Registro original preservado · ' +
          r.agenda_alteracoes +
          ' alteração(ões) na agenda' +
          (r.agenda_cancelada_desde
            ? ' · série cancelada desde ' + data(r.agenda_cancelada_desde)
            : '');
        box.append(p);
      }
      if (r.observacao) {
        const p = document.createElement('p');
        p.textContent = r.observacao;
        box.append(p);
      }
      const criado = document.createElement('p');
      criado.className = 'nota';
      criado.textContent =
        'Registrado em ' +
        new Date(r.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      box.append(criado);
      if (r.alterado_em) {
        const p = document.createElement('p');
        p.className = 'nota';
        p.textContent =
          'Alterado em ' +
          new Date(r.alterado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        box.append(p);
      }
      if (portalPodeAlterarRegistroReal(r, dados)) {
        const acoes = document.createElement('div');
        acoes.className = 'actions';
        const editar = document.createElement('button');
        editar.type = 'button';
        editar.className = 'sec';
        editar.textContent = r.compartilhar_agenda ? 'Editar registro original' : 'Editar';
        editar.prepend(portalIconeRegistro('editar'));
        editar.onclick = () => iniciarEdicao(r);
        const excluir = document.createElement('button');
        excluir.type = 'button';
        excluir.className = 'sec danger';
        excluir.textContent = r.compartilhar_agenda ? 'Excluir registro original' : 'Excluir';
        excluir.prepend(portalIconeRegistro('excluir'));
        excluir.onclick = () => excluirRegistro(r);
        if (r.inicio_edicao) acoes.append(editar);
        acoes.append(excluir);
        box.append(acoes);
      }
      hist.append(box);
    }
    if (!dados.registros.length)
      hist.textContent = 'Nenhum registro disponível para suas permissões.';
    if (dados.registros.length === 200) {
      const p = document.createElement('p');
      p.textContent = 'Exibindo até 200 registros recentes.';
      hist.append(p);
    }
    const permitidos = portalTiposCadastroRapido(dados.acoes, modoCadastroRapido);
    categoria.replaceChildren(new Option('Selecione a categoria', ''));
    for (const [g, n] of portalCategoriasRegistroReal)
      if (permitidos.some((t) => portalCategoriaVisualRegistro(t[2]) === g))
        categoria.add(new Option(n, g));
    if (categoria.options.length === 2) categoria.selectedIndex = 1;
    montarTipos();
    const criar = dados.vigente && permitidos.length > 0;
    $('colRegistroNovo').hidden = !criar || !!modoCadastroRapido;
    $('colRegistroNovoEvento').hidden =
      !criar ||
      !!modoCadastroRapido ||
      !dados.acoes.includes('gerenciar_eventos') ||
      !permitidos.some((x) => x[2] === 'evento');
    form.hidden = !criar || !modoCadastroRapido;
    $('colRegistroData').min = dados.inicio_vinculo;
    $('colRegistroData').value = dados.hoje;
    freq.replaceChildren(...portalFrequenciasRegistroReal.map(([k, n]) => new Option(n, k)));
    atualizarCampos(true);
  }
  function iniciarNovo(cat = '') {
    if (!aberto() || !podeConsultar() || ocupado() || emCurso || !dados?.vigente) return;
    montar(dados);
    cat = portalCategoriaVisualRegistro(cat);
    if (cat && Array.from(categoria.options).some((o) => o.value === cat)) {
      categoria.value = cat;
      montarTipos();
    }
    if (!portalTiposRegistroAutorizados(dados.acoes).length) return;
    form.hidden = false;
    $('colRegistroFormTitulo').textContent = cat === 'evento' ? 'Novo evento' : 'Novo registro';
    $('colRegistroCancelarEdicao').hidden = false;
    $('colRegistroCancelarEdicao').textContent = 'Cancelar';
    $('colRegistroMsg').textContent = '';
    sync();
    form.scrollIntoView({ block: 'start', behavior: 'auto' });
  }
  $('colRegistroImprimirFerias').onclick = async () => {
    if (!aberto() || !podeConsultar() || ocupado() || emCurso || !dados?.acoes.includes('consultar_ferias_folgas')) return;
    const t = sessao(), g = geracao, p = pessoa;
    emCurso = true;
    sync();
    $('colRegistroMsg').textContent = 'Consultando férias...';
    try {
      const { data } = await post('/rest/v1/rpc/bigmais_exp_colaboradores_ferias_relatorio_v1', {p_pessoa:p.id,p_loja:null}, true);
      if (!vigente(t,g) || pessoa !== p) return;
      const itens = portalValidarRelatorioFerias(data, contexto(), p.id);
      if (!itens.length) {
        $('colRegistroMsg').textContent = 'Nenhum registro de férias disponível para impressão.';
        return;
      }
      $('colRegistroMsg').textContent = '';
      portalImprimirFerias(itens, 'Relatório individual de férias', p.nome);
    } catch (err) {
      if (vigente(t,g)) $('colRegistroMsg').textContent = err.message || 'Relatório indisponível.';
    } finally {
      emCurso = false;
      sync();
    }
  };
  $('colRegistroNovo').onclick = () => iniciarNovo();
  $('colRegistroNovoEvento').onclick = () => iniciarNovo('evento');
  function iniciarEdicao(r) {
    if (
      !podeConsultar() ||
      ocupado() ||
      emCurso ||
      !dados?.registros.includes(r) ||
      !portalPodeAlterarRegistroReal(r, dados) ||
      !r.inicio_edicao
    )
      return;
    edicao = r;
    form.hidden = false;
    form.reset();
    $('colRegistroFormTitulo').textContent = r.compartilhar_agenda
      ? 'Editar registro original'
      : 'Editar registro';
    $('colRegistroSalvar').textContent = 'Salvar alterações';
    $('colRegistroCancelarEdicao').hidden = false;
    $('colRegistroCancelarEdicao').textContent = 'Cancelar edição';
    const aviso = $('colRegistroEdicaoAviso');
    aviso.hidden = false;
    aviso.textContent =
      r.agenda_alteracoes > 0
        ? 'Já existem alterações de ocorrências. Tipo, datas e frequência do original ficam protegidos. Para editar uma ocorrência ou a série futura, use Próximos compromissos na ficha ou a Agenda interna.'
        : 'O histórico anterior será preservado. Eventos compartilhados serão atualizados na agenda.';
    categoria.value = portalCategoriaVisualRegistro(
      portalTiposRegistroReal.find((x) => x[0] === r.tipo)[2]
    );
    montarTipos();
    tipo.value = r.tipo;
    atualizarCampos(true);
    $('colRegistroData').min = r.inicio_edicao;
    $('colRegistroData').value = r.data_inicio;
    $('colRegistroFim').value = r.data_fim || '';
    $('colRegistroFeriasMarcadas').checked = r.tipo === 'ferias' && r.ferias_marcadas === true;
    $('colRegistroTituloEvento').value = r.titulo || '';
    $('colRegistroHoraInicio').value = r.hora_inicio || '';
    $('colRegistroHoraFim').value = r.hora_fim || '';
    comp.checked = r.compartilhar_agenda;
    freq.value = r.frequencia;
    $('colRegistroAte').value = r.repetir_ate || '';
    $('colRegistroObs').value = r.observacao || '';
    $('colRegistroMsg').textContent = '';
    sync();
    form.scrollIntoView({ block: 'start', behavior: 'auto' });
  }
  $('colRegistroCancelarEdicao').onclick = () => {
    if (!emCurso && !ocupado() && dados) {
      montar(dados);
      $('colRegistroMsg').textContent = '';
      sync();
      $('colRegistroHistoricoTitulo').scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  };
  async function excluirRegistro(r) {
    if (
      !podeConsultar() ||
      ocupado() ||
      emCurso ||
      !dados?.registros.includes(r) ||
      !portalPodeAlterarRegistroReal(r, dados)
    )
      return;
    const aviso =
      r.compartilhar_agenda && r.frequencia !== 'unica'
        ? 'Excluir o registro e toda a série da agenda, inclusive ocorrências passadas?'
        : 'Excluir este registro?';
    if (!confirm(aviso + ' O histórico de auditoria será preservado.')) return;
    const p = pessoa,
      t = sessao(),
      g = geracao;
    let atualizar = false;
    emCurso = true;
    definirOcupado(true);
    sync();
    $('colRegistroMsg').textContent = 'Excluindo registro...';
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_colaboradores_registro_alterar_v1',
        { p_registro: r.id, p_revisao: r.revisao, p_acao: 'excluir', p_dados: null },
        true
      );
      if (!vigente(t, g)) return;
      if (data?.id !== r.id || data.pessoa !== p.id || data.acao !== 'excluir')
        throw Error('Exclusão não confirmada.');
      atualizar = true;
    } catch (err) {
      if (vigente(t, g)) {
        dados = null;
        edicao = null;
        form.hidden = true;
        $('colRegistroMsg').textContent =
          (err.message || 'Exclusão não confirmada.') +
          ' Feche e reabra antes de tentar novamente.';
      }
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
    if (atualizar && vigente(t, g)) {
      await abrir(p, '', false, slot, host);
      if (sessao() === t && aberto() && dados)
        $('colRegistroMsg').textContent = 'Registro excluído. Histórico preservado.';
    }
  }
  async function abrir(p, categoriaInicial = '', rapido = false, destino = null, janela = null) {
    categoriaInicial = portalCategoriaVisualRegistro(categoriaInicial);
    if (!podeConsultar() || ocupado() || emCurso) return;
    const modo = rapido === true ? 'evento' : rapido === 'registro' ? 'registro' : '';
    const manter = aberto() && pessoa?.id === p.id && host === janela && modoCadastroRapido === modo;
    if (!manter) {
      limpar();
      host = janela;
      slot = destino;
      if (host) slot.append(conteudo);
      else dlg.showModal();
    } else {
      geracao++;
      dados = null;
      edicao = null;
    }
    pessoa = p;
    modoCadastroRapido = modo;
    modoEvento = modo === 'evento';
    assinatura = escopo();
    $('colRegistroNome').textContent = p.nome;
    $('colRegistroHistorico').hidden = !!modoCadastroRapido;
    $('colRegistroHistoricoTitulo').hidden = !!modoCadastroRapido;
    const t = sessao(),
      g = geracao;
    emCurso = true;
    definirOcupado(true);
    $('colRegistroMsg').textContent = 'Consultando registros...';
    try {
      const { data } = await post(
        '/rest/v1/rpc/bigmais_exp_colaboradores_registros_listar_v1',
        { p_pessoa: p.id },
        true
      );
      if (vigente(t, g)) {
        montar(data);
        if(dados.vigente&&dados.acoes.includes('gerenciar_eventos')){
          // A opção é consultada no servidor, na loja do responsável principal.
          const principal=p.id,lojaAtual=dados.loja,instante=geracao,sessaoAtual=sessao();
          post('/rest/v1/rpc/bigmais_exp_agenda_participantes_opcoes_v1',
            {p_pessoa:principal,p_loja:lojaAtual},true)
          .then(({data:lista})=>{
            if(sessao()!==sessaoAtual||geracao!==instante||!aberto()||pessoa?.id!==principal)return;
            if(!Array.isArray(lista))throw Error('Lista de participantes inválida.');
            opcoesParticipantes=lista;
            seletorParticipantes=portalSeletorParticipantes({
              host:$('colRegistroParticipantes'),opcoes:lista,selecionados:[]
            });
          })
          .catch(()=>{if(sessao()===sessaoAtual&&geracao===instante&&aberto())
            $('colRegistroParticipantes').textContent='Não foi possível listar participantes. Tente reabrir o evento.';});
        }
        if (
          categoriaInicial &&
          Array.from(categoria.options).some((o) => o.value === categoriaInicial)
        ) {
          categoria.value = categoriaInicial;
          montarTipos();
        }
        if (modoEvento) {
          $('colRegistroFormTitulo').textContent = 'Novo evento';
          if (!dados.acoes.includes('gerenciar_eventos')) {
            form.hidden = true;
            $('colRegistroMsg').textContent = 'Cadastro de evento não autorizado nesta loja.';
          } else $('colRegistroMsg').textContent = '';
        } else if (modoCadastroRapido === 'registro' && form.hidden) {
          $('colRegistroMsg').textContent = 'Cadastro de registro não autorizado nesta loja ou vínculo não vigente.';
        } else $('colRegistroMsg').textContent = '';
      }
    } catch (err) {
      if (vigente(t, g)) $('colRegistroMsg').textContent = err.message || 'Consulta indisponível.';
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
  }
  categoria.onchange = montarTipos;
  tipo.onchange = () => atualizarCampos(true);
  comp.onchange = () => atualizarCampos(false);
  freq.onchange = () => atualizarCampos(false);
  $('colRegistroData').onchange = () => atualizarCampos(false);
  $('colRegistroFim').onchange = () => preverFerias();
  $('colRegistroFechar').onclick = () => {
    if (!emCurso) limpar();
  };
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!emCurso) limpar();
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (
      !pessoa ||
      !dados ||
      (!dados.vigente && !edicao) ||
      !podeConsultar() ||
      ocupado() ||
      emCurso
    )
      return;
    if (
      edicao &&
      (!dados.registros.includes(edicao) || !portalPodeAlterarRegistroReal(edicao, dados))
    )
      return;
    if (
      modoEvento &&
      (!dados.acoes.includes('gerenciar_eventos') || !comp.checked || categoria.value !== 'evento')
    )
      return;
    if (modoCadastroRapido && !portalTiposCadastroRapido(dados.acoes, modoCadastroRapido).some(([t]) => t === tipo.value)) return;
    let payload;
    try {
      payload = portalPrepararRegistroReal(
        {
          tipo: tipo.value,
          ferias_marcadas: $('colRegistroFeriasMarcadas').checked,
          data_inicio: $('colRegistroData').value,
          data_fim: $('colRegistroFim').value,
          observacao: $('colRegistroObs').disabled ? '' : $('colRegistroObs').value,
          titulo: $('colRegistroTituloEvento').value,
          hora_inicio: $('colRegistroHoraInicio').value,
          hora_fim: $('colRegistroHoraFim').value,
          compartilhar_agenda: comp.checked,
          frequencia: freq.value,
          repetir_ate: $('colRegistroAte').value,
        },
        edicao ? { ...dados, vigente: true, inicio_vinculo: edicao.inicio_edicao } : dados
      );
    } catch (err) {
      $('colRegistroMsg').textContent = err.message;
      return;
    }
    const p = pessoa,
      t = sessao(),
      g = geracao;
    let atualizar = false;
    emCurso = true;
    definirOcupado(true);
    $('colRegistroMsg').textContent = 'Salvando registro...';
    const alvo = edicao;
    try {
      if(payload.tipo==='ferias'&&!feriasInalteradas(payload.data_inicio,payload.data_fim)){
        try {
          const r=await consultarFerias(payload.data_inicio,payload.data_fim);
          if(!vigente(t,g))return;
          mostrarValidacao(r);
          if(!r.valido){$('colRegistroMsg').textContent=r.motivo;return;}
        }catch(err){if(vigente(t,g))$('colRegistroMsg').textContent=err.message||'Não foi possível validar as férias.';return;}
      }
      const participantes=!alvo&&payload.compartilhar_agenda?seletorParticipantes?.obter()||[]:[];
      if(participantes.length>30)throw Error('Selecione até 30 participantes adicionais.');
      const { data } = alvo
        ? await post(
            '/rest/v1/rpc/bigmais_exp_colaboradores_registro_alterar_v1',
            { p_registro: alvo.id, p_revisao: alvo.revisao, p_acao: 'editar', p_dados: payload },
            true
          )
        : participantes.length
          ? await post('/rest/v1/rpc/bigmais_exp_evento_criar_com_participantes_v1',
              {p_pessoa:p.id,p_dados:payload,p_pessoas:participantes},true)
          : await post(
              '/rest/v1/rpc/bigmais_exp_colaboradores_registro_criar_v1',
              { p_pessoa: p.id, p_dados: payload },
              true
            );
      if (!vigente(t, g)) return;
      if (
        data?.pessoa !== p.id ||
        typeof data.id !== 'string' ||
        (alvo && (data.id !== alvo.id || data.acao !== 'editar'))
      )
        throw Error('Gravação não confirmada.');
      atualizar = true;
    } catch (err) {
      if (vigente(t, g)) {
        dados = null;
        edicao = null;
        form.hidden = true;
        $('colRegistroMsg').textContent =
          (err.message || 'Gravação não confirmada.') +
          ' Feche e reabra antes de tentar novamente.';
      }
    } finally {
      emCurso = false;
      definirOcupado(false);
      sync();
    }
    if (atualizar && vigente(t, g)) {
      if (modoCadastroRapido) {
        const modoSalvo = modoCadastroRapido;
        limpar();
        aoSalvarEvento?.(modoSalvo);
      } else {
        aoSalvarEvento?.('registro');
        await abrir(p, '', false, slot, host);
        if (sessao() === t && aberto() && dados)
          $('colRegistroMsg').textContent = alvo
            ? 'Alterações salvas. Histórico preservado.'
            : 'Registro salvo.';
      }
    }
  };
  return { abrir, limpar, sync, podeConsultar };
}
