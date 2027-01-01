'use strict';

// Funções compartilhadas sem acesso ao DOM, sessão ou rede.

function portalValidarNumeroFiscal(v) {
  return typeof v === 'string' && /^[0-9]{0,12}$/.test(v);
}

function portalValidarIdEntregador(v) {
  return typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(v);
}

function portalInterpretarValorEstorno(raw) {
  const s = String(raw)
    .trim()
    .replace(/^R\$\s*/, '');
  if (!/^(?:[0-9]{1,9}|[0-9]{1,3}(?:\.[0-9]{3}){1,2}),[0-9]{2}$/.test(s)) {
    throw Error('Informe os valores no formato 100,00 ou 1.234,56.');
  }
  const normalized = s.replace(/\./g, '');
  const cents = Number(normalized.replace(',', ''));
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 99999999999) {
    throw Error('Informe valores positivos dentro do limite permitido.');
  }
  return { cents, text: 'R$ ' + normalized };
}

function portalFormatarTelefone(raw) {
  const s = String(raw ?? '');
  const d = s.replace(/\D/g, '');
  return d.length === 11
    ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
    : d.length === 10
      ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
      : s;
}

function portalNormalizarAbaProducao(m) {
  return ['departamentos', 'designacoes', 'mapas', 'relatorio', 'painel', 'importacao','acougue','pendencias','conferencia-pendencias'].includes(m)
    ? m
    : 'departamentos';
}

function portalFiltrosIguais(a, b, chaves) {
  return !!a && !!b && chaves.every((k) => (a[k] ?? null) === (b[k] ?? null));
}

function portalValidarNumeroEntrega(v, integer = false) {
  return (
    (typeof v === 'number' || (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v))) &&
    Number.isFinite(Number(v)) &&
    Number(v) >= 0 &&
    (!integer || Number.isSafeInteger(Number(v)))
  );
}

function portalValidarQuantidadeItem(v, unidade) {
  return (
    /^\d{1,6}(,\d{3})?$/.test(v) &&
    Number(v.replace(',', '.')) > 0 &&
    (unidade !== 'Un' || !v.includes(','))
  );
}

function portalNormalizarBusca(v) {
  return String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}

function portalValidarCodigoHexadecimal(v) {
  return typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);
}

function portalChaveEntregador(x) {
  return x.id + '|' + x.funcao;
}

function portalRotuloLogin(v) {
  return String(v || '').replace(/@example\.com$/i, '');
}
