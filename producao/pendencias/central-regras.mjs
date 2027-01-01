// SKU exato, sem adivinhar correspondências. Códigos curtos/ambíguos exigem seleção manual.
export function localizarSkusNoTexto(texto,itens) {
  const tokens=new Set((String(texto||'').slice(0,50000).match(/[\p{L}\p{N}._-]+/gu)||[]).map(s=>s.toUpperCase()));
  const porSku=new Map();
  for(const i of itens){
    const sku=String(i.sku||'').trim().toUpperCase();
    if(sku.length<4||!tokens.has(sku))continue;
    if(!porSku.has(sku))porSku.set(sku,[]);
    porSku.get(sku).push(i);
  }
  const encontrados=[], ambiguos=[];
  for(const [sku,lista] of porSku) {
    if(lista.length===1)encontrados.push(String(lista[0].id));
    else ambiguos.push(sku);
  }
  return {encontrados,ambiguos};
}
export function dataBrasilia(agora=new Date()) {
  const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(agora);
  const campo=k=>partes.find(p=>p.type===k)?.value;
  return [campo('year'),campo('month'),campo('day')].join('-');
}
