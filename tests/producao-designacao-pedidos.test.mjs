import test from 'node:test';
import assert from 'node:assert/strict';
import { agruparDesignacaoPedidos, prepararDesignacaoProducao } from '../producao/departamentos-ui.mjs';
const item = (id, rota, departamento='MERCEARIA', loja='9', revisao='0', chave='geral') => ({
  item_id:String(id), loja_id:loja, loja:'Loja '+loja, rota, departamento,
  grupo_separacao:{chave,nome:'Grupo',revisao}
});
test('39 itens de quatro rotas permanecem íntegros e sem repetição', () => {
  const itens=Array.from({length:39},(_,i)=>item(i+1,['ROTA 03','ROTA 07','ROTA 10','ROTA 12'][i%4]));
  const lotes=agruparDesignacaoPedidos(itens);
  assert.equal(lotes.length,4);
  assert.deepEqual(lotes.flatMap(l=>l.itens).sort(),itens.map(i=>i.item_id).sort());
  for(const l of lotes) assert.ok(l.itens.every(id=>itens.find(i=>i.item_id===id).rota===l.rota));
});
test('departamentos, grupos e revisões distintos não são misturados',()=>{
  assert.equal(agruparDesignacaoPedidos([item(1,'R'),item(2,'R','PERECIVEIS'),item(3,'R','MERCEARIA','9','1'),item(4,'R','MERCEARIA','9','0','12345678-1234-1234-1234-123456789abc')]).length,4);
});
test('lojas distintas, duplicidades, dados incompletos e excesso são bloqueados',()=>{
  for(const itens of [[item(1,'R'),item(2,'R','MERCEARIA','10')],[item(1,'R'),item(1,'R')],[item(1,'')],[],Array.from({length:1001},(_,i)=>item(i+1,'R'))]) assert.deepEqual(agruparDesignacaoPedidos(itens),[]);
});
test('seleção homogênea continua gerando uma designação',()=>{
  assert.equal(agruparDesignacaoPedidos([item(1,'R'),item(2,'R')]).length,1);
});

test('gerenciamento de grupos é preparado independentemente da aba inicial e mantém a autorização',async()=>{
  const {readFile}=await import('node:fs/promises');
  const portal=await readFile(new URL('../global/js/portal-supabase.js',import.meta.url),'utf8');
  const ui=await readFile(new URL('../producao/departamentos-ui.mjs',import.meta.url),'utf8');
  assert.match(portal,/configurarGrupos: !delegado \? async/);
  assert.match(portal,/!atual\(\) \|\| !token \|\| permissions\?\.perfil !== 'admin'/);
  assert.match(ui,/gerenciarGrupos\.hidden = !separacao && aba !== 'designacoes'/);
  assert.match(ui,/bot\('Gerenciar grupos de separação'/);
});

test('modo por pedido produz uma única designação com todos os 39 itens',()=>{
  const itens=Array.from({length:39},(_,i)=>({...item(i+1,['ROTA 03','ROTA 07','ROTA 10','ROTA 12'][i%4],i%2?'PERECIVEIS':'MERCEARIA'),pedido_id:String(i%6+1)}));
  const p=prepararDesignacaoProducao(itens,'pedido');
  assert.equal(p.modo,'PEDIDO');assert.equal(p.pedidos,6);assert.equal(p.rotas,4);
  assert.deepEqual(p.itens,itens.map(i=>i.item_id).sort());
  assert.equal(prepararDesignacaoProducao(itens,'departamento'),null);
});
test('modo departamento preserva grupo e modo pedido não mistura lojas',()=>{
  assert.equal(prepararDesignacaoProducao([item(1,'R'),item(2,'R')],'departamento').grupo.chave,'geral');
  assert.equal(prepararDesignacaoProducao([item(1,'R'),item(2,'R','MERCEARIA','10')],'pedido'),null);
});
test('coletor agrupa as rotas no identificador único e fila offline conserva esse identificador',async()=>{
  const {listarDesignacoes}=await import('../producao/coletor-ui.mjs');
  const {aplicar}=await import('../coletor/offline.mjs');
  const rows=Array.from({length:39},(_,i)=>({designacao_id:'123',item_id:String(i+1),pedido_id:String(i%6),rota:['03','07','10','12'][i%4],modo_separacao:'PEDIDO',situacao_separacao:'SEPARADO',quantidade_designada:'1',quantidade_separada:'1',unidade_designada:'UN'}));
  assert.equal(listarDesignacoes(rows).ativas,1);
  const depois=aplicar(rows,{op:'coletor_finalizar',dados:{designacao_id:'123'}});
  assert.ok(depois.every(i=>i.finalizacao_pendente));
});

test('EAN com zero de preenchimento corresponde sem normalizar SKU',async()=>{
  const {localizarBipe}=await import('../producao/coletor-ui.mjs');
  const p={sku:'38855',ean:'618341689275',unidade_designada:'UN'};
  assert.deepEqual(localizarBipe([[p]],'0618341689275').grupos,[[p]]);
  assert.deepEqual(localizarBipe([[p]],'038855').grupos,[]);
  const exato={sku:'1',ean:'0618341689275'};
  assert.deepEqual(localizarBipe([[p],[exato]],'0618341689275').grupos,[[exato]]);
  const outro={sku:'2',ean:'00618341689275'};
  assert.equal(localizarBipe([[p],[outro]],'0618341689275').grupos.length,2);
  assert.equal(localizarBipe([[{sku:'3',ean:'000000000000'}]],'0000000000000').grupos.length,0);
});
test('cache offline localiza EAN equivalente e etiqueta de pesável, sem escolher ambíguos',async()=>{
  const {sugestaoLocal}=await import('../coletor/offline.mjs');
  const p={sku:'38855',ean:'618341689275',unidade:'UN'};
  const q={sku:'35736',ean:'35736',unidade:'KG'};
  const base={'9|38855':p,'9|35736':q};
  assert.equal(sugestaoLocal(base,'9','0618341689275').sku,'38855');
  const prefix='203573000000';
  const dv=(10-[...prefix].reduce((n,d,i)=>n+Number(d)*(i%2?3:1),0)%10)%10;
  assert.equal(sugestaoLocal(base,'9',prefix+dv).sku,'35736');
  assert.equal(sugestaoLocal({...base,'9|2':{sku:'2',ean:'00618341689275',unidade:'UN'}},'9','0618341689275'),null);
  assert.equal(sugestaoLocal(base,'10','0618341689275'),null);
});
test('orientação do aplicativo instalado é vertical',async()=>{
  const {readFile}=await import('node:fs/promises');
  const manifest=JSON.parse(await readFile(new URL('../coletor/manifest.json',import.meta.url),'utf8'));
  assert.equal(manifest.orientation,'portrait-primary');
});

test('orientação tenta API moderna, legada e falha sem interromper operação',async()=>{
  const {bloquearVertical,ativarVertical}=await import('../coletor/orientacao.mjs');
  let tipo;
  assert.equal(await bloquearVertical({orientation:{lock:async t=>{tipo=t;}}}),true);
  assert.equal(tipo,'portrait-primary');
  assert.equal(await bloquearVertical({lockOrientation:t=>t==='portrait-primary'}),true);
  assert.equal(await bloquearVertical({orientation:{lock:async()=>{throw Error('indisponível');}}}),false);
  assert.equal(await bloquearVertical({}),false);
  let cheia=false;
  const tela={orientation:{lock:async()=>{if(!cheia)throw Error('requer tela cheia');}}};
  const doc={documentElement:{requestFullscreen:async()=>{cheia=true;}}};
  assert.equal(await ativarVertical({tela,doc}),true);
  assert.equal(await ativarVertical({tela:{},doc:{documentElement:{}}}),false);
});


test('coletor mantém designações antigas abertas e mostra finalizadas somente no dia de Brasília', async () => {
  const {listarDesignacoes}=await import('../producao/coletor-ui.mjs');
  const agora=new Date('2026-12-15T04:00:00Z');
  const rows=[{designacao_id:'1',finalizado_em:'2026-12-15T02:59:59Z'}, {designacao_id:'2',finalizado_em:'2026-12-15T03:00:00Z'}, {designacao_id:'3',situacao_separacao:'DESIGNADO'}, {designacao_id:'4',finalizacao_pendente:true}];
  const r=listarDesignacoes(rows,'finalizadas',agora);
  assert.equal(r.ativas,2);assert.equal(r.finalizadas,1);assert.equal(r.vis[0][0].designacao_id,'2');
});


test('retomada do coletor não reabre designação finalizada ontem, inclusive em revisão', async () => {
  const {designacaoVisivelColetor,filtrarDesignacoesColetor}=await import('../producao/coletor-ui.mjs');
  const agora=new Date('2026-12-15T12:00:00Z');
  const antiga={designacao_id:'8',finalizado_em:'2026-12-14T11:28:59Z',situacao_separacao:'REVISAR'};
  const aberta={designacao_id:'6',situacao_separacao:'REVISAR'};
  assert.equal(designacaoVisivelColetor([antiga],agora),false);
  assert.deepEqual(filtrarDesignacoesColetor([antiga,aberta],agora),[aberta]);
  assert.equal(designacaoVisivelColetor([{...antiga,finalizacao_pendente:true}],agora),true);
  assert.equal(designacaoVisivelColetor([{...antiga,sincronizacao_pendente:true}],agora),true);
});

test('rota e departamento são opções em cascata e preservam seleção válida',async()=>{
  const {opcoesContextuaisProducao}=await import('../producao/departamentos-ui.mjs');
  const rows=[{rota:'ROTA 02',departamento:'PERECIVEIS'},{rota:'ROTA 04',departamento:'MERCEARIA'},{rota:'ROTA 04',departamento:'PERECIVEIS'},{rota:'RETIRADA',departamento:'MERCEARIA'}];
  assert.deepEqual(opcoesContextuaisProducao(rows,'','PERECIVEIS').rotas,['ROTA 02','ROTA 04']);
  assert.deepEqual(opcoesContextuaisProducao(rows,'ROTA 02','').departamentos,['PERECIVEIS']);
  assert.equal(opcoesContextuaisProducao(rows,'ROTA 04','PERECIVEIS').depto,'PERECIVEIS');
  assert.deepEqual(opcoesContextuaisProducao(rows,'ROTA 02','MERCEARIA'),{rota:'ROTA 02',depto:'',rotas:['RETIRADA','ROTA 02','ROTA 04'],departamentos:['PERECIVEIS']});
  assert.deepEqual(opcoesContextuaisProducao([], 'ROTA 04','PERECIVEIS'),{rota:'',depto:'',rotas:[],departamentos:[]});
});

test('inclusão confirmada é identificada sem simular execução de separador',async()=>{
 const {incluidoNaConferencia}=await import('../producao/departamentos-ui.mjs');
 assert.equal(incluidoNaConferencia({item_incluido:true,situacao_separacao:'SEPARADO'}),true);
 assert.equal(incluidoNaConferencia({item_incluido:true,situacao_separacao:'PENDENTE'}),false);
 assert.equal(incluidoNaConferencia({item_incluido:true,situacao_separacao:'SEPARADO',designacao_id:'10'}),false);
 assert.equal(incluidoNaConferencia({item_incluido:false,situacao_separacao:'SEPARADO'}),false);
});

test('ajuste conciliado na origem é exibido sem destacar diferença de peso como pendência',async()=>{
 const {ajusteConferidoNaOrigem}=await import('../producao/departamentos-ui.mjs');
 const i={designacao_id:'11',situacao_separacao:'SEPARADO',item_ajustado:true,item_cortado:false,quantidade_designada:'0.550',quantidade_separada:'0.552',qtd_origem:'0.552'};
 assert.equal(ajusteConferidoNaOrigem(i),true);
 assert.equal(ajusteConferidoNaOrigem({...i,situacao_separacao:'REVISAR'}),false);
 assert.equal(ajusteConferidoNaOrigem({...i,qtd_origem:'0.550'}),false);
 assert.equal(ajusteConferidoNaOrigem({...i,sugestao_sku:'2'}),false);
 assert.equal(ajusteConferidoNaOrigem({...i,item_cortado:true}),false);
});

test('Pagamento pendente é importado mas nunca elegível para separação',async()=>{
  const {prepararImportacao,validarLimitesImportacao}=await import('../producao/importador-csv.mjs');
  const edge=await import('../supabase/functions/bigmais-producao/importador-csv.mjs');
  const completo="NUMERO_LOJA;DATA_PEDIDO;PEDIDO_ID;PEDIDO_ERP;DATA_ENTREGA_RETIRADA;RETIRADA_ENTREGA;STATUS_PEDIDO;SKU;EAN;DESCRICAO;QTD;UN;PRECO_VENDA;VALOR;DESCONTO;OBSERVACAO;QTD_ORIGINAL;VALOR_ORIGINAL;ITEM_INCLUIDO;ITEM_CORTADO;MOTIVO_CORTE;ITEM_AJUSTADO;MOTIVO_AJUSTE;PROMOCAO;CATEGORIAS;MARCA;PROMOCAO_VINCULADA;MEIO_PAGAMENTO;STATUS_PAGAMENTO;DATA_NOTA_FISCAL;NUMERO_NOTA_FISCAL;SERIE_NOTA_FISCAL\n9;2026-12-15;999001;;2026-12-16;ENTREGA;PAGAMENTO PENDENTE;12345;;Produto de teste;1;UN;;;;;;;;;;;;;;;;;AGUARDANDO_PAGAMENTO;;;\n",rotas="LOJA;PEDIDO;PEDIDO_ERP;DATA_PEDIDO;VALOR ORIGINAL;VALOR;TAXA;TIPO;PREVISAO_ENTREGA;HORA_PREVISAO_INICIO;HORA_PREVISAO_FIM;STATUS_PEDIDO;FORMA_PAGAMENTO;ROTA_ENTREGA;TURNO_ENTREGA_RETIRADA;OPCAO_TROCA_PRODUTO;NOTA_FISCAL;DATA_NOTA_FISCAL;MOTIVO_CANCELAMENTO;DESCONTO_PROMOCAO;DESCONTO_CUPOM;DESCONTO_TOTAL_PRODUTOS;DESCONTO_FRETE;CASHBACK\n9;999001;;2026-12-15;10,00;10,00;0;ENTREGA;2026-12-16;;;PAGAMENTO PENDENTE;;ROTA 04;;;;;;;;;;\n";
  for(const preparar of [prepararImportacao,edge.prepararImportacao]){
    const normal=validarLimitesImportacao(preparar(completo,rotas));
    assert.equal(normal.pedidos[0].pedido.status_origem,'PAGAMENTO PENDENTE');
    assert.equal(normal.resumo.porStatus['PAGAMENTO PENDENTE'],1);
    assert.equal(normal.resumo.elegiveisProducao,0);
    assert.equal(normal.resumo.itensElegiveis,0);
    assert.equal(preparar(completo,rotas,undefined,false,undefined,false,['PAGAMENTO PENDENTE']).resumo.elegiveisProducao,0);
    assert.equal(preparar(completo.replace('PAGAMENTO PENDENTE','PAGAMENTO AUTORIZADO'),rotas.replace('PAGAMENTO PENDENTE','PAGAMENTO AUTORIZADO')).resumo.elegiveisProducao,1);
    assert.throws(()=>preparar(completo,rotas.replace('PAGAMENTO PENDENTE','STATUS INEXISTENTE')), /Status desconhecido/);
  }
});

test('conferência finalizada usa registro de encerramento sem modificar o pedido atual',async()=>{
 const {registroConferenciaProducao}=await import('../producao/departamentos-ui.mjs');
 const i={finalizado_em:'2026-12-15T12:00:00Z',qtd_origem:0,descricao:'Atual',registro_encerramento:{qtd_origem:2,descricao:'Original',quantidade_separada:2,situacao_separacao:'SEPARADO'}};
 assert.equal(registroConferenciaProducao(i).descricao,'Original');
 assert.equal(registroConferenciaProducao(i).qtd_origem,2);
 assert.equal(i.qtd_origem,0);
 assert.equal(registroConferenciaProducao({...i,finalizado_em:null}).descricao,'Atual');
});

test('consulta inicial do coletor só pode ser reutilizada se recente e confirmada',async()=>{
 const {navegadorListaInicialValida}=await import('../coletor/offline.mjs');
 const i={em:10000,resposta:{modo:'DEPARTAMENTOS',homologacao:true,itens:[]}};
 assert.equal(navegadorListaInicialValida(i,15000),true);
 assert.equal(navegadorListaInicialValida(i,15001),false);
 assert.equal(navegadorListaInicialValida(i,9999),false);
 assert.equal(navegadorListaInicialValida({...i,resposta:{...i.resposta,homologacao:false}},10001),false);
 assert.equal(navegadorListaInicialValida(null,10001),false);
});

test('restauração do coletor aguarda trava exclusiva sem abrir fila concorrente',async()=>{
 const {adquirirBloqueioColetor}=await import('../coletor/offline.mjs');
 let opcoes, terminado=false, tarefa;
 const locks={request(nome,o,fn){opcoes=o;tarefa=fn({name:nome}).then(()=>{terminado=true;});return tarefa;}};
 const liberar=await adquirirBloqueioColetor(locks,'teste',true);
 assert.equal(opcoes.ifAvailable,undefined);
 assert.ok(opcoes.signal instanceof AbortSignal);
 assert.equal(terminado,false);
 liberar();await tarefa;assert.equal(terminado,true);
 await assert.rejects(adquirirBloqueioColetor({request(n,o,fn){assert.equal(o.ifAvailable,true);return fn(null);}},'teste'),/outra janela/);
});

test('coletor independente: reimportação preserva assinatura e fila offline',async()=>{
 const {assinaturaFisica,filtrarDesignacoesColetor}=await import('../producao/coletor-ui.mjs');
 const {preparar,reconciliar,projetarFila,aplicar}=await import('../coletor/offline.mjs');
 const base={snapshot_versao:1,designacao_id:'80',loja_id:'9',pedido_id:'1015',item_id:'80',sku:'80',unidade_designada:'UN',quantidade_designada:2,quantidade_separada:null,situacao_separacao:'DESIGNADO',revisao_execucao:0,iniciado_coletor_em:'2026-12-16T10:00:00Z'};
 const outro={...base,item_id:'81',pedido_id:'1016',sku:'81',quantidade_designada:1};
 const dados={designacao_id:'80',item_id:'80',quantidade:'2',motivo:'',sugestao:''};
 const e=preparar([base,outro],'coletor_baixar',dados,null,'local-1');
 const novo={...base,alertas_origem:['PRODUTO_CORTADO','ROTA_ALTERADA','QUANTIDADE_ALTERADA']};
 assert.deepEqual(assinaturaFisica(novo),assinaturaFisica(base));
 assert.equal(reconciliar([novo,outro],e),'enviar');
 assert.equal(reconciliar(aplicar([novo,outro],e),e),'aplicado');
 const retirado={...outro,pedido_retirado:true,situacao_separacao:'CANCELADA'};
 const pendente=preparar([base,outro],'coletor_baixar',{...dados,item_id:'81',quantidade:'1'},null,'local-2');
 assert.equal(reconciliar([novo,retirado],pendente),'conflito');
 const fila={base:[novo,retirado],fila:[pendente]};
 assert.equal(projetarFila(fila).conflito,pendente);
 assert.equal(fila.fila.length,1);
 assert.throws(()=>preparar([novo,retirado],'coletor_baixar',pendente.dados,null,'local-3'),/Operação inválida/);
 assert.deepEqual(filtrarDesignacoesColetor([novo,retirado]).map(i=>i.item_id),['80']);
 const feito=aplicar([novo,retirado],e);
 const fim=preparar(feito,'coletor_finalizar',{designacao_id:'80'},null,'local-4');
 assert.equal(reconciliar(feito,fim),'enviar');
 assert.equal(reconciliar(feito.map(i=>({...i,finalizado_em:'2026-12-16T13:00:00Z'})),fim),'aplicado');
 assert.equal(aplicar(feito,fim)[1].finalizacao_pendente,undefined);
 const antesRetirada=preparar([feito[0],{...outro,situacao_separacao:'SEPARADO',quantidade_separada:1}],'coletor_finalizar',{designacao_id:'80'},null,'local-5');
 assert.equal(reconciliar(feito,antesRetirada),'conflito');
 assert.throws(()=>preparar([retirado],'coletor_finalizar',{designacao_id:'80'},null,'local-6'),/Abra a designação/);
 // O indicador é exclusivo do contrato novo; não altera registros antigos.
 assert.equal(filtrarDesignacoesColetor([{...retirado,snapshot_versao:undefined}]).length,1);
});

test('gestão independente: interface solicita projeção apenas na aba administrativa e retira por pedido',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../producao/departamentos-ui.mjs',import.meta.url),'utf8');
 assert.ok(ui.includes("!somenteLeitura&&abaAtual==='designacoes'?{gestao_independente:true}:{}"));
 assert.ok(ui.includes("const recarregarGestao=!somenteLeitura&&mudou&&((abaAtual==='designacoes')!==(aba==='designacoes'))"));
 assert.ok(ui.includes("interrupcao:'retirar_pedido',pedido_pk:String(i.pedido_pk),motivo,confirmacao:true"));
 assert.ok(ui.includes("i.pedido_cancelado===true&&i.pedido_retirado!==true&&i.pedido_pk"));
 assert.ok(ui.includes("total - concluidos - rev - retiradosPendentes"));
 assert.ok(ui.includes("d.snapshot_versao!==1 && itens.every"));
});

test('gestão 6C.5: prévia, consumo atômico e conferência só pelo protocolo v2',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ui=await readFile(new URL('../producao/departamentos-ui.mjs',import.meta.url),'utf8');
 const handler=await readFile(new URL('../supabase/functions/bigmais-producao/handler.mjs',import.meta.url),'utf8');
 const sql=await readFile(new URL('../supabase/producao/designacoes-independentes-gestao-fase6c5-v740.sql',import.meta.url),'utf8');
 for(const op of ['previa_complemento_v740','criar_complemento_v740','conferir_complemento_v740']){
  assert.ok(ui.includes("'"+op+"_v2'"),'A interface precisa usar v2: '+op);
  assert.ok(handler.includes("'"+op+"'"),'Handler desconhece a operação '+op);
  assert.ok(sql.includes("'"+op+"'"),'RPC candidato sem despacho '+op);
 }
 assert.match(handler,/if\(!v2&&\['previa_complemento_v740'/);
 assert.match(ui,/chavesComplementoIndependente\.get\(idChave\)/);
 assert.match(ui,/!x\.complemento_de && x\.concluido_em/);
 assert.match(sql,/PERFORM pg_advisory_xact_lock\(6192026,2\);[\s\S]*?producao_reservar_complemento_v740\([\s\S]*?producao_consumir_reserva_v740\(/);
 assert.match(sql,/producao_autorizar_escrita_v2\(p_ator,p_sessao,'complementar'\)/);
 assert.match(sql,/REVOKE ALL ON FUNCTION bigmais_exp\.producao_gestao_complemento_v740/);
});

test('offline fase 7A: fila pendente força comunicação no próximo coletor_listar',async()=>{
 const {readFile}=await import('node:fs/promises');
 const app=await readFile(new URL('../coletor/app.mjs',import.meta.url),'utf8');
 assert.match(app,/pendentesMedidos !== pendentesEnviados/);
 assert.match(app,/pendentesEnviados=pendentesMedidos/);
 assert.match(app,/op === 'coletor_listar'/);
 const sql=await readFile(new URL('../supabase/producao/designacoes-independentes-offline-fase7a-v740.sql',import.meta.url),'utf8');
 assert.match(sql,/DISTINCT ON \(m\.equipamento\)/);
 assert.match(sql,/pendentes IS DISTINCT FROM 0/);
 assert.match(sql,/NOT EXISTS\([\s\S]*?reserva_complemento_v740=z\.chave/);
 assert.match(sql,/producao_coletor_tem_pendencias_v740\(d\.separador_auth_id\)/);
});

test('histórico 8B: CSV de snapshots preserva envio e neutraliza fórmulas',async()=>{
 const {csvHistoricoDesignacoesV740}=await import('../producao/departamentos-ui.mjs');
 const linhas=[
  {snapshot_versao:1,designacao_id:'70',pedido_id:'2025',sku:'1234',descricao:'=HYPERLINK("inseguro")',
   quantidade_designada:3,quantidade_separada:2,unidade_designada:'UN',situacao_separacao:'DIVERGENCIA'},
  {designacao_id:'15',pedido_id:'2025',descricao:'legado',quantidade_designada:6}
 ];
 const csv=csvHistoricoDesignacoesV740(linhas);
 assert.ok(csv.startsWith('\uFEFF'));
 assert.ok(csv.includes('\r\n'));
 assert.ok(csv.includes("'=HYPERLINK"));
 assert.equal(csv.split('\r\n').filter(Boolean).length,2);
 assert.ok(csv.includes('"70"'));
 assert.ok(!csv.includes('legado'));
});

test('candidata 7.4.0: portal, coletor, PWA e novidades usam a mesma versão',async()=>{
 const {readFile}=await import('node:fs/promises');
 const ler=async p=>readFile(new URL('../'+p,import.meta.url),'utf8');
 const versao=JSON.parse(await ler('versao.json'));
 assert.equal(versao.versao,'v7.4.0');
 for(const p of ['index.html','coletor/index.html','coletor/acougue.html']){
  const s=await ler(p);
  assert.match(s,/portal-versao" content="v7\.4\.0"/);
 }
 const sw=await ler('coletor/sw.js');
 const app=await ler('coletor/app.mjs');
 const portal=await ler('global/js/portal-supabase.js');
 const noticias=await ler('global/js/novidades-portal.js');
 assert.match(sw,/bigmais-coletor-prod-static-7\.4\.0/);
 assert.match(sw,/app\.mjs\?v=v7\.4\.0/);
 assert.match(app,/offline\.mjs\?v=v7\.4\.0/);
 assert.match(portal,/departamentos-ui\.mjs\?v=v7\.4\.0/);
 assert.match(noticias,/2026-12-v740-designacoes/);
 assert.match(noticias,/Designações independentes — 7\.4\.0/);
});
