CREATE OR REPLACE FUNCTION bigmais_exp.agenda_operacional_listar_v1(p_inicio date, p_fim date, p_loja text, p_categoria text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare lojas jsonb; itens jsonb; hoje date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 if auth.uid() is null then raise exception using errcode='42501',message='Agenda não autorizada.';end if;
 if p_inicio is null or p_fim is null or p_inicio<date '0001-01-01' or p_fim>date '9999-12-31' or p_fim<p_inicio or p_fim-p_inicio>366
 or p_categoria is null or p_categoria not in ('todos','evento','ferias','folga') then raise exception using errcode='22023',message='Confira o período (até 367 dias) e a categoria.';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'rotulo','Loja '||l.numero||' - '||l.nome) order by l.numero),'[]'::jsonb)
 into lojas from bigmais_exp.lojas l where bigmais_exp.colaboradores_pode_v1('consultar_agenda',l.id);
 if jsonb_array_length(lojas)=0 or (p_loja is not null and not exists(select 1 from jsonb_array_elements(lojas) x where x->>'id'=p_loja)) then
 raise exception using errcode='42501',message='Agenda ou loja não autorizada.';end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.inicio,q.hora_inicio nulls first,q.nome,q.registro),'[]'::jsonb) into itens from (
 select r.id registro,e.nome,r.loja_id loja,
 case when r.tipo in ('ferias','folga') then r.tipo else 'evento' end categoria,
 case when r.tipo='ferias' then 'Férias' when r.tipo='folga' then 'Folga' else coalesce(aj.titulo,r.titulo) end titulo,
 r.tipo,o.inicio,o.fim,to_char(case when aj.editada then aj.hora_inicio else r.hora_inicio end,'HH24:MI') hora_inicio,to_char(case when aj.editada then aj.hora_fim else r.hora_fim end,'HH24:MI') hora_fim,r.frequencia,r.repetir_ate,
 (r.compartilhar_agenda and o.inicio>=hoje and bigmais_exp.colaboradores_pode_v1('gerenciar_eventos',r.loja_id) and bigmais_exp.registro_colaborador_alvo_v1(r.pessoa_id)) pode_editar,
 case when r.compartilhar_agenda and o.inicio>=hoje and bigmais_exp.colaboradores_pode_v1('gerenciar_eventos',r.loja_id) and bigmais_exp.registro_colaborador_alvo_v1(r.pessoa_id) then r.agenda_revisao else null end revisao
 from bigmais_exp.colaboradores_registros r
 join bigmais_exp.colaboradores_vinculos v on v.pessoa_id=r.pessoa_id and v.loja_id=r.loja_id and v.criado_em=r.ciclo_vinculo
 join bigmais_exp.entregadores e on e.id=v.pessoa_id
 cross join lateral bigmais_exp.agenda_ocorrencias_v1(r.data_inicio,coalesce(r.data_fim,r.data_inicio),r.frequencia,r.repetir_ate,p_inicio,p_fim) o
 cross join lateral bigmais_exp.agenda_ajuste_v1(r.id,o.inicio) aj
 where r.excluido_em is null and not aj.cancelada and e.status='Ativo' and v.inicio_vinculo<=hoje and v.fim_vinculo is null and r.loja_id=any(e.lojas_funcionais)
 and r.data_inicio<=p_fim and (r.tipo in ('ferias','folga') or (r.compartilhar_agenda and r.tipo in ('reuniao','alinhamento','treinamento','reconhecimento','compromisso','demanda')))
 and exists(select 1 from jsonb_array_elements(lojas) x where x->>'id'=r.loja_id)
 and (p_loja is null or r.loja_id=p_loja)
 and (p_categoria='todos' or p_categoria=case when r.tipo in ('ferias','folga') then r.tipo else 'evento' end)
 limit 2001
 ) q;
 -- Eventos externos: a autorização do remetente e a loja são revalidadas a cada leitura.
 if p_categoria in ('todos','evento') then
   itens:=itens||coalesce((
     select jsonb_agg(jsonb_build_object(
       'registro','google:'||md5(x.google_id),
       'nome',e.nome,'loja',a.loja_id,'categoria','evento',
       'titulo',x.titulo||' · Google Agenda','tipo','compromisso',
       'inicio',(x.inicio at time zone 'America/Sao_Paulo')::date,
       'fim',greatest((x.inicio at time zone 'America/Sao_Paulo')::date,((x.fim-interval '1 microsecond') at time zone 'America/Sao_Paulo')::date),
       'hora_inicio',case when not x.dia_inteiro then to_char(x.inicio at time zone 'America/Sao_Paulo','HH24:MI') end,
       'hora_fim',case when not x.dia_inteiro then to_char(x.fim at time zone 'America/Sao_Paulo','HH24:MI') end,
       'frequencia','unica','repetir_ate',null,'pode_editar',false,'revisao',null,
       'pessoa_externa',x.pessoa_id
     ))
     from bigmais_exp.agenda_externa_eventos_v1 x
     join bigmais_exp.agenda_externa_autorizados_v1() a on a.email=x.organizador and a.pessoa_id=x.pessoa_id and a.loja_id=x.loja_id
     join bigmais_exp.entregadores e on e.id=x.pessoa_id
     where x.ativo
       and exists(select 1 from jsonb_array_elements(lojas) l where l->>'id'=a.loja_id)
       and (p_loja is null or a.loja_id=p_loja)
       and x.inicio<((p_fim+1)::timestamp at time zone 'America/Sao_Paulo')
       and x.fim>(p_inicio::timestamp at time zone 'America/Sao_Paulo')
   ),'[]'::jsonb);
   select coalesce(jsonb_agg(j order by j->>'inicio',j->>'hora_inicio' nulls first,j->>'nome',j->>'registro'),'[]'::jsonb)
     into itens from jsonb_array_elements(itens) j;
 end if;
 if jsonb_array_length(itens)>2000 then raise exception using errcode='22023',message='Muitas ocorrências. Reduza o período ou filtre a loja.';end if;
 return jsonb_build_object('lojas',lojas,'itens',itens,'inicio',p_inicio,'fim',p_fim,'hoje',hoje);
end;
$function$;
notify pgrst,'reload schema';
