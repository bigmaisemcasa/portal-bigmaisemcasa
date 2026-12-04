function portalValidarCPFReal(cpf) {
  const numeros = cpf.replace(/\D/g, "");
  if (numeros.length !== 11 || /^(\d)\1{10}$/.test(numeros)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(numeros.charAt(i), 10) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(numeros.charAt(9), 10)) return false;

  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(numeros.charAt(i), 10) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  return resto === parseInt(numeros.charAt(10), 10);
}

function portalValidarTelefoneReal(telefone) {
  const numeros = telefone.replace(/\D/g, "");
  if (numeros.length < 10 || numeros.length > 11 || /^(\d)\1+$/.test(numeros)) {
    return false;
  }
  if (numeros.startsWith("0")) return false;
  if (numeros.length === 11 && numeros.charAt(2) !== "9") return false;
  if (numeros.length === 10 && numeros.charAt(2) === "9") return false;

  return true;
}

// Mesma verificação de formato anterior à consulta de CEP do portal original.
function portalValidarCEP(cep) {
  const numeros = String(cep).replace(/\D/g, "");
  return numeros.length === 8 && !/^(\d)\1{7}$/.test(numeros);
}
