// Máscaras comuns; cada tela mantém seu comportamento de validação.

function portalMascaraCPF(input, limparValidacao = true) {
  let value = input.value.replace(/\D/g, "").slice(0, 11);
  value = value.replace(/(\d{3})(\d)/, "$1.$2");
  value = value.replace(/(\d{3})(\d)/, "$1.$2");
  value = value.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  input.value = value;
  if (limparValidacao) input.setCustomValidity("");
}

function portalMascaraTelefone(input, limparValidacao = true) {
  let value = input.value.replace(/\D/g, "").slice(0, 11);
  if (value.length > 10) {
    value = value.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  } else if (value.length > 6) {
    value = value.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3");
  } else if (value.length > 2) {
    value = value.replace(/(\d{2})(\d{0,5})/, "($1) $2");
  }
  input.value = value;
  if (limparValidacao) input.setCustomValidity("");
}

function portalMascaraCEP(input, limparValidacao = true) {
  let value = input.value.replace(/\D/g, "").slice(0, 8);
  value = value.replace(/(\d{5})(\d)/, "$1-$2");
  input.value = value;
  if (limparValidacao) input.setCustomValidity("");
}

function portalMascaraMoeda(input, limparValidacao = true) {
  let numeros = input.value.replace(/\D/g, "");
  if (numeros === "") {
    input.value = "";
    return;
  }
  const valorFloat = parseInt(numeros, 10) / 100;
  input.value = valorFloat.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
  if (limparValidacao) input.setCustomValidity("");
}

// Quantidades de devolução: mesma regra do formatarQuantidadeModal original.
// Mantém zeros decimais e evita converter um valor acima do limite em outro valor.
function portalQuantidadeDigitada(texto, unidade) {
  const numeros = String(texto).replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!numeros) return "";
  if (unidade === "Kg") {
    if (numeros.length > 9) return String(texto);
    const d = numeros.padStart(4, "0");
    return d.slice(0, -3) + "," + d.slice(-3);
  }
  return numeros.length <= 6 ? numeros : String(texto);
}

// Exibição original em reais; contrato canônico da API fica sem separadores de milhar.
function portalMoedaDigitada(texto) {
  const numeros = String(texto).replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!numeros) return "";
  if (numeros.length > 11) return String(texto);
  const d = numeros.padStart(3, "0");
  return "R$ " + d.slice(0,-2).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + d.slice(-2);
}
function portalMoedaCanonica(texto) {
  const v = String(texto).trim();
  if (!/^(?:R\$\s*)?(?:\d{1,9}|\d{1,3}(?:\.\d{3}){1,2}),\d{2}$/.test(v)) return null;
  return "R$ " + v.replace(/^R\$\s*/, "").replace(/\./g, "");
}

// Máscara original de CNPJ. Ainda sem gravação de CNPJ no DEV.
function portalMascaraCNPJ(input) {
  let v = String(input.value || "").replace(/\D/g, "").slice(0, 14);
  if (v.length > 12) {
    v = v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2}).*/, "$1.$2.$3/$4-$5");
  } else if (v.length > 8) {
    v = v.replace(/^(\d{2})(\d{3})(\d{3})(\d{1,4}).*/, "$1.$2.$3/$4");
  } else if (v.length > 5) {
    v = v.replace(/^(\d{2})(\d{3})(\d{1,3}).*/, "$1.$2.$3");
  } else if (v.length > 2) {
    v = v.replace(/^(\d{2})(\d{1,3}).*/, "$1.$2");
  }
  input.value = v;
}
