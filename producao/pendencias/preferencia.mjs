// A preferência ausente ou desconhecida nunca autoriza uma substituição.
export function preferenciaTrocaCodigo(valor){
  const s=String(valor??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase().replace(/\s+/g,' ');
  if(['TROCAR','AUTORIZADO','TROCA AUTORIZADA'].includes(s))return 'TROCAR';
  if(['CANCELAR','CANCELAR ITEM','CANCELAR O ITEM'].includes(s))return 'CANCELAR';
  return 'LIGAR';
}
export function preferenciaTrocaRotulo(valor){
  return {LIGAR:'Entre em contato',TROCAR:'Autorizado',CANCELAR:'Cancelar o item'}[preferenciaTrocaCodigo(valor)];
}
