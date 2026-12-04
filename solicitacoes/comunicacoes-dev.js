// Rascunhos locais: nenhuma mensagem é enviada automaticamente.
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
 // Mensagem ao cliente, não o rascunho interno do Financeiro.
 const pedido='#'+t(o.numeroPedido).replace(/^#/,''), tipo=o.tipo==='EST'?'estorno':o.tipo==='TRC'?'troca':'devolução';
 const a=['Olá, '+t(o.cliente?.nome)+'! Aqui é do Bigmais em Casa!',''];
 if(o.status==='Cancelada')a.push('Sua solicitação de '+tipo+' referente ao pedido '+pedido+' foi cancelada.');
 else if(o.status==='Concluída')a.push('Sua solicitação de '+tipo+' referente ao pedido '+pedido+' consta como concluída.');
 else a.push('Sua solicitação de '+tipo+' referente ao pedido '+pedido+' foi registrada com sucesso.');
 a.push('','Protocolo: '+t(o.protocolo));
 if(o.tipo==='EST'){
  const valor=o.valorDevolvido||o.valorEstorno;
  if(valor)a.push('Valor: '+t(valor));
  if(o.status==='Aguardando Financeiro')a.push('','A solicitação está aguardando análise do setor financeiro.');
 }else if(o.status!=='Cancelada'){
  const itens=o.compraInteira?'Compra inteira (todos os itens do pedido '+pedido+')':(o.produtos||[]).map(p=>t(p.quantidade)+' '+t(p.unidade)+' x '+t(p.descricao)).join('\n');
  if(itens)a.push('','Itens da solicitação:',itens);
  if(o.status==='Em andamento')a.push('',o.entregueEmLoja?'Conforme combinado, aguardamos a entrega do(s) produto(s) na unidade '+t(o.loja)+'.':'Nossa equipe entrará em contato para dar seguimento à solicitação.');
 }
 a.push('','Qualquer dúvida, estamos à disposição para te ajudar!','','Bigmais em Casa, é diferente!');
 if(typeof PORTAL_ENSAIO!=='undefined'&&PORTAL_ENSAIO)a.unshift('VALIDAÇÃO — CÓPIA DE ENSAIO — NÃO ENVIAR','');
 return {titulo:'Mensagem WhatsApp',texto:a.join('\n')};
}

function portalWhatsAppLink(o, texto) {
 if(typeof PORTAL_ENSAIO!=='undefined'&&PORTAL_ENSAIO)return null;
 if(!o||o.exigeRevisao||!devAuthTokenValido(o.revisao)||!texto)return null;
 let n=String(o.cliente?.telefone??'').trim();
 if(!/^[+0-9() .-]+$/.test(n))return null;
 n=n.replace(/\D/g,'');
 if((n.length===12||n.length===13)&&n.startsWith('55'))n=n.slice(2);
 if(!/^[1-9][0-9](?:[2-5][0-9]{7}|9[0-9]{8})$/.test(n))return null;
 return 'https://wa.me/55'+n+'?text='+encodeURIComponent(texto);
}
