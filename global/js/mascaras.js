// Máscaras comuns; cada tela mantém seu comportamento de validação.

function portalMascaraCPF(input, limparValidacao = true) {
  let value = input.value.replace(/\D/g, '').slice(0, 11);
  value = value.replace(/(\d{3})(\d)/, '$1.$2');
  value = value.replace(/(\d{3})(\d)/, '$1.$2');
  value = value.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  input.value = value;
  if (limparValidacao) input.setCustomValidity('');
}

function portalMascaraTelefone(input, limparValidacao = true) {
  let value = input.value.replace(/\D/g, '').slice(0, 11);
  if (value.length > 10) {
    value = value.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  } else if (value.length > 6) {
    value = value.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
  } else if (value.length > 2) {
    value = value.replace(/(\d{2})(\d{0,5})/, '($1) $2');
  }
  input.value = value;
  if (limparValidacao) input.setCustomValidity('');
}

function portalMascaraCEP(input, limparValidacao = true) {
  let value = input.value.replace(/\D/g, '').slice(0, 8);
  value = value.replace(/(\d{5})(\d)/, '$1-$2');
  input.value = value;
  if (limparValidacao) input.setCustomValidity('');
}

function portalMascaraMoeda(input, limparValidacao = true) {
  let numeros = input.value.replace(/\D/g, '');
  if (numeros === '') {
    input.value = '';
    return;
  }
  const valorFloat = parseInt(numeros, 10) / 100;
  input.value = valorFloat.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
  if (limparValidacao) input.setCustomValidity('');
}

// Quantidades de devolução: mesma regra do formatarQuantidadeModal original.
// Mantém zeros decimais e evita converter um valor acima do limite em outro valor.
function portalQuantidadeDigitada(texto, unidade) {
  const numeros = String(texto)
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '');
  if (!numeros) return '';
  if (unidade === 'Kg') {
    if (numeros.length > 9) return String(texto);
    const d = numeros.padStart(4, '0');
    return d.slice(0, -3) + ',' + d.slice(-3);
  }
  return numeros.length <= 6 ? numeros : String(texto);
}

// Exibição original em reais; contrato canônico da API fica sem separadores de milhar.
function portalMoedaDigitada(texto) {
  const numeros = String(texto)
    .replace(/\D/g, '')
    .replace(/^0+(?=\d)/, '');
  if (!numeros) return '';
  if (numeros.length > 11) return String(texto);
  const d = numeros.padStart(3, '0');
  return 'R$ ' + d.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d.slice(-2);
}
function portalMoedaCanonica(texto) {
  const v = String(texto).trim();
  if (!/^(?:R\$\s*)?(?:\d{1,9}|\d{1,3}(?:\.\d{3}){1,2}),\d{2}$/.test(v)) return null;
  return 'R$ ' + v.replace(/^R\$\s*/, '').replace(/\./g, '');
}

function portalDocumentoChave(v) {
  return String(v ?? '')
    .toUpperCase()
    .replace(/[.\/\s-]/g, '');
}
function portalTipoDocumento(v) {
  return portalDocumentoChave(v).length > 11 || /[A-Z]/.test(portalDocumentoChave(v))
    ? 'CNPJ'
    : 'CPF';
}
function portalFormatarDocumento(v) {
  const t = portalDocumentoChave(v);
  if (/^\d{11}$/.test(t)) return t.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  if (/^[A-Z0-9]{12}\d{2}$/.test(t))
    return t.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');
  return String(v ?? '');
}
function portalValidarCNPJReal(v) {
  const t = portalDocumentoChave(v);
  if (!/^[A-Z0-9]{12}\d{2}$/.test(t) || /^(.)\1{13}$/.test(t)) return false;
  for (let n = 12; n <= 13; n++) {
    let s = 0,
      p = 2;
    for (let i = n - 1; i >= 0; i--) {
      s += (t.charCodeAt(i) - 48) * p;
      p = p === 9 ? 2 : p + 1;
    }
    const m = s % 11;
    if (Number(t[n]) !== (m < 2 ? 0 : 11 - m)) return false;
  }
  return true;
}
// CNPJ numérico ou alfanumérico; os dois últimos caracteres são dígitos verificadores.
function portalMascaraCNPJ(input) {
  let t = String(input.value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (t.length > 14) {
    input.setCustomValidity('CNPJ acima do limite de 14 caracteres.');
    return;
  }
  input.value =
    t.slice(0, 2) +
    (t.length > 2 ? '.' + t.slice(2, 5) : '') +
    (t.length > 5 ? '.' + t.slice(5, 8) : '') +
    (t.length > 8 ? '/' + t.slice(8, 12) : '') +
    (t.length > 12 ? '-' + t.slice(12) : '');
  input.setCustomValidity('');
}
// Captura antes do maxlength nativo: texto copiado com rótulos não perde os dígitos finais.
function portalCampoNumerico(el) {
  if (!el || el.tagName !== 'INPUT' || el.readOnly || el.disabled) return false;
  if (el.id === 'busca-codigo') return document.getElementById('busca-tipo')?.value === 'EAN';
  return el.dataset.digitos === 'true' || ['numeric', 'tel', 'decimal'].includes(el.inputMode);
}
function portalLimparDigitos(v) {
  return String(v ?? '').replace(/[^0-9]/g, '');
}
if (typeof document !== 'undefined') {
  document.addEventListener(
    'paste',
    (e) => {
      const el = e.target;
      if (!e.clipboardData || !el || el.tagName !== 'INPUT' || el.disabled || el.readOnly) return;
      const raw = e.clipboardData.getData('text/plain');
      if (el.dataset.documento === 'cnpj') {
        e.preventDefault();
        const t = portalDocumentoChave(raw.trim().replace(/^CNPJ\s*[:#=-]?\s*/i, ''));
        if (!/^[A-Z0-9]{12}\d{2}$/.test(t)) {
          el.setCustomValidity('Cole um CNPJ completo, com 14 caracteres.');
          el.reportValidity();
          return;
        }
        el.value = t;
        portalMascaraCNPJ(el);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      const codigoLivre =
        ['sim-chapa', 'cad-chapa', 'busca-codigo'].includes(el.id) && !portalCampoNumerico(el);
      if (codigoLivre) {
        const t = raw
          .trim()
          .replace(/^(?:chapa|matr[ií]cula|sku|c[oó]digo)\s*[:#=-]?\s+/i, '')
          .replace(/^(?:chapa|matr[ií]cula|sku|c[oó]digo)\s*[:#=]\s*/i, '');
        // Um código alfanumérico real é mantido; texto com rótulo e apenas um grupo numérico é limpo.
        const v = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(t)
          ? t
          : (t.match(/\d+/g) || []).length === 1
            ? portalLimparDigitos(t)
            : null;
        if (v === null) {
          e.preventDefault();
          el.setCustomValidity('Cole somente um código ou uma chapa.');
          el.reportValidity();
          return;
        }
        e.preventDefault();
        const a = el.selectionStart ?? 0,
          b = el.selectionEnd ?? el.value.length,
          next = el.value.slice(0, a) + v + el.value.slice(b);
        if (el.maxLength > 0 && next.length > el.maxLength) {
          el.setCustomValidity('Código copiado acima do limite.');
          el.reportValidity();
          return;
        }
        el.value = next;
        el.setCustomValidity('');
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      if (!portalCampoNumerico(el)) return;
      let digits = portalLimparDigitos(raw);
      if (
        el.inputMode === 'tel' &&
        (digits.length === 12 || digits.length === 13) &&
        digits.startsWith('55')
      )
        digits = digits.slice(2);
      // Não interpretar 1,5 ou -2 como 15 ou 2 no lançamento inteiro.
      if (
        el.dataset.digitos === 'true' &&
        el.id === 'quantidade' &&
        /[-+]|\d[.,]\d/.test(raw.trim())
      ) {
        e.preventDefault();
        el.setCustomValidity('Informe uma quantidade inteira positiva, sem sinais ou separadores.');
        el.reportValidity();
        return;
      }
      e.preventDefault();
      if (!digits) return;
      const start = el.selectionStart ?? 0,
        end = el.selectionEnd ?? el.value.length;
      const before = portalLimparDigitos(el.value.slice(0, start)),
        after = portalLimparDigitos(el.value.slice(end));
      const max = Number(
        el.dataset.maxDigitos ||
          {
            'cliente-cpf': 11,
            'cad-cpf': 11,
            'cliente-telefone': 11,
            'cad-telefone': 11,
            'end-cep': 8,
            'valor-pedido': 11,
            'valor-dev': 11,
            'cad-tarifa': 11,
          }[el.id] ||
          (el.maxLength > 0 ? el.maxLength : 0)
      );
      const next = before + digits + after;
      // Não truncar um identificador longo em outro válido, nem alterar o valor anterior.
      if (max && next.length > max) {
        el.setCustomValidity(
          'O texto copiado contém mais dígitos do que o permitido. Confira e cole somente o valor correspondente.'
        );
        el.reportValidity();
        return;
      }
      el.value = next;
      el.setCustomValidity('');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    true
  );
  document.addEventListener(
    'input',
    (e) => {
      const el = e.target;
      if (['sim-chapa', 'cad-chapa', 'busca-codigo'].includes(el?.id)) el.setCustomValidity('');
      if (!portalCampoNumerico(el)) return;
      el.setCustomValidity('');
      // Campos com máscara mantêm seus formatadores próprios, executados em seguida.
      if (
        el.dataset.digitos === 'true' ||
        el.id === 'busca-codigo' ||
        ['pedido', 'nf-pedido', 'nf-dev', 'seq-cli'].includes(el.id)
      ) {
        const v = portalLimparDigitos(el.value);
        if (v !== el.value) el.value = v;
      }
    },
    true
  );
}
