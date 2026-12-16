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


test('manifesto, ambiente oficial e novidades da revisão final',()=>{const h=ler('index.html'),c=ler('global/js/config.js'),n=ler('global/js/novidades-portal.js');assert.equal(JSON.parse(ler('versao.json')).versao,'v7.3.0');assert.ok(c.includes('"v7.3.0"'));assert.ok(c.includes('"producao"'));assert.match(h,/name="portal-comunicacao" content="producao"/);assert.ok(n.includes('rotas diferentes'));assert.ok(n.includes('vinculadas à designação'));assert.ok(n.includes('dados registrados no encerramento'));assert.ok(h.includes('novidades-portal.js?v=v7.3.0-r5'));});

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
 assert.ok(app.includes('acougue-ui.mjs?v=v7.3.0-r8'));assert.ok(html.includes('app.mjs?v=v7.3.0-r8'));assert.ok(sw.includes('acougue-ui.mjs?v=v7.3.0-r8'));assert.ok(sw.includes('app.mjs?v=v7.3.0-r8'));
});
