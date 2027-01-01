import {alternativasDe,escolhaDe} from './valores.mjs?v=20270101-compacto';
export function numeroWhatsApp(valor){
  let n=String(valor??'').trim();
  if(!/^[+\d\s().-]+$/.test(n))return '';
  n=n.replace(/\D/g,'');
  if(n.length===10||n.length===11)n='55'+n;
  return /^55[1-9][0-9]{9,10}$/.test(n)?n:'';
}
export function linkWhatsApp(telefone,mensagem){
  const n=numeroWhatsApp(telefone);return n?'https://wa.me/'+n+'?text='+encodeURIComponent(mensagem):'';
}
export function convitePendencias(pedido,url,expiraEm){
  const prazo=new Date(expiraEm).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
  return 'BIGMAIS EM CASA\n\nOlá! Estamos preparando seu pedido #'+pedido+' com todo cuidado. Alguns itens precisam da sua confirmação.\n\nAcesse o link para escolher as substituições, retirar um item ou solicitar outra opção:\n'+url+'\n\nResponda até '+prazo+' (horário de Brasília). Após esse prazo, não será possível realizar as substituições por este link.\n\nAgradecemos sua atenção!';
}
export function respostaWhatsApp(pedido){return 'Olá, Bigmais em Casa! Já respondi às pendências do pedido #'+pedido+' pelo link. Obrigado(a)!';}
export function linhasSolicitacao(h){
  return (h.itens||[]).map(i=>{
    const e=h.escolhas?.[i.id],aceita=escolhaDe(i,e);
    const estado=aceita?'aceito':e==='retirar'?'retirar':String(e||'').startsWith('outro:')?'outro':'aguardando';
    return {i,estado,aceita,outro:estado==='outro'?e.slice(6):'',obs:h.escolhas?._observacoes?.[String(i.id)]||'',enviadas:alternativasDe(i)};
  });
}
