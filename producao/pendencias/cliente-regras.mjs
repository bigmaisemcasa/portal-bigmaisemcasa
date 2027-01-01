// O relógio visual usa o prazo do servidor, não faz consultas nem prorroga o link.
export const avisoAlternativa='Verificaremos a disponibilidade do produto solicitado. Se estiver disponível, faremos a inclusão no seu pedido; caso contrário, cancelaremos apenas o item pendente.';
export function segundosRestantes(expiraEm,agoraServidor,decorridoMs=0){
  const prazo=Date.parse(expiraEm),agora=Date.parse(agoraServidor);
  if(!Number.isFinite(prazo)||!Number.isFinite(agora))return 0;
  return Math.max(0,Math.ceil((prazo-agora-Math.max(0,decorridoMs))/1000));
}
export function formatarPrazo(segundos){
  const n=Math.max(0,Math.floor(segundos)),h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=n%60;
  const pad=x=>String(x).padStart(2,'0');
  return (h?pad(h)+':':'')+pad(m)+':'+pad(s);
}
export function iniciarPrazo({expiraEm,agoraServidor,atrasoMs=0,onTick,onExpire}){
  const inicio=performance.now(),parede=Date.now();
  let intervalo=null,encerrado=false;
  function parar(){encerrado=true;if(intervalo!==null)clearInterval(intervalo);document.removeEventListener('visibilitychange',atualizar);}
  function atualizar(){
    if(encerrado)return;
    const decorrido=Math.max(performance.now()-inicio,Date.now()-parede,0)+Math.max(0,atrasoMs);
    const restante=segundosRestantes(expiraEm,agoraServidor,decorrido);
    onTick(restante);
    if(!restante){parar();onExpire();}
  }
  intervalo=setInterval(atualizar,1000);document.addEventListener('visibilitychange',atualizar);atualizar();
  return parar;
}
export function montarResposta(escolhas,observacoes){
  const resposta=Object.fromEntries(escolhas);
  const notas=Object.fromEntries([...observacoes].filter(([id,v])=>escolhas.has(id)&&v.trim()).map(([id,v])=>[id,v.trim().slice(0,240)]));
  if(Object.keys(notas).length)resposta._observacoes=notas;
  return resposta;
}
