// Filtro de apresentação; a finalização sempre usa a designação completa.
export const opcoesPeriodoAcougue=[['hoje','Hoje'],['amanha','Amanhã'],['hoje_amanha','Hoje e amanhã'],['ontem','Ontem'],['todos','Todas as datas disponíveis']];
const dia = v=>new Date(v).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
export function faixaPeriodoAcougue(escolha='hoje',agora=new Date()){
  const hoje=dia(agora),base=new Date(hoje+'T12:00:00Z');
  const deslocar=n=>{const d=new Date(base);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  if(escolha==='todos')return null;
  if(escolha==='ontem')return [deslocar(-1),deslocar(-1)];
  if(escolha==='amanha')return [deslocar(1),deslocar(1)];
  if(escolha==='hoje')return [hoje,hoje];
  if(escolha==='hoje_amanha')return [hoje,deslocar(1)];
  return [hoje,hoje];
}
export function noPeriodoAcougue(item,escolha,agora=new Date()){
  const faixa=faixaPeriodoAcougue(escolha,agora);
  if(!faixa)return true;
  const d=String(item.data_prevista??'').slice(0,10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=faixa[0]&&d<=faixa[1];
}
