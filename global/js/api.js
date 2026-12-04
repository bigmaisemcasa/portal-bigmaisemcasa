// Transporte compartilhado do Apps Script. Não repete operações de escrita.
async function portalApiGet(consulta) {
  const separador = URL_API_PLANILHA.includes("?") ? "&" : "?";
  const url = `${URL_API_PLANILHA}${separador}${consulta}&t=${Date.now()}`;
  const resp = await portalFetchApi(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return await resp.json();
}

async function portalApiPost(dados) {
  const resp = await portalFetchApi(URL_API_PLANILHA, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(dados),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return await resp.json();
}
