-- Etapa operacional opcional de trocas e devoluções; não altera status principal.
create or replace function bigmais_consulta_privada.motorista_em_rota(p_id text)
returns boolean language sql stable set search_path='' as $$
  select coalesce((select 'motorista_rota_inicio'=any(e.campos)
    from bigmais_consulta_privada.eventos_solicitacao e
    where e.registro_id=p_id and (e.estado is distinct from e.estado_anterior
      or e.campos && array['motorista_rota_inicio','motorista_rota_desfeito'])
    order by e.evento_id desc limit 1),false)
$$;
revoke all on function bigmais_consulta_privada.motorista_em_rota(text) from public,anon,authenticated;

create or replace function public.bigmais_exp_motorista_rota_lista_v1(p_protocolos text[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception using errcode='42501',message='Acesso não autorizado'; end if;
  if p_protocolos is null or cardinality(p_protocolos)>100 then raise exception using errcode='22023',message='Lista inválida'; end if;
  return (select coalesce(jsonb_object_agg(s.protocolo,bigmais_consulta_privada.motorista_em_rota(s.id)),'{}'::jsonb)
    from bigmais_exp.solicitacoes s where s.protocolo=any(p_protocolos)
      and s.tipo in ('DEV','TRC') and s.status='Em andamento' and bigmais_exp.pode_exp('consultar',s.loja));
end $$;
revoke all on function public.bigmais_exp_motorista_rota_lista_v1(text[]) from public,anon;
grant execute on function public.bigmais_exp_motorista_rota_lista_v1(text[]) to authenticated;

create or replace function public.bigmais_exp_motorista_rota_v1(p_protocolo text,p_ativo boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s bigmais_exp.solicitacoes%rowtype; u text; atual boolean; instante timestamptz;
begin
  if auth.uid() is null or p_protocolo is null or p_ativo is null then raise exception using errcode='42501',message='Operação não autorizada'; end if;
  select a.usuario_id into u from bigmais_exp.acessos_auth_exp a where a.auth_id=auth.uid() and a.ativo for share;
  if u is null then raise exception using errcode='42501',message='Operação não autorizada'; end if;
  select * into s from bigmais_exp.solicitacoes x where x.protocolo=p_protocolo
    and bigmais_exp.pode_exp('consultar',x.loja) and bigmais_exp.pode_exp('editar_dev_trc',x.loja) for update;
  if not found then raise exception using errcode='42501',message='Operação não autorizada'; end if;
  if s.tipo not in ('DEV','TRC') or s.status<>'Em andamento' or coalesce(s.json_completo->'entregueEmLoja'='true'::jsonb,false) then
    raise exception using errcode='23514',message='Solicitação não elegível para rota'; end if;
  atual:=bigmais_consulta_privada.motorista_em_rota(s.id);
  if atual is distinct from p_ativo then
    instante:=clock_timestamp();
    insert into bigmais_consulta_privada.eventos_solicitacao(protocolo,registro_id,ocorrido_em,acao,estado_anterior,estado,campos,ator)
      values(s.protocolo,s.id,instante,'alteracao',s.status,s.status,array[case when p_ativo then 'motorista_rota_inicio' else 'motorista_rota_desfeito' end],auth.uid());
    insert into bigmais_exp.auditoria(id,data_hora,usuario_id,acao,referencia,resultado)
      values('exp-rpc-'||gen_random_uuid()::text,instante,u,case when p_ativo then 'motorista_rota_inicio' else 'motorista_rota_desfeito' end,s.protocolo,'sucesso');
  end if;
  return jsonb_build_object('sucesso',true,'protocolo',s.protocolo,'em_rota',p_ativo);
end $$;
revoke all on function public.bigmais_exp_motorista_rota_v1(text,boolean) from public,anon;
grant execute on function public.bigmais_exp_motorista_rota_v1(text,boolean) to authenticated;

CREATE OR REPLACE FUNCTION bigmais_consulta_privada.consultar(p_codigo text, p_origem text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s bigmais_exp.solicitacoes%rowtype; n integer; janela timestamptz := date_trunc('minute',clock_timestamp()); doc text; tel text; nome text; valor text; itens jsonb; eventos jsonb; registro text; basica boolean; inicio_eventos timestamptz; abertura_real timestamptz;
begin
  if p_codigo is null or (p_codigo !~ '^[0-9a-f]{32}$' and p_codigo !~ '^(DEV|TRC|EST)-[0-9]{6}-[0-9]{4,9}$') then return jsonb_build_object('erro','nao_encontrado'); end if;
  insert into bigmais_consulta_privada.limites as l values('global',janela,1)
    on conflict(chave) do update set minuto=excluded.minuto,tentativas=case when l.minuto=excluded.minuto then least(l.tentativas+1,301) else 1 end returning tentativas into n;
  if n>300 then return jsonb_build_object('erro','limite'); end if;
  delete from bigmais_consulta_privada.limites where minuto<janela-interval '2 minutes';
  insert into bigmais_consulta_privada.limites as l values('origem:'||left(coalesce(p_origem,'desconhecida'),64),janela,1)
    on conflict(chave) do update set minuto=excluded.minuto,tentativas=case when l.minuto=excluded.minuto then least(l.tentativas+1,21) else 1 end returning tentativas into n;
  if n>20 then return jsonb_build_object('erro','limite'); end if;
  basica := p_codigo ~ '^(DEV|TRC|EST)-[0-9]{6}-[0-9]{4,9}$';
  if basica then
    select x.* into s from bigmais_exp.solicitacoes x where x.protocolo=p_codigo;
  else
    select x.* into s from bigmais_consulta_privada.protocolos p join bigmais_exp.solicitacoes x on x.protocolo=p.protocolo
      where p.codigo=p_codigo and p.expira_em>now() and p.identidade=md5(jsonb_build_array(x.id,x.cpf,x.cliente,x.telefone,x.pedido,x.loja)::text);
  end if;
  if not found then return jsonb_build_object('erro','nao_encontrado'); end if;
  registro:=case when s.data_solicitacao ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}( às [0-9]{2}:[0-9]{2}(:[0-9]{2})?)?$' then s.data_solicitacao else null end;
  select min(h.ocorrido_em), min(h.ocorrido_em) filter(where h.acao='abertura')
    into inicio_eventos, abertura_real from bigmais_consulta_privada.eventos_solicitacao h
    where h.protocolo=s.protocolo and h.registro_id=s.id;
  if abertura_real is not null then
    registro:=to_char(abertura_real at time zone 'America/Sao_Paulo','DD/MM/YYYY "às" HH24:MI');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('estado',e.estado,'quando',to_char(e.data_hora at time zone 'America/Sao_Paulo','DD/MM/YYYY "às" HH24:MI')) order by e.data_hora,e.id),'[]'::jsonb) into eventos
  from (
    select a.id::text,a.data_hora,case a.acao when 'encaminhar_financeiro' then 'Aguardando Financeiro' when 'concluir_estorno' then 'Concluída' when 'concluir_dev_trc' then 'Concluída' when 'cancelar_solicitacoes' then 'Cancelada' when 'reabrir_solicitacoes' then 'Em andamento' end estado
    from bigmais_exp.auditoria a where a.referencia=s.protocolo and a.data_hora < coalesce(inicio_eventos,'infinity'::timestamptz) and a.acao in ('encaminhar_financeiro','concluir_estorno','concluir_dev_trc','cancelar_solicitacoes','reabrir_solicitacoes')
    and (a.resultado='sucesso' or (a.acao='concluir_dev_trc' and a.resultado like '%"depois": "Concluída"%') or (a.acao='cancelar_solicitacoes' and a.resultado like '%"depois": "Cancelada"%') or (a.acao='reabrir_solicitacoes' and a.resultado like '%"depois": "Em andamento"%'))
    union all
    select 'evento-'||h.evento_id::text,h.ocorrido_em,h.estado
      from bigmais_consulta_privada.eventos_solicitacao h
      where h.protocolo=s.protocolo and h.registro_id=s.id
      and ((h.acao='alteracao' and h.estado is distinct from h.estado_anterior) or (h.acao='abertura' and h.estado<>'Em andamento'))
    union all
    select 'rota-'||h.evento_id::text,h.ocorrido_em,'Motorista a caminho'
      from bigmais_consulta_privada.eventos_solicitacao h
      where s.tipo in ('DEV','TRC') and h.protocolo=s.protocolo and h.registro_id=s.id
        and 'motorista_rota_inicio'=any(h.campos)
        and not coalesce((
          select 'motorista_rota_desfeito'=any(n.campos)
          from bigmais_consulta_privada.eventos_solicitacao n
          where n.registro_id=h.registro_id and n.evento_id>h.evento_id
            and (n.estado is distinct from n.estado_anterior or n.campos && array['motorista_rota_inicio','motorista_rota_desfeito'])
          order by n.evento_id limit 1
        ),false)
    union all
    select 'comprovante',s.comprovante_registrado_em,'Concluída'
      where s.tipo='EST' and s.status='Concluída' and s.comprovante_registrado_em is not null
      and s.comprovante_registrado_em < coalesce(inicio_eventos,'infinity'::timestamptz)
      and not exists(select 1 from bigmais_exp.auditoria a where a.referencia=s.protocolo and a.acao='concluir_estorno' and a.resultado='sucesso' and a.data_hora < coalesce(inicio_eventos,'infinity'::timestamptz))
    order by data_hora desc,id desc limit 100
  ) e;
  if basica then
    return jsonb_build_object('protocolo',s.protocolo,'tipo',s.tipo,'status',s.status,'consultaBasica',true,'registro',registro,'eventos',eventos);
  end if;
  doc:=regexp_replace(coalesce(s.cpf,''),'[^0-9]','','g');
  doc:=case length(doc) when 11 then left(doc,3)||'.***.'||substring(doc,7,3)||'-**' when 14 then left(doc,2)||'.***.***/****-**' else null end;
  tel:=regexp_replace(coalesce(s.telefone,''),'[^0-9]','','g');
  if length(tel) in (12,13) and left(tel,2)='55' then tel:=substring(tel,3); end if;
  tel:=case when length(tel) in (10,11) then '('||left(tel,2)||') *****-'||right(tel,4) else null end;
  select string_agg(case when ord=1 then left(p,40) else left(p,1)||'.' end,' ' order by ord) into nome
  from regexp_split_to_table(btrim(coalesce(s.cliente,'')),'\s+') with ordinality t(p,ord) where ord<=6 and p<>'';
  valor:=case when s.tipo='EST' and coalesce(s.json_completo->>'valorDevolvido',s.json_completo->>'valorEstorno') ~ '^R\$\s*[0-9.,]+( \(Não pago\))?$' then left(coalesce(s.json_completo->>'valorDevolvido',s.json_completo->>'valorEstorno'),40) else null end;
  select coalesce(jsonb_agg(jsonb_build_object('descricao',left(p->>'descricao',160),'quantidade',left(p->>'quantidade',20),'unidade',left(p->>'unidade',20))),'[]'::jsonb) into itens
  from (select p from jsonb_array_elements(case when jsonb_typeof(s.json_completo->'produtos')='array' then s.json_completo->'produtos' else '[]'::jsonb end) p limit 100) q;
  return jsonb_build_object('protocolo',s.protocolo,'consultaBasica',false,'registro',registro,'eventos',eventos,'tipo',s.tipo,'status',s.status,'data',left(s.data_solicitacao,10),'loja',left(s.loja,120),'pedido',case when s.pedido ~ '^#?[0-9]{1,20}$' then s.pedido else null end,'cliente',nome,'documento',doc,'telefone',tel,'valor',valor,'produtos',itens,'compraInteira',coalesce(s.json_completo->'compraInteira'='true'::jsonb,false));
end $function$;
