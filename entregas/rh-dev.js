// 10.14C1 — exportação local de comissões fictícias, sem rede ou bibliotecas externas.
const devRH=(()=>{
 const aviso='RELATÓRIO DE CONFERÊNCIA — VALIDAR ANTES DO PAGAMENTO';
 const resumoCab=['Competencia','Loja','CHAPA','Nome','Funcao','CPF','Qtd_Entregas','Tarifa_Unitaria','Valor_Comissao','Lancado_Por','Conferencia'];
 const diarioCab=['Data','Loja','CHAPA','Nome','Funcao','Qtd_Entregas','Tarifa_Unitaria','Valor_Comissao','Lancado_Por','Observacao','Conferencia'];
 const dinheiro=n=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const cent=v=>{const n=Math.round(v*100);if(typeof v!=='number'||!Number.isSafeInteger(n)||n<0||Math.abs(v*100-n)>1e-6)throw Error('Valor monetário inválido.');return n;};
 const soma=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error('Total excedido.');return n;};
 const ordem=(a,b)=>a.localeCompare(b,'pt-BR');
 function consolidar(registros,mes,loja='',historico=false){
  const R=typeof devRelatorios!=='undefined'?devRelatorios:typeof require==='function'?require('./relatorios-dev.js'):null;
  if(historico){if(!R)throw Error('Validação indisponível.');R.conferirHistorico(registros,true);}
  const somaQ=(a,b)=>historico?R.somaQuantidade(a,b,true):soma(a,b);
  const aviso=historico?'RELATÓRIO DE CONFERÊNCIA — VALIDAR ANTES DO PAGAMENTO':'RELATÓRIO DE CONFERÊNCIA — VALIDAR ANTES DO PAGAMENTO';
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)||typeof loja!=='string')throw Error('Informe uma competência válida.');
  const itens=registros.filter(r=>r.data.startsWith(mes+'-')&&(!loja||r.loja===loja)).sort((a,b)=>ordem(a.loja,b.loja)||ordem(a.nome,b.nome)||ordem(a.data,b.data)||ordem(a.id,b.id));
  const grupos=new Map(),lojas=new Map(),ids=new Set();let total=0,motoristas=0,ajudantes=0;
  const diario=[diarioCab];
  for(const r of itens){
   if(!historico&&(!/^DEV\d{6}$/.test(r.chapa)||!/^DEV Teste\s+\S/.test(r.nome)||!['Motorista','Ajudante'].includes(r.funcao)||!Number.isSafeInteger(r.quantidade)||r.quantidade<1||typeof r.lancadoPor!=='string'||!r.lancadoPor.trim()||r.observacao!=='Registro fictício de desenvolvimento'||ids.has(r.id)))throw Error('Dados incompletos ou incompatíveis com DEV. Atualize a API.');
   ids.add(r.id);const c=cent(r.comissao),t=cent(r.tarifa);if(!historico&&c!==t*r.quantidade)throw Error('Comissão histórica inconsistente.');
   const chave=JSON.stringify([r.loja,historico?r.entregadorId:r.chapa,r.nome,r.funcao]);if(!grupos.has(chave))grupos.set(chave,{r,q:0,c:0,tarifas:new Set(),autores:new Set()});const g=grupos.get(chave);g.q=somaQ(g.q,r.quantidade);g.c=soma(g.c,c);g.tarifas.add(t);g.autores.add(r.lancadoPor);
   if(!lojas.has(r.loja))lojas.set(r.loja,{motoristas:0,ajudantes:0,c:0});const l=lojas.get(r.loja),k=r.funcao==='Motorista'?'motoristas':'ajudantes';l[k]=somaQ(l[k],r.quantidade);l.c=soma(l.c,c);total=soma(total,c);if(k==='motoristas')motoristas=somaQ(motoristas,r.quantidade);else ajudantes=somaQ(ajudantes,r.quantidade);
   diario.push([r.data.split('-').reverse().join('/'),r.loja,r.chapa,r.nome,r.funcao,r.quantidade,t/100,c/100,r.lancadoPor,r.observacao,aviso]);
  }
  const resumo=[resumoCab,...Array.from(grupos.values(),g=>[mes,g.r.loja,g.r.chapa,g.r.nome,g.r.funcao,'',g.q,g.tarifas.size===1?[...g.tarifas][0]/100:'Variável',g.c/100,[...g.autores].sort(ordem).join(', '),aviso]),['TOTAL GERAL',loja||'Todas autorizadas','','','','',null,null,total/100,'Quantidades por função: motoristas '+motoristas+'; ajudantes '+ajudantes,aviso]];
  const assunto=(historico?'[CONFERÊNCIA]':'[CONFERÊNCIA]')+' Relatório de Comissão de Entregas (Excel) - '+(loja||'Todas as lojas autorizadas')+' - Competência '+mes;
  const corpo=[aviso,'Olá,',(historico?'Relatório de comissões da competência ':'Prévia do relatório mensal de comissões fictícias da competência ')+mes+'. Confira os valores antes do pagamento.','Registros consolidados: '+grupos.size,'Quantidade motoristas: '+motoristas,'Quantidade ajudantes: '+ajudantes,'Comissão total: '+dinheiro(total/100),...Array.from(lojas,([n,l])=>n+': motoristas '+l.motoristas+' | ajudantes '+l.ajudantes+' | '+dinheiro(l.c/100)),'Atenciosamente,',aviso].join('\n');
  return {resumo,diario,assunto,corpo,total,motoristas,ajudantes,registros:itens.length,grupos:grupos.size};
 }
 // OOXML mínimo: células de texto inline, sem fórmulas, macros, links ou conexões externas.
 const xml=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 function sheet(rows,moedas){return decl+`<worksheet xmlns="${ns}"><cols>${[14,26,14,34,16,16,17,18,22,42,55].map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>`+rows.map((r,i)=>`<row r="${i+1}">`+r.map((v,j)=>{if(v===null)return '';const ref=String.fromCharCode(65+j)+(i+1),style=i===0?' s="1"':moedas.includes(j)&&typeof v==='number'?' s="2"':'';return typeof v==='number'?`<c r="${ref}"${style}><v>${v}</v></c>`:`<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;}).join('')+'</row>').join('')+'</sheetData></worksheet>';}
 const enc=s=>new TextEncoder().encode(s);
 const crcTabela=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
 function crc(b){let c=0xffffffff;for(const v of b)c=crcTabela[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
 function zip(files){const partes=[],central=[];let off=0,cd=0;for(const [name,txt] of Object.entries(files)){const n=enc(name),b=enc(txt),c=crc(b),h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,33,true);v.setUint32(14,c,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);h.set(n,30);partes.push(h,b);const z=new Uint8Array(46+n.length),w=new DataView(z.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(14,33,true);w.setUint32(16,c,true);w.setUint32(20,b.length,true);w.setUint32(24,b.length,true);w.setUint16(28,n.length,true);w.setUint32(42,off,true);z.set(n,46);central.push(z);off+=h.length+b.length;cd+=z.length;}const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,cd,true);v.setUint32(16,off,true);const out=new Uint8Array(off+cd+22);let p=0;for(const b of [...partes,...central,end]){out.set(b,p);p+=b.length;}return out;}
 function excel(d){if(!d.registros)throw Error('Nenhum lançamento na competência.');const pkg='http://schemas.openxmlformats.org/package/2006/relationships';return zip({
 '[Content_Types].xml':decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 '_rels/.rels':decl+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
 'xl/workbook.xml':decl+`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Resumo_RH" sheetId="1" r:id="rId1"/><sheet name="Detalhamento_Diario" sheetId="2" r:id="rId2"/></sheets></workbook>`,
 'xl/_rels/workbook.xml.rels':decl+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
 'xl/styles.xml':decl+`<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
 'xl/worksheets/sheet1.xml':sheet(d.resumo,[7,8]),'xl/worksheets/sheet2.xml':sheet(d.diario,[6,7])});}
 return Object.freeze({consolidar,excel});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=devRH;
