function portalFormatarMoedaBR(valor) {
  const numero = Number(valor) || 0;
  return numero.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function portalObterHojeISO() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function portalConverterMoedaParaFloat(textoMoeda) {
  if (!textoMoeda) return 0;
  return (
    parseFloat(textoMoeda.replace(/[R$\s.]/g, "").replace(",", ".")) || 0
  );
}
