'use strict';
// Shared operational helpers. No new server privileges; test communications require an explicit test destination.
let impressaoDev8 = null,
  pdfArquivoDev8 = null;
const whatsCtxDev8 = { com: null, pdf: null },
  cepCtxDev8 = {};
const el8 = (id) => document.getElementById(id);
function limparImpressaoDev8(reabrir = false) {
  const c = impressaoDev8;
  impressaoDev8 = null;
  const root = el8('print53');
  root.replaceChildren();
  root.hidden = true;
  root.classList.remove('print53Canhoto');
  document.body.classList.remove('print53Ativo');
  if (reabrir && c && c.ctx === doc53Ctx && c.t === token && token && !el8('doc53').open)
    el8('doc53').showModal();
}
function imprimirDocDev8() {
  if (
    busy ||
    !token ||
    !doc53Ctx ||
    el8('doc53Imprimir').hidden ||
    !el8('doc53Conteudo').children.length
  )
    return;
  const root = el8('print53');
  impressaoDev8 = { ctx: doc53Ctx, t: token };
  root.replaceChildren(...Array.from(el8('doc53Conteudo').children, (x) => x.cloneNode(true)));
  root.classList.toggle('print53Canhoto', !!root.querySelector('.canhoto-folha-dev'));
  root.hidden = false;
  document.body.classList.add('print53Ativo');
  el8('doc53').close();
  try {
    window.print();
  } catch (e) {
    limparImpressaoDev8(true);
    el8('doc53Msg').textContent = 'Não foi possível abrir a impressão. Tente novamente.';
  }
}
window.addEventListener('afterprint', () => {
  if (impressaoDev8) limparImpressaoDev8(true);
});
window.addEventListener('beforeprint', () => {
  if (impressaoDev8 && (impressaoDev8.ctx !== doc53Ctx || impressaoDev8.t !== token || !token))
    limparImpressaoDev8(false);
});
function syncPdfDev8() {
  const form = el8('pdfForm'),
    save = el8('pdfSalvar');
  save.hidden = form.hidden;
  save.disabled =
    busy || !pdfRevision || !el8('pdfAceiteDev8').checked || !el8('pdfArquivo').files.length;
  el8('pdfFechar').textContent = form.hidden ? 'Fechar' : 'Cancelar';
}
function whatsNumeroDev8(raw) {
  const s = String(raw ?? '').trim();
  if (!/^[+0-9() .-]+$/.test(s)) return null;
  let n = s.replace(/\D/g, '');
  if ((n.length === 12 || n.length === 13) && n.startsWith('55')) n = n.slice(2);
  return portalValidarTelefoneReal(n) && /^[1-9][0-9](?:[2-5][0-9]{7}|9[0-9]{8})$/.test(n)
    ? n
    : null;
}
function limparWhatsDev8(kind) {
  whatsCtxDev8[kind] = null;
  el8(kind + 'WhatsDev8').hidden = true;
  el8(kind + 'WhatsNumeroDev8').value = '';
  el8(kind + 'WhatsNumeroDev8').readOnly = false;
  el8(kind + 'WhatsNumeroDev8').setCustomValidity('');
  el8(kind + 'WhatsAceiteDev8').checked = false;
  el8(kind + 'WhatsStatusDev8').textContent = '';
  el8(kind + 'WhatsAbrirDev8').hidden = kind === 'com';
}
function prepararWhatsDev8(kind, o, t) {
  limparWhatsDev8(kind);
  whatsCtxDev8[kind] = { o, t };
  const sec = el8(kind + 'WhatsDev8'),
    input = el8(kind + 'WhatsNumeroDev8'),
    abrir = el8(kind + 'WhatsAbrirDev8'),
    producao = !portalComunicacaoEmEnsaio();
  sec.hidden = false;
  abrir.hidden = false;
  abrir.disabled = false;
  const tel = producao || kind === 'com' ? whatsNumeroDev8(o.cliente?.telefone) : null;
  if (kind === 'com') {
    sec.hidden = true;
    input.readOnly = true;
    input.value = tel ? portalFormatarTelefone(tel) : '';
    abrir.disabled = !tel;
    if (!tel) el8('comDev4Msg').textContent = 'Telefone cadastrado ausente ou inválido.';
    return;
  }
  input.readOnly = producao;
  input.value = tel ? portalFormatarTelefone(tel) : '';
  sec.querySelector('p.nota').textContent = producao
    ? 'Telefone obtido do cadastro desta solicitação. Confira antes de abrir o WhatsApp.'
    : 'Para testar, informe um número próprio ou autorizado. O telefone do cadastro não será utilizado para testes.';
  sec.querySelector('label[for="' + kind + 'WhatsNumeroDev8"]').textContent = producao
    ? 'Telefone do cliente (com DDD)'
    : 'Telefone de teste (com DDD) *';
  el8(kind + 'WhatsAceiteDev8').nextElementSibling.textContent = producao
    ? 'Confirmo que conferi o telefone do cliente.'
    : 'Confirmo que o número é autorizado para receber mensagens de teste.';
  if (producao && !tel) {
    abrir.disabled = true;
    el8(kind + 'WhatsStatusDev8').textContent =
      'Telefone cadastrado ausente ou inválido. Confira os dados da solicitação.';
  }
  if (kind === 'pdf') {
    const can =
      pdfArquivoDev8 &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [pdfArquivoDev8] });
    el8('pdfWhatsShareDev8').hidden = !can || (producao && !tel);
  }
}
function whatsDadosDev8(kind) {
  const c = whatsCtxDev8[kind],
    n = el8(kind + 'WhatsNumeroDev8'),
    msg = el8(kind + 'WhatsStatusDev8');
  if (
    !c ||
    !token ||
    busy ||
    c.t !== token ||
    !(kind === 'pdf' ? el8('pdfDialog') : el8('comDev4')).open ||
    !podeLoja('consultar', c.o.loja)
  )
    return null;
  if (kind === 'com') {
    const telefone = whatsNumeroDev8(c.o.cliente?.telefone);
    if (!telefone) {
      el8('comDev4Msg').textContent = 'Telefone cadastrado ausente ou inválido.';
      return null;
    }
    const texto = el8('comDev4Texto').value;
    return texto ? { telefone, texto } : null;
  }
  const producao = !portalComunicacaoEmEnsaio(),
    telefone = whatsNumeroDev8(producao ? c.o.cliente?.telefone : n.value);
  if (!telefone) {
    if (!producao) {
      n.setCustomValidity('Informe um telefone brasileiro válido com DDD.');
      n.reportValidity();
    }
    msg.textContent = producao
      ? 'Telefone cadastrado ausente ou inválido. Confira os dados da solicitação.'
      : 'Informe um número de teste válido.';
    return null;
  }
  if (!el8(kind + 'WhatsAceiteDev8').checked) {
    msg.textContent = producao
      ? 'Confirme que conferiu o telefone do cliente.'
      : 'Confirme que o número é autorizado para o teste.';
    return null;
  }
  const texto = el8(kind === 'pdf' ? 'pdfTexto' : 'comDev4Texto').value;
  if (!texto) return null;
  return { telefone, texto };
}
function abrirWhatsDev8(kind) {
  const d = whatsDadosDev8(kind);
  if (!d) return;
  if (
    kind === 'com' &&
    portalComunicacaoEmEnsaio() &&
    !confirm(
      'Ambiente de teste. Abrir WhatsApp para ' +
        portalFormatarTelefone(d.telefone) +
        '? Use somente destinatário autorizado.'
    )
  )
    return;
  const a = document.createElement('a');
  a.href = 'https://wa.me/55' + d.telefone + '?text=' + encodeURIComponent(d.texto);
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.append(a);
  a.click();
  a.remove();
  el8(kind === 'com' ? 'comDev4Msg' : kind + 'WhatsStatusDev8').textContent =
    kind === 'pdf'
      ? 'Conversa solicitada. Baixe e anexe o PDF manualmente se não usar o compartilhamento. Nenhuma mensagem foi enviada pelo portal.'
      : 'Conversa solicitada. Confira a mensagem no WhatsApp antes de enviar.';
}
async function compartilharPdfDev8() {
  const d = whatsDadosDev8('pdf');
  if (!d || !pdfArquivoDev8) return;
  const payload = { files: [pdfArquivoDev8], text: d.texto };
  const msg = el8('pdfWhatsStatusDev8');
  try {
    if (!navigator.canShare?.(payload)) throw Error('indisponível');
    if (
      !confirm(
        'Escolha o WhatsApp e confira o destinatário ' +
          (portalComunicacaoEmEnsaio() ? 'de teste ' : 'do cliente ') +
          portalFormatarTelefone(d.telefone) +
          ' antes de enviar. Continuar?'
      )
    )
      return;
    await navigator.share(payload);
    msg.textContent = 'Compartilhamento solicitado. Confira o envio no aplicativo.';
  } catch (e) {
    msg.textContent =
      e.name === 'AbortError'
        ? 'Compartilhamento cancelado.'
        : 'Compartilhamento de arquivo indisponível. Baixe o PDF e anexe-o à conversa manualmente.';
  }
}
function ufDev8(v) {
  return /^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/.test(
    v
  );
}
function cepEstadoDev8(prefix) {
  return (cepCtxDev8[prefix] ??= {
    versao: 0,
    controller: null,
    timer: null,
    pendente: false,
    consultado: '',
    invalido: '',
  });
}
function cancelarCepDev8(prefix) {
  const st = cepEstadoDev8(prefix);
  st.versao++;
  st.controller?.abort();
  clearTimeout(st.timer);
  st.controller = null;
  st.timer = null;
  st.pendente = false;
  st.consultado = '';
  st.invalido = '';
  el8(prefix + 'cepRetornoDev8').textContent = '';
  el8(prefix + 'end_cep').setCustomValidity('');
  el8(prefix + 'cepBuscarDev8').disabled = false;
}
function cepVisivelDev8(prefix) {
  return !!token && el8(prefix + 'nova').open && !el8(prefix + 'entregueLoja').checked;
}
async function buscarCepDev8(prefix, forcar = false) {
  const input = el8(prefix + 'end_cep'),
    st = cepEstadoDev8(prefix),
    ret = el8(prefix + 'cepRetornoDev8'),
    btn = el8(prefix + 'cepBuscarDev8');
  if (busy || !cepVisivelDev8(prefix)) return;
  const cep = input.value.replace(/\D/g, '');
  if (!portalValidarCEP(cep)) {
    input.setCustomValidity('Informe um CEP válido com oito dígitos.');
    if (forcar) input.reportValidity();
    return;
  }
  if (st.pendente || (!forcar && st.consultado === cep)) return;
  cancelarCepDev8(prefix);
  const versao = st.versao,
    t = token,
    controller = new AbortController();
  st.controller = controller;
  st.pendente = true;
  btn.disabled = true;
  ret.textContent = 'Consultando CEP…';
  const campos = { rua: 'logradouro', bairro: 'bairro', cidade: 'localidade', estado: 'uf' };
  const inicio = Object.fromEntries(
    Object.keys(campos).map((k) => [k, el8(prefix + 'end_' + k).value])
  );
  const timer = setTimeout(() => controller.abort(), 7000);
  const vigente = () =>
    versao === st.versao &&
    t === token &&
    cepVisivelDev8(prefix) &&
    input.value.replace(/\D/g, '') === cep;
  try {
    const r = await fetch('https://viacep.com.br/ws/' + cep + '/json/', {
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    });
    if (!r.ok) throw Error('consulta');
    const d = await r.json();
    if (!vigente()) return;
    if (d.erro === true || d.erro === 'true') {
      st.invalido = cep;
      input.setCustomValidity('CEP não encontrado. Confira o número.');
      ret.textContent = 'CEP não encontrado. Confira o número.';
      return;
    }
    if (String(d.cep || '').replace(/\D/g, '') !== cep || !ufDev8(d.uf) || !d.localidade)
      throw Error('resposta');
    for (const [k, v] of Object.entries(campos)) {
      const field = el8(prefix + 'end_' + k);
      if (typeof d[v] === 'string' && field.value === inicio[k]) {
        field.value = d[v];
        field.setCustomValidity('');
      }
    }
    st.consultado = cep;
    ret.textContent =
      d.logradouro && d.bairro
        ? 'Endereço localizado. Complete o número e confira os dados.'
        : 'CEP localizado. Complete rua, bairro e número.';
  } catch (e) {
    if (vigente()) {
      input.setCustomValidity('');
      ret.textContent =
        'Consulta indisponível. Confira o CEP e preencha o endereço manualmente ou tente novamente.';
    }
  } finally {
    clearTimeout(timer);
    if (st.versao === versao) {
      st.pendente = false;
      st.controller = null;
      btn.disabled = false;
    }
  }
}
function validarCepDev8(prefix) {
  const st = cepEstadoDev8(prefix),
    cep = el8(prefix + 'end_cep'),
    uf = el8(prefix + 'end_estado');
  // A consulta externa é auxiliar: não pode impedir o salvamento de um endereço já preenchido.
  // Interrompê-la também evita que o retorno assíncrono sobrescreva campos após a validação.
  if (st.pendente) cancelarCepDev8(prefix);
  if (!portalValidarCEP(cep.value) || st.invalido === cep.value.replace(/\D/g, ''))
    throw Error('Informe um CEP válido e encontrado.');
  uf.value = uf.value.trim().toUpperCase();
  if (!ufDev8(uf.value)) throw Error('Informe uma UF válida (duas letras).');
}
function validarClienteDev8(d, prefix) {
  const cpf = d.cliente.cpf,
    tel = d.cliente.telefone;
  const docOk = cpf.length === 11 ? portalValidarCPFReal(cpf) : portalValidarCNPJReal(cpf);
  const docDemo = /^0{11}$|^0{14}$/.test(cpf),
    telDemo = /^0{10,11}$/.test(tel);
  if (!docOk && !docDemo) throw Error('Confira o CPF/CNPJ e seus dígitos verificadores.');
  if (!portalValidarTelefoneReal(tel) && !telDemo)
    throw Error('Informe um telefone válido com DDD ou o telefone fictício de zeros.');
}
function iniciarOperacionalDev8() {
  for (const prefix of ['', 'ed_']) {
    const input = el8(prefix + 'end_cep'),
      st = cepEstadoDev8(prefix),
      dlg = el8(prefix + 'nova');
    input.addEventListener('input', () => {
      cancelarCepDev8(prefix);
      for (const k of ['rua', 'numero', 'bairro', 'cidade', 'estado', 'complemento']) {
        const f = el8(prefix + 'end_' + k);
        f.value = '';
        f.setCustomValidity('');
      }
      if (portalValidarCEP(input.value) && cepVisivelDev8(prefix))
        st.timer = setTimeout(() => buscarCepDev8(prefix), 350);
    });
    input.addEventListener('blur', () => {
      if (portalValidarCEP(input.value)) buscarCepDev8(prefix);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        buscarCepDev8(prefix, true);
      }
    });
    el8(prefix + 'cepBuscarDev8').onclick = () => buscarCepDev8(prefix, true);
    el8(prefix + 'entregueLoja').addEventListener('change', () => {
      if (el8(prefix + 'entregueLoja').checked) cancelarCepDev8(prefix);
    });
    dlg.addEventListener('close', () => cancelarCepDev8(prefix));
    el8(prefix + 'novaForm').addEventListener('reset', () => cancelarCepDev8(prefix));
  }
  for (const kind of ['com', 'pdf']) {
    el8(kind + 'WhatsNumeroDev8').addEventListener('input', (e) => portalMascaraTelefone(e.target));
    el8(kind + 'WhatsAbrirDev8').onclick = () => abrirWhatsDev8(kind);
  }
  el8('pdfWhatsShareDev8').onclick = compartilharPdfDev8;
  el8('pdfAceiteDev8').onchange = syncPdfDev8;
  el8('pdfArquivo').onchange = syncPdfDev8;
  syncPdfDev8();
}
