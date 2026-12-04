// Rascunhos locais: nenhuma mensagem é enviada automaticamente.
const devComAviso='CONFERIR ANTES DE ENVIAR';
function devComMontar(o,canal){
 if(!o||o.exigeRevisao||!devAuthTokenValido(o.revisao)||!['DEV','TRC','EST'].includes(o.tipo)||!['whatsapp','email'].includes(canal)||canal==='email'&&o.tipo!=='EST')return null;
 const t=v=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim()||'Não informado';
 // A mensagem financeira segue o modelo operacional do setor. Nenhum envio automático.
 if(canal==='email'){
  const data=t(o.dataSolicitacao).replace(/^(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2})(?::\d{2})?$/, '$1 às $2');
  const cpf=t(o.cliente?.cpf).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  const telefone=t(o.cliente?.telefone).replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
  const pedido=t(o.numeroPedido), a=[];
  if(typeof PORTAL_ENSAIO!=='undefined'&&PORTAL_ENSAIO)a.push('VALIDAÇÃO — CÓPIA DE ENSAIO — NÃO ENVIAR','');
  if(o.status==='Cancelada')a.push('ATENÇÃO — SOLICITAÇÃO CANCELADA. NÃO EFETUAR ESTORNO.','');
  a.push('Olá,','','Segue solicitação de estorno cliente E-Commerce (Bigmais em Casa):','',
   '- Data de Solicitação: '+data,'- Loja: '+t(o.loja),'- Solicitante: '+t(o.solicitante),'',
   'CONTROLE INTERNO DO SETOR E-COMMERCE (USO EXCLUSIVO DO SETOR — NÃO É CÓDIGO DO FINANCEIRO):','',
   '- Protocolo de Estorno: '+t(o.protocolo)+' (uso interno do setor)',
   '• Protocolo de Devolução: '+t(o.protocoloDevolucao)+' (uso interno do setor)','',
   'DADOS DO CLIENTE:','', '- Nome do Cliente: '+t(o.cliente?.nome),'- CPF do Cliente: '+cpf,
   '- Sequência Cliente (SEQ): '+t(o.sequenciaCliente),'- Telefone (WhatsApp): '+telefone,'',
   'DADOS FISCAIS E FINANCEIROS:','', '- Número do Pedido: '+(/^#?\d+$/.test(pedido)?'#'+pedido.replace(/^#/,''):pedido),
   '- Nota Fiscal do Pedido (Nº): '+t(o.nfPedido),'- Nota Fiscal da Devolução: '+t(o.nfDevolucao),
   '- Valor do Pedido: '+t(o.valorPedido),'- Valor Devolvido (a Estornar): '+t(o.valorDevolvido),'- Forma de Pagamento: '+t(o.formaPagamento),'',
   'MOTIVO DA SOLICITAÇÃO:','', '- Motivo: '+t(o.motivo),'- Detalhes / Observação: '+t(o.observacao));
  if(o.status==='Cancelada')a.push('- Motivo do cancelamento: '+t(o.motivoCancelamento));
  a.push('','Qualquer dúvida estamos à disposição.','','Atenciosamente, Equipe E-commerce Bigmais em Casa.');
  return {titulo:'Rascunho para o Financeiro',texto:a.join('\n')};
 }
 const a=[devComAviso,'Bigmais em Casa','Protocolo: '+t(o.protocolo),'Pedido: '+t(o.numeroPedido),'Loja: '+t(o.loja),'Status registrado: '+t(o.status)];
 if(o.tipo==='EST')a.push('Devolução: '+t(o.protocoloDevolucao),'NF pedido: '+t(o.nfPedido),'NF devolução: '+t(o.nfDevolucao),'Sequência cliente: '+t(o.sequenciaCliente),'Valor pedido: '+t(o.valorPedido),'Valor devolvido: '+t(o.valorDevolvido),'Forma de pagamento: '+t(o.formaPagamento),'Conferir efetivação do pagamento separadamente.');
 else a.push(o.compraInteira?'Compra inteira.':(o.produtos||[]).map(p=>t(p.quantidade)+' '+t(p.unidade)+' — '+t(p.descricao)).join('\n'));
 a.push('Motivo: '+t(o.motivo));if(o.status==='Cancelada')a.push('Cancelamento: '+t(o.motivoCancelamento));
 return {titulo:canal==='email'?'Rascunho para o Financeiro':'Rascunho WhatsApp',texto:a.join('\n')};
}
