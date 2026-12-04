// D3: cálculos locais sobre lançamentos já autorizados. Sem rede, persistência ou recálculo de tarifa.
const devRelatorios = (() => {
 const normalizar = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
 const dataBR = d => d.split('-').reverse().join('/');
 function filtrar(registros, f={}, historico=false) {
  if(f.inicio&&f.fim&&f.inicio>f.fim) throw Error('Data inicial posterior à final.');
  const busca=normalizar(f.busca);
  return registros.filter(r=>(!f.inicio||r.data>=f.inicio)&&(!f.fim||r.data<=f.fim)&&(!f.loja||r.loja===f.loja)&&(!f.funcao||r.funcao===f.funcao)&&(!f.chapa||(historico?r.entregadorId:r.chapa)===f.chapa)&&(!busca||normalizar(r.nome).includes(busca)||normalizar(r.chapa).includes(busca))).sort((a,b)=>(f.ordem==='ASC'?1:-1)*a.data.localeCompare(b.data)||a.nome.localeCompare(b.nome,'pt-BR')||a.id.localeCompare(b.id));
 }
 function centavos(v){const n=Math.round(v*100);if(typeof v!=='number'||!Number.isSafeInteger(n)||n<0||Math.abs(v*100-n)>1e-6)throw Error('Comissão inválida.');return n;}
 function soma(a,b){const n=a+b;if(!Number.isSafeInteger(n))throw Error('Total fora do limite.');return n;}
 // A resposta do servidor precisa ser coerente antes de substituir o estado exibido.
 function conferirHistorico(registros,historico=false){
  if(!Array.isArray(registros))throw Error('Histórico indisponível.');
  const ids=new Set();
  for(const r of registros){
   if(!r||typeof r.id!=='string'||!r.id.trim()||ids.has(r.id))throw Error('Identificador de lançamento inválido ou repetido.');
   ids.add(r.id);
   if(typeof r.data!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.data)||!Number.isFinite(Date.parse(r.data))||new Date(r.data).toISOString().slice(0,10)!==r.data)throw Error('Data de lançamento inválida.');
   if(![r.loja,r.nome,historico?r.entregadorId:r.chapa].every(v=>typeof v==='string'&&v.trim())||typeof r.chapa!=='string'||!['Motorista','Ajudante'].includes(r.funcao)||!quantidadeValida(r.quantidade,historico))throw Error('Lançamento incompleto.');
   const esperado=centavos(r.tarifa)*r.quantidade, gravado=centavos(r.comissao);
   if(!historico&&(!Number.isSafeInteger(esperado)||gravado!==esperado))throw Error('Comissão histórica inconsistente.');
  }
  return true;
 }
 function quantidadeValida(n,historico){return typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=Number.MAX_SAFE_INTEGER&&(historico||Number.isSafeInteger(n));}
 // Soma decimal sem arredondar a quantidade armazenada; comissão continua em centavos inteiros.
 function somaQuantidade(a,b,historico){if(!historico)return soma(a,b);const partes=n=>{const [m,e='0']=String(n).toLowerCase().split('e'),[i,f='']=m.split('.');return [BigInt(i+f),f.length-Number(e)];};const [x,s]=partes(a),[y,t]=partes(b),k=Math.max(0,s,t);const z=x*10n**BigInt(k-s)+y*10n**BigInt(k-t);const n=Number(z.toString()+'e-'+k);if(!Number.isFinite(n)||n>Number.MAX_SAFE_INTEGER)throw Error('Total de quantidade fora do limite.');return n;}
 function resumir(registros,agrupar=true,historico=false){
  const grupos=new Map(),total={registros:0,motoristas:0,ajudantes:0,centavos:0,centavosMotoristas:0,centavosAjudantes:0};
  for(const r of registros){
   if(!['Motorista','Ajudante'].includes(r.funcao)||!quantidadeValida(r.quantidade,historico))throw Error('Lançamento inválido.');
   const c=centavos(r.comissao),motorista=r.funcao==='Motorista',q=motorista?'motoristas':'ajudantes',v=motorista?'centavosMotoristas':'centavosAjudantes';
   total.registros++;total[q]=somaQuantidade(total[q],r.quantidade,historico);total[v]=soma(total[v],c);total.centavos=soma(total.centavos,c);
   // Nome e função históricos podem variar para a mesma chapa; não misturar funções.
   if(!agrupar)continue;
   const chave=JSON.stringify([historico?r.entregadorId:r.chapa,r.nome,r.funcao]);
   if(!grupos.has(chave))grupos.set(chave,{chapa:r.chapa,nome:r.nome,funcao:r.funcao,dias:new Set(),quantidade:0,centavos:0});
   const g=grupos.get(chave);g.dias.add(r.data);g.quantidade=somaQuantidade(g.quantidade,r.quantidade,historico);g.centavos=soma(g.centavos,c);
  }
  return {...total,grupos:[...grupos.values()].map(g=>({...g,dias:g.dias.size})).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')||a.chapa.localeCompare(b.chapa)||a.funcao.localeCompare(b.funcao))};
 }
 function paginar(registros,pagina=1,tamanho=10){if(!Number.isSafeInteger(tamanho)||tamanho<1)throw Error('Tamanho inválido.');const paginas=Math.max(1,Math.ceil(registros.length/tamanho));const atual=Math.max(1,Math.min(paginas,Number.isSafeInteger(pagina)?pagina:1));return {atual,paginas,itens:registros.slice((atual-1)*tamanho,atual*tamanho)};}
 return Object.freeze({filtrar,resumir,paginar,dataBR,conferirHistorico,somaQuantidade,quantidadeValida});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=devRelatorios;
