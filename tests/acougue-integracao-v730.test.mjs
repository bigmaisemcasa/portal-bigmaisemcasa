import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {noPeriodoAcougue,faixaPeriodoAcougue} from '../producao/acougue-periodo.mjs';
import {filaAcougue,designacoesProntas,resumoHistoricoAcougue} from '../producao/acougue-ui.mjs';
import {resultadoItemAcougue,mascararQuantidadeAvulsa} from '../producao/acougue-gestao.mjs';
const ler=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('tablet dia vigente em São Paulo',()=>{const agora=new Date('2026-12-16T01:00:00Z');assert.deepEqual(faixaPeriodoAcougue(undefined,agora),['2026-12-15','2026-12-15']);assert.ok(noPeriodoAcougue({data_prevista:'2026-12-15'},'hoje',agora));assert.equal(noPeriodoAcougue({data_prevista:'2026-12-16'},'hoje',agora),false);});
test('fila por envio e elegibilidade explícita do servidor',()=>{const i=(d,p,n,t)=>({designacao_id:d,item_id:n,pedido_id:p,descricao:n,designacao_enviada_em:t,painel_preparo:true,situacao_separacao:'DESIGNADO'});const rows=[i('2','1','A','2026-12-15T13:01:00Z'),i('1','9','Z','2026-12-15T13:00:00Z'),i('1','9','A','2026-12-15T13:00:00Z'),{...i('3','1','B','2026-12-15T12:00:00Z'),painel_preparo:false,departamento:'ACOUGUE'}];assert.deepEqual(filaAcougue(rows).map(x=>[x.designacao_id,x.descricao]),[['1','A'],['1','Z'],['2','A']]);});
test('encerramento e resultado respeitam a autorização',()=>{const i={designacao_id:'1',canal_inicio:'ACOUGUE',situacao_separacao:'DIVERGENCIA'};assert.deepEqual(designacoesProntas([{...i,aguardando_cliente:true}]),[]);assert.deepEqual(designacoesProntas([{...i,sugestoes:[{situacao:'PENDENTE'}]}]),[]);assert.deepEqual(designacoesProntas([i]),['1']);assert.equal(resultadoItemAcougue({...i,sugestoes:[{situacao:'PENDENTE',decisao_cliente:'AGUARDANDO'}]}),'cliente');assert.equal(mascararQuantidadeAvulsa('1500','KG'),'1,500');assert.deepEqual(resumoHistoricoAcougue([{situacao:'PREPARADO'},{situacao:'INDISPONIVEL'},{situacao:'RECUSADA'}]),{preparados:1,faltas:1,recusas:1});});
test('contratos de integração e isolamento',()=>{const h=ler('index.html'),app=ler('coletor/app.mjs'),sql=ler('supabase/producao/acougue-v730.sql'),edge=ler('supabase/functions/bigmais-producao/handler.mjs');assert.ok(h.indexOf('id="producaoAcougueGestao"')<h.indexOf('id="producaoColetorAcesso"'));assert.match(app,/retomarLocal=false;permitirFallback=false/);assert.match(app,/designacoesPendentes/);assert.match(app,/request: offline.request/);assert.match(edge,/p_canal:'COLETOR'/);assert.match(sql,/producao_acougue_config_v1/);assert.match(sql,/VALUES\(true,false\)/);assert.match(sql,/GRANT EXECUTE ON FUNCTION public.bigmais_exp_acougue_v1/);assert.match(sql,/REVOKE ALL ON FUNCTION.*FROM PUBLIC,anon,authenticated/);assert.match(sql,/d.modo_separacao IS DISTINCT FROM 'PEDIDO'/);assert.match(sql,/sug.decisao_cliente<>'APROVADA'/);assert.match(ler('producao/acougue-ui.mjs'),/noPeriodoAcougue\(i,'hoje'\)/);});

test('falha de consulta bloqueia ações e reconexão atualiza ambos os painéis',()=>{const ui=ler('producao/acougue-ui.mjs'),gestao=ler('producao/acougue-gestao.mjs');assert.ok(ui.includes("!valido&&b.dataset.exigeFila==='sim'"));assert.ok(gestao.includes('podeEnviar=false;nova.hidden=true;render()'));for(const s of [ui,gestao]){assert.ok(s.includes("window.addEventListener('online',reconectar)"));assert.ok(s.includes("window.removeEventListener('online',reconectar)"));}});

test('sugestão do item usa operação vinculada e avulsa permanece independente',()=>{const g=ler('producao/acougue-gestao.mjs');assert.ok(g.includes("bot('Enviar sugestão',()=>enviarVinculada(i))"));assert.ok(g.includes("const base={designacao_id:String(i.designacao_id),item_id:String(i.item_id)}"));assert.ok(g.includes("req('enviar',{...base,sugestao:"));assert.ok(g.includes("req('enviar_avulsa',{chave"));assert.ok(g.includes('Confirme a decisão do cliente antes de liberar o preparo'));});

test('migração contém quatro funções completas, sem corpo duplicado',()=>{const s=ler('supabase/producao/acougue-v730.sql');assert.equal((s.match(/CREATE OR REPLACE FUNCTION/g)||[]).length,4);assert.equal((s.match(/END \$function\$;/g)||[]).length,3);assert.doesNotMatch(s,/^\s*THEN RAISE EXCEPTION/m);});


test('manifesto, ambiente oficial e novidades da revisão final',()=>{const h=ler('index.html'),c=ler('global/js/config.js'),n=ler('global/js/novidades-portal.js');assert.equal(JSON.parse(ler('versao.json')).versao,'v7.4.0');assert.ok(c.includes('"v7.4.0"'));assert.ok(c.includes('"producao"'));assert.match(h,/name="portal-comunicacao" content="producao"/);assert.ok(n.includes('rotas diferentes'));assert.ok(n.includes('vinculadas à designação'));assert.ok(n.includes('dados registrados no encerramento'));assert.ok(h.includes('novidades-portal.js?v=v7.4.0-r5'));});

test('interrupção segura de designações preserva confirmação e encaminhamento v2',()=>{
 const ui=ler('producao/departamentos-ui.mjs'),gestao=ler('producao/acougue-gestao.mjs'),portal=ler('global/js/portal-supabase.js'),sql=ler('supabase/producao/designacoes-interrupcao-segura-v1.sql');
 assert.ok(ui.includes("cancelar(d.id,'cancelar_aberta')"));
 assert.ok(ui.includes("cancelar(d.id,'encerrar_parcial')"));
 assert.ok(ui.includes('{id,motivo,confirmacao:true,interrupcao}'));
 assert.ok(gestao.includes("op:'cancelar_designacao_v2'"));
 assert.ok(portal.includes("if(body.op==='cancelar_designacao')body={...body,op:'cancelar_designacao_v2'}"));
 assert.ok(sql.includes('aguardando sincronização; sincronize antes de interromper'));
 assert.ok(sql.includes('Resolva as sugestões pendentes'));
 assert.ok(sql.includes('Teste parcial não foi revertido'));
});

test('encerramento fora da separação exige confirmação e mostra motivo de bloqueio',()=>{
 const ui=ler('producao/departamentos-ui.mjs'),gestao=ler('producao/acougue-gestao.mjs'),sql=ler('supabase/producao/designacoes-encerramento-fora-separacao-v1.sql');
 assert.ok(ui.includes("cancelar(d.id,'encerrar_fora_separacao')"));
 for(const c of [ui,gestao]){assert.ok(c.includes("r.situacao==='BLOQUEADA'"));assert.ok(c.includes('SINCRONIZACAO_RECENTE'));assert.ok(c.includes('30 minutos'));}
 assert.ok(sql.includes("p.status_origem=ANY(bigmais_exp.producao_status_elegiveis_v1())"));
 assert.ok(sql.includes("interval '30 minutes'"));
 assert.ok(sql.includes("p_dados->'confirmacao' IS DISTINCT FROM 'true'::jsonb"));
 assert.ok(sql.includes('Pendências modificadas'));
});

test('transferências são explícitas, limitadas à mesma loja e departamento, e incluem revisão da origem',async()=>{
 const {transferenciasGrupoSeparacao}=await import('../producao/grupos-separacao.mjs');
 const grupos=[{id:'origem',loja:'9',departamento:'HORTIFRUTI',revisao:'3',ativo:true,skus:['37253','10570','outro']},{id:'destino',loja:'9',departamento:'HORTIFRUTI',revisao:'2',skus:['existente']},{id:'outra-loja',loja:'8',departamento:'HORTIFRUTI',revisao:'1',skus:['37253']},{id:'outro-depto',loja:'9',departamento:'ACOUGUE',revisao:'1',skus:['10570']},{id:'inativo',loja:'9',departamento:'HORTIFRUTI',revisao:'7',ativo:false,skus:['inativo']}];
 assert.deepEqual(transferenciasGrupoSeparacao(grupos,'9','HORTIFRUTI','destino',['10570','existente','37253','inativo']),[{sku:'37253',grupo_id:'origem',revisao:'3'},{sku:'10570',grupo_id:'origem',revisao:'3'},{sku:'inativo',grupo_id:'inativo',revisao:'7'}]);
 assert.deepEqual(transferenciasGrupoSeparacao(grupos,'9','HORTIFRUTI','destino',new Set(['existente'])),[]);
 const ui=ler('producao/grupos-separacao.mjs');assert.ok(ui.includes('payload.transferencias=transferencias'));assert.ok(ui.includes('if(!window.confirm(confirmacao))return;'));assert.ok(!ui.includes('if(outro)c.disabled=true'));
});

test('campo de sugestão solicita teclado numérico e preserva códigos textuais',async()=>{
 const {configurarCampoSugestao}=await import('../producao/acougue-ui.mjs');
 const atributos={},campo={value:'00012345',setAttribute(k,v){atributos[k]=v;}};
 configurarCampoSugestao(campo);
 assert.equal(campo.type,'text');assert.equal(campo.inputMode,'numeric');assert.equal(campo.value,'00012345');
 configurarCampoSugestao(campo,'descricao');assert.equal(campo.inputMode,'text');assert.equal(campo.value,'00012345');
 configurarCampoSugestao(campo,'codigo');assert.equal(campo.inputMode,'numeric');
 const ui=ler('producao/acougue-ui.mjs');assert.ok(ui.includes("dialog('Produto indisponível',false)"));assert.ok(ui.includes("d.showModal();codigo.focus();"));
 const app=ler('coletor/app.mjs'),html=ler('coletor/index.html'),sw=ler('coletor/sw.js');
 assert.ok(app.includes('acougue-ui.mjs?v=v7.4.0-r11'));assert.ok(html.includes('app.mjs?v=v7.4.0-r11'));assert.ok(sw.includes('acougue-ui.mjs?v=v7.4.0-r11'));assert.ok(sw.includes('app.mjs?v=v7.4.0-r11'));
});

test('mapa consolidado mantém unidades explícitas e peso sem contagem da Maçã Gala',async()=>{
 const {gerarMapasProducao,textoUnidadesMapa}=await import('../producao/mapas-producao.mjs');
 const valores=[['0.54',3],['1.08',6],['1.08',6],['0.72',4],['0.72',4],['0.72',4],['0.54',3],['0.36',null],['1.44',8]];
 const linhas=valores.map(([q,n],j)=>({item_id:String(j+1),loja_id:'9',departamento:'HORTIFRUTI',pedido_id:String(j+1),sku:'11752',ean:'1762',descricao:'Maca Gala Unidade',unidade:'KG',qtd_origem:q,observacao:n===null?'':n+' unidade(s).'}));
 const m=gerarMapasProducao(linhas),i=m.consolidado[0];
 assert.equal(i.quantidade,'7.200');assert.equal(i.unidades,null);assert.equal(i.unidades_confirmadas,38);assert.equal(i.peso_sem_unidades,'0.360');assert.equal(textoUnidadesMapa(i),'38 UN + 0,36 kg');
 assert.equal(m.analitico.length,9);assert.equal(m.analitico.filter(x=>x.unidades===null).length,1);
 assert.equal(textoUnidadesMapa(gerarMapasProducao(linhas.filter(x=>x.observacao)).consolidado[0]),'38');
 assert.equal(textoUnidadesMapa(gerarMapasProducao(linhas.map(x=>({...x,observacao:''}))).consolidado[0]),'—');
 assert.equal(textoUnidadesMapa(gerarMapasProducao([{...linhas[0],unidade:'UN',qtd_origem:'3'}]).consolidado[0]),'3');
 assert.equal(gerarMapasProducao(linhas.map((x,j)=>({...x,item_cortado:j===7}))).consolidado[0].unidades,38);
});
test('coletor informa unidades confirmadas e peso não convertido sem presumir peças em revisão',async()=>{
 const {resumoUnidadesPesoParcial,totalUnidadesPeso}=await import('../producao/coletor-ui.mjs');
 const item=(q,n)=>({unidade_designada:'KG',quantidade_designada:q,qtd_origem:q,observacao:n===null?'':n+' unidade(s).',situacao_separacao:'DESIGNADO'});
 const g=[item('0.54',3),item('1.08',6),item('1.08',6),item('0.72',4),item('0.72',4),item('0.72',4),item('0.54',3),item('0.36',null),item('1.44',8)];
 assert.deepEqual(resumoUnidadesPesoParcial(g),{unidades:38,pesoSemUnidades:0.36});
 assert.equal(totalUnidadesPeso(g),null);
 assert.equal(totalUnidadesPeso(g.filter(x=>x.observacao)),38);
 assert.equal(resumoUnidadesPesoParcial(g.filter(x=>x.observacao)),null);
 assert.equal(resumoUnidadesPesoParcial([item('0.36',null)]),null);
 for(const mudanca of [{complemento_de:'1'},{item_cortado:true},{situacao_separacao:'REVISAR'},{quantidade_designada:'0.30'}])assert.equal(resumoUnidadesPesoParcial([{...g[0],...mudanca},g[7]]),null);
});

test('sequência por pedido ou SKU mantém linhas individuais, inclusive entre designações',()=>{
 const i=(d,p,sku,n,id)=>({loja_id:'9',designacao_id:d,pedido_id:p,sku,descricao:n,item_id:id,unidade_designada:'KG',designacao_enviada_em:'2026-12-16T07:0'+d+':00Z',painel_preparo:true,situacao_separacao:'DESIGNADO'});
 const rows=[i('1','101','20','Patinho','1'),i('1','102','10','Alcatra','2'),i('2','101','10','Alcatra','3'),i('2','103','20','Patinho','4'),i('3','104','10','Alcatra','5'),{...i('3','105','10','Alcatra','6'),situacao_separacao:'SEPARADO'},{...i('3','106','10','Alcatra','7'),painel_preparo:false}];
 assert.deepEqual(filaAcougue(rows,'pedido').map(x=>x.item_id),['1','3','2','4','5']);
 assert.deepEqual(filaAcougue(rows,'produto').map(x=>x.item_id),['2','3','5','1','4']);
 assert.deepEqual(filaAcougue(rows).map(x=>x.item_id),['1','3','2','4','5']);
 assert.equal(rows.length,7);
 const ui=ler('producao/acougue-ui.mjs');assert.ok(ui.includes('filaAcougue(rows.filter(recorte),modoFila)'));assert.ok(ui.includes('localStorage.setItem(chaveModo,modoFila)'));assert.ok(ui.includes('[...prioritarias,...orig.filter'));
});
test('instalação independente e cache servem a entrada correta de cada aplicativo',async()=>{
 const {runInNewContext}=await import('node:vm');
 const base='https://example.com/portal/coletor/',a=JSON.parse(ler('coletor/manifest-acougue.json')),c=JSON.parse(ler('coletor/manifest.json'));
 assert.notEqual(new URL(a.id,base).href,new URL(c.id,base).href);
 assert.equal(new URL(a.start_url,base).pathname,'/portal/coletor/acougue.html');
 assert.equal(new URL(a.start_url,base).searchParams.get('modo'),'acougue');
 assert.ok(new URL(a.start_url,base).href.startsWith(new URL(a.scope,base).href));
 assert.equal(new URL(c.start_url,base).pathname,'/portal/coletor/index.html');
 assert.equal(a.orientation,undefined);assert.equal(c.orientation,'portrait-primary');
 const html=ler('coletor/acougue.html'),index=ler('coletor/index.html'),app=ler('coletor/app.mjs'),gestao=ler('producao/acougue-gestao.mjs');
 assert.ok(html.includes('href="./manifest-acougue.json"'));assert.ok(index.includes('href="./manifest.json"'));
 assert.ok(html.includes('app.mjs?v=v7.4.0-r11'));assert.ok(app.includes("location.pathname.endsWith('/acougue.html')"));
 assert.ok(gestao.includes('./coletor/acougue.html?modo=acougue'));
 const handlers={},sw=ler('coletor/sw.js');
 assert.ok(sw.includes("'./acougue.html'"));assert.ok(sw.includes("'./manifest-acougue.json'"));
 runInNewContext(sw,{URL,Response,Promise,Set,self:{registration:{scope:base},location:{origin:'https://example.com'},addEventListener:(n,f)=>handlers[n]=f},caches:{open:async()=>({match:async p=>p})},fetch:()=>{throw Error('Não deveria acessar a rede');}});
 const navegar=url=>new Promise(resolve=>handlers.fetch({request:{url:base+url,mode:'navigate',method:'GET'},respondWith:r=>resolve(r)}));
 assert.equal(await navegar('acougue.html?modo=acougue'),base+'acougue.html');
 assert.equal(await navegar('index.html'),base+'index.html');
 const legado=await navegar('index.html?modo=acougue');assert.equal(legado.status,302);assert.equal(legado.headers.get('location'),base+'acougue.html?modo=acougue');
});

test('aguardar cliente nunca bloqueia itens do mesmo pedido nem novas designações',async()=>{
 const {pendenciasClienteAcougue}=await import('../producao/acougue-ui.mjs');
 const item=(d,i,p,estado,extra={})=>({designacao_id:d,item_id:i,pedido_id:p,loja_id:'9',sku:i,descricao:'Produto '+i,unidade_designada:'KG',painel_preparo:true,canal_inicio:'ACOUGUE',situacao_separacao:estado,...extra});
 const espera=item('21','1','100','DIVERGENCIA',{aguardando_cliente:true});
 const outro=item('21','2','100','DESIGNADO');
 const nova=item('32','3','200','DESIGNADO',{canal_inicio:null});
 const pronta=item('31','4','300','SEPARADO');
 const rows=[espera,outro,nova,pronta];
 for(const modo of ['pedido','produto']){
   assert.deepEqual(filaAcougue(rows,modo).map(x=>x.item_id),['2','3']);
   assert.deepEqual(filaAcougue([espera,nova],modo).map(x=>x.item_id),['3']);
   assert.deepEqual(filaAcougue([espera,{...outro,situacao_separacao:'SEPARADO'},nova],modo).map(x=>x.item_id),['3']);
   assert.deepEqual(filaAcougue([{...espera,situacao_separacao:'DESIGNADO'},nova],modo).map(x=>x.item_id),['3']);
 }
 assert.deepEqual(designacoesProntas(rows),['31']);
 assert.deepEqual(pendenciasClienteAcougue(rows).map(x=>x.item_id),['1']);
 assert.deepEqual(pendenciasClienteAcougue([{...espera,aguardando_cliente:false}]),[]);
 assert.deepEqual(designacoesProntas([{...espera,aguardando_cliente:false,sugestoes:[{situacao:'PENDENTE',decisao_cliente:'APROVADA'}]},pronta]),['31']);
 const ui=ler('producao/acougue-ui.mjs');assert.ok(ui.includes('outros preparos liberados'));assert.ok(ui.includes("if(valido)aoMudarDesignacao?.('')"));assert.ok(ui.includes("s.decisao_cliente==='APROVADA'&&s.quantidade_autorizada!=null"));
});

test('relatório inclui originais, alternativas e avulsas sem misturar quantidades',async()=>{
 const {linhasRelatorioAcougue,resumoRelatorioAcougue}=await import('../producao/acougue-gestao.mjs');
 const base={loja:'9 - São Pedro',separador:'Açougueiro',pedido_id:'2412062',designacao_id:'21',descricao:'Salsicha',unidade_designada:'KG',quantidade_designada:'0.500'};
 const orig=[{...base,situacao_separacao:'DIVERGENCIA',quantidade_separada:'0.000',sugestoes:[{descricao:'Salsicha alternativa',unidade:'KG',situacao:'INDISPONIVEL',decisao_cliente:'RECUSADA'}]},{...base,designacao_id:'22',pedido_id:'2412063',situacao_separacao:'SEPARADO',quantidade_separada:'0.500'},{...base,designacao_id:'23',pedido_id:'2412064',situacao_separacao:'DESIGNADO',quantidade_separada:null},{...base,designacao_id:'24',pedido_id:'2412065',situacao_separacao:'DIVERGENCIA',quantidade_separada:'0.100',sugestoes:[{descricao:'Alternativa autorizada',unidade:'KG',situacao:'PREPARADO',decisao_cliente:'APROVADA',quantidade_autorizada:'0.400'}]}];
 const av=[{loja:base.loja,separador:base.separador,pedido_id:'2412066',descricao:'Avulsa',unidade:'UN',quantidade:2,situacao:'PREPARADO'}];
 const ls=linhasRelatorioAcougue(orig,av);
 assert.equal(ls.length,7);assert.equal(ls[0].situacao,'Indisponível');assert.equal(ls[1].situacao,'Recusada');assert.equal(ls[1].designado,null);assert.equal(ls[3].preparado,null);
 assert.equal(ls[4].situacao,'Parcial');assert.equal(ls[5].preparado,'0.400');assert.equal(ls[6].origem,'Avulsa');
 assert.deepEqual(resumoRelatorioAcougue(ls),{designacoes:4,originais:4,alternativas:3,preparados:3,faltas:2,pendentes:1,outras:1});
 const ui=ler('producao/acougue-gestao.mjs'),sql=ler('supabase/producao/acougue-relatorio-data-v1.sql'),css=ler('producao/producao.css');
 assert.ok(ui.includes("req('listar',{data:dia})"));assert.ok(ui.includes("req('avulsas',{data:dia})"));assert.ok(ui.includes("r.data_relatorio!==dia||a.data_relatorio!==dia"));
 assert.ok(sql.includes("p_canal<>'GESTAO'"));assert.ok(css.includes('size: A4 portrait'));
 assert.ok(ui.includes("window.print()"));assert.ok(ui.includes("confirmado!==data.value"));
});

test('relatório agrupado por designação mesmo com pedidos compartilhados e avulsas',async()=>{
 const {linhasRelatorioAcougue,agruparRelatorioAcougue,resumoRelatorioAcougue}=await import('../producao/acougue-gestao.mjs');
 const base={loja:'9',separador:'Açougueiro',unidade_designada:'KG',quantidade_designada:'0.500',situacao_separacao:'SEPARADO',quantidade_separada:'0.500'};
 const orig=[{...base,designacao_id:'31',pedido_id:'1',descricao:'A'},{...base,designacao_id:'21',pedido_id:'9',descricao:'B',sugestoes:[{descricao:'B alternativa',unidade:'KG',situacao:'PENDENTE',decisao_cliente:'AGUARDANDO'}]},{...base,designacao_id:'21',pedido_id:'1',descricao:'C'},{...base,designacao_id:'31',pedido_id:'9',descricao:'D'}];
 const av=[{loja:'9',separador:'Açougueiro',pedido_id:'1',descricao:'Avulsa',unidade:'UN',quantidade:1,situacao:'PENDENTE'}];
 const grupos=agruparRelatorioAcougue(linhasRelatorioAcougue(orig,av));
 assert.deepEqual(grupos.map(g=>g.designacao),['21','31','Avulsa']);
 assert.deepEqual(grupos[0].linhas.map(i=>i.descricao),['C','B','B alternativa']);
 assert.deepEqual(grupos[1].linhas.map(i=>i.pedido),['1','9']);
 assert.equal(resumoRelatorioAcougue(grupos[0].linhas).originais,2);
 assert.equal(resumoRelatorioAcougue(grupos[0].linhas).pendentes,1);
 assert.equal(grupos[2].linhas.length,1);
 const ui=ler('producao/acougue-gestao.mjs'),css=ler('producao/producao.css');
 assert.ok(ui.includes('for(const g of agruparRelatorioAcougue(ls))'));
 assert.ok(ui.includes("'Designação #'+g.designacao"));
 assert.ok(css.includes('.acougue-relatorio-designacao { break-after: avoid'));
});

test('tablet candidato: alertas comerciais não bloqueiam, cancelamento da designação bloqueia',async()=>{
 const {bloqueioSnapshotAcougue,alternativaDisponivelAcougue,avisosSnapshotAcougue}=await import('../producao/acougue-ui.mjs');
 const base={painel_preparo:true,situacao_separacao:'DESIGNADO',designacao_id:'1',item_id:'1',loja_id:'9',pedido_id:'100',descricao:'Carne',sku:'10',unidade_designada:'KG'};
 const cancelado={...base,snapshot_versao:1,bloqueio_origem:null,alertas_origem:['PEDIDO_CANCELADO']};
 const cancelada={...cancelado,item_id:'4',situacao_separacao:'CANCELADA'};
 const aviso={...base,item_id:'2',snapshot_versao:1,bloqueio_origem:null,alertas_origem:['QUANTIDADE_ALTERADA','ROTA_ALTERADA','QUANTIDADE_ALTERADA']};
 const legado={...base,item_id:'3'};
 assert.deepEqual(filaAcougue([cancelado,aviso,legado,cancelada]).map(i=>i.item_id),['1','2','3']);
 assert.equal(bloqueioSnapshotAcougue(legado),false);
 assert.equal(bloqueioSnapshotAcougue(cancelada),true);
 assert.equal(alternativaDisponivelAcougue(cancelada),false);
 assert.equal(alternativaDisponivelAcougue({...cancelado,situacao_separacao:'DIVERGENCIA'}),true);
 assert.equal(alternativaDisponivelAcougue({...aviso,situacao_separacao:'DIVERGENCIA'}),true);
 assert.deepEqual(avisosSnapshotAcougue(aviso),['Quantidade comercial alterada','Rota alterada']);
 assert.deepEqual(avisosSnapshotAcougue(legado),[]);
});

test('pedido cancelado retirado pela gestão não bloqueia outras linhas da designação',async()=>{
 const {filaAcougue,alternativaDisponivelAcougue,designacoesProntas,pendenciasClienteAcougue}=await import('../producao/acougue-ui.mjs');
 const base={snapshot_versao:1,painel_preparo:true,designacao_id:'70',loja_id:'9',canal_inicio:'ACOUGUE',finalizado_em:null,unidade_designada:'KG',descricao:'Carne'};
 const retirado={...base,item_id:'1',pedido_id:'100',pedido_retirado:true,situacao_separacao:'CANCELADA'};
 const baixa={...base,item_id:'2',pedido_id:'100',pedido_retirado:true,situacao_separacao:'DIVERGENCIA',aguardando_cliente:true,sugestoes:[{situacao:'PENDENTE'}]};
 const outro={...base,item_id:'3',pedido_id:'101',pedido_retirado:false,situacao_separacao:'DESIGNADO'};
 assert.deepEqual(filaAcougue([retirado,baixa,outro]).map(i=>i.item_id),['3']);
 assert.equal(alternativaDisponivelAcougue(baixa),false);
 assert.deepEqual(pendenciasClienteAcougue([baixa]),[]);
 assert.deepEqual(designacoesProntas([retirado,baixa,outro]),[]);
 assert.deepEqual(designacoesProntas([retirado,baixa,{...outro,situacao_separacao:'SEPARADO'}]),['70']);
 assert.deepEqual(designacoesProntas([retirado,baixa]),[]);
});

test('relatório de pedido retirado mantém resultados físicos sem contar novas pendências',async()=>{
 const {linhasRelatorioAcougue,resumoRelatorioAcougue,resultadoItemAcougue}=await import('../producao/acougue-gestao.mjs');
 const base={loja:'9',separador:'Teste',designacao_id:'70',pedido_id:'123',pedido_retirado:true,quantidade_designada:1,unidade_designada:'KG'};
 const itens=[{...base,descricao:'Pendente',situacao_separacao:'CANCELADA',quantidade_separada:null},{...base,descricao:'Baixa',situacao_separacao:'DIVERGENCIA',quantidade_separada:0,sugestoes:[{descricao:'Alternativa pendente',situacao:'PENDENTE',decisao_cliente:'APROVADA',quantidade_autorizada:1,unidade:'KG'}]},{...base,descricao:'Preparado',situacao_separacao:'SEPARADO',quantidade_separada:1}];
 const linhas=linhasRelatorioAcougue(itens,[]);
 assert.deepEqual(linhas.map(i=>i.situacao),['Retirado','Indisponível','Retirado','Preparado']);
 const t=resumoRelatorioAcougue(linhas);
 assert.equal(t.pendentes,0);assert.equal(t.preparados,1);assert.equal(t.outras,2);
 assert.equal(resultadoItemAcougue(itens[1]),'revisao');
 const ui=ler('producao/acougue-gestao.mjs'),handler=ler('supabase/functions/bigmais-producao/handler.mjs'),portal=ler('global/js/portal-supabase.js');
 assert.ok(ui.includes("req('retirar_pedido'"));assert.ok(handler.includes("retirar_pedido:'PEDIDO_RETIRADO'"));assert.ok(portal.includes("'gestao_acougue_retirar_pedido'"));
});
