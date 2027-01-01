// Validação local; as RPCs existentes continuam autorizando consulta e emissão.
const code=v=>String(v??'').trim();
const skuOk=s=>/^[0-9A-Za-z._-]{1,40}$/.test(s);
const n=(v,min,max,p)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max&&Math.abs(v*10**p-Math.round(v*10**p))<1e-6;
export function unidadeComercial(v){const u=code(v).toUpperCase();return ['UN','UNIDADE','UNIDADES'].includes(u)?'UN':['KG','PESO','QUILO','QUILOGRAMA'].includes(u)?'KG':u;}
export function lerCapturaBackoffice(texto){
 if(typeof texto!=='string'||texto.length>500000)throw Error('Arquivo inválido ou grande demais.');
 let d;try{d=JSON.parse(texto);}catch{throw Error('JSON inválido. Copie novamente pela extensão.');}
 if(d?.schema!=='bigmais-pendencias-backoffice-v1'||d.origem!=='backoffice'||d.filtro_pendencias!==true)throw Error('Use a extensão v0.3 com Exibir Pendências marcado.');
 const pedido=code(d.pedido),loja=code(d.loja);
 if(!/^\d{3,20}$/.test(pedido)||!/^\d{1,3}$/.test(loja)||!['conferida_pelo_operador','parcial'].includes(d.completude)||!Number.isFinite(Date.parse(d.capturado_em)))throw Error('Pedido, loja ou conferência inválidos.');
 if(!Array.isArray(d.registros)||d.registros.length<1||d.registros.length>100)throw Error('Selecione de 1 a 100 pendências.');
 const vistos=new Set(),skus=new Set();
 const registros=d.registros.map(i=>{
  const sku=code(i?.sku);if(!skuOk(sku)||vistos.has(sku))throw Error('SKU original inválido ou repetido: '+sku);vistos.add(sku);
  if(!n(i.solicitada,.001,100000,3)||!n(i.separada,0,100000,3)||!n(i.quantidade_faltante,.001,100000,3)||Math.abs(i.solicitada-i.separada-i.quantidade_faltante)>1e-6||!n(i.preco,0,100000,2)||!unidadeComercial(i.unidade))throw Error('Confira quantidade, unidade e preço: '+sku);
  if(!['capturadas','sem_sugestao','nao_verificado'].includes(i.estado_sugestoes)||!Array.isArray(i.sugestoes)||i.sugestoes.length>10||(i.estado_sugestoes==='capturadas')!==Boolean(i.sugestoes.length))throw Error('Estado de sugestões inválido: '+sku);
  const alt=new Set(),sugestoes=i.sugestoes.map(s=>{const k=code(s?.sku);if(!skuOk(k)||k===sku||alt.has(k)||!n(s.preco,0,100000,2)||(s.qtd!=null&&!n(s.qtd,.001,10000,3)))throw Error('Sugestão inválida para '+sku);alt.add(k);skus.add(k);return {sku:k,descricao:code(s.descricao).slice(0,240),preco:s.preco,qtd:s.qtd??null};});
  return {sku,unidade:unidadeComercial(i.unidade),solicitada:i.solicitada,qtd:i.quantidade_faltante,preco:i.preco,motivo:code(i.motivo).slice(0,240),estado_sugestoes:i.estado_sugestoes,sugestoes};
 });
 if(skus.size>100)throw Error('Limite de 100 SKUs de sugestões por captura.');
 return {pedido,loja,registros,skus:[...skus],completude:d.completude};
}
export function lojaDaCaptura(p,loja){const num=String(p.loja_id||'').match(/^loja-(\d+)-/)?.[1]||String(p.loja||'').match(/^Loja\s+(\d+)\b/i)?.[1];return Boolean(num)&&Number(num)===Number(loja);}
export function conferirCaptura(c,d){
 if(String(d.pedido)!==c.pedido||!lojaDaCaptura(d,c.loja))throw Error('Pedido ou loja divergente.');
 return c.registros.map(r=>{const a=d.itens.filter(i=>String(i.sku)===r.sku);if(a.length!==1)throw Error('SKU ausente ou ambíguo na base: '+r.sku);const i=a[0];if(unidadeComercial(i.unidade)!==r.unidade||r.qtd>Number(i.qtd)||Math.abs(r.solicitada-Number(i.qtd))>1e-6||(r.unidade==='UN'&&!Number.isInteger(r.qtd)))throw Error('Quantidade/unidade divergente: '+r.sku+'. Confira a importação oficial.');return {...r,id:String(i.id),precoDivergente:i.preco==null||Math.abs(Number(i.preco)-r.preco)>.005};});
}
