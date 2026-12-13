
create table bigmais_exp.ferias_regras_v1 (
 id bigint generated always as identity primary key,
 vigencia date not null,
 dias_inicio smallint[] not null check (cardinality(dias_inicio) between 1 and 7 and dias_inicio <@ array[1,2,3,4,5,6,7]::smallint[] and array_position(dias_inicio,null) is null),
 repouso smallint[] not null check (cardinality(repouso) between 1 and 6 and repouso <@ array[1,2,3,4,5,6,7]::smallint[] and array_position(repouso,null) is null),
 usar_jornada boolean not null,
 antes_feriado integer not null check (antes_feriado between 2 and 14),
 antes_repouso integer not null check (antes_repouso between 2 and 14),
 aviso integer not null check (aviso between 30 and 90),
 pagamento integer not null check (pagamento between 2 and 30),
 minimo integer not null check (minimo between 5 and 30),
 datas_especiais date[] not null default '{}' check (cardinality(datas_especiais)<=366 and array_position(datas_especiais,null) is null),
 motivo text not null check (length(motivo) between 1 and 300),
 criado_em timestamptz not null default clock_timestamp(),
 criado_por uuid
);
alter table bigmais_exp.ferias_regras_v1 enable row level security;
revoke all on bigmais_exp.ferias_regras_v1 from public,anon,authenticated;
insert into bigmais_exp.ferias_regras_v1(vigencia,dias_inicio,repouso,usar_jornada,antes_feriado,antes_repouso,aviso,pagamento,minimo,motivo)
values ('1900-01-01',array[1,2,3]::smallint[],array[6,7]::smallint[],true,2,2,30,2,5,'Configuração inicial 5x2');
create function bigmais_exp.ferias_regra_data_v1(d date) returns bigmais_exp.ferias_regras_v1 language sql stable set search_path='' as $$
 select * from bigmais_exp.ferias_regras_v1 where vigencia<=d order by vigencia desc,id desc limit 1
$$;
create function bigmais_exp.ferias_feriado_v1(d date) returns text language plpgsql immutable set search_path='' as $$
declare y int:=extract(year from d); a int; b int; c int; h int; l int; m int; n int; pascoa date; fixo text;
begin
 fixo:=case to_char(d,'MM-DD') when '01-01' then 'Confraternização Universal' when '01-30' then 'Aniversário de Governador Valadares' when '04-21' then 'Tiradentes (nacional e data magna de Minas Gerais)' when '05-01' then 'Dia do Trabalho' when '06-13' then 'Santo Antônio' when '09-07' then 'Independência' when '10-12' then 'Nossa Senhora Aparecida' when '11-02' then 'Finados' when '11-15' then 'Proclamação da República' when '11-20' then 'Consciência Negra' when '12-25' then 'Natal' end;
 if fixo is not null then return fixo; end if;
 a:=y%19;b:=y/100;c:=y%100;h:=(19*a+b-b/4-(b-(b+8)/25+1)/3+15)%30;
 l:=(32+2*(b%4)+2*(c/4)-h-c%4)%7;m:=(a+11*h+22*l)/451;n:=h+l-7*m+114;
 pascoa:=make_date(y,n/31,n%31+1);
 return case when d=pascoa-2 then 'Sexta-feira da Paixão' when d=pascoa+60 then 'Corpus Christi' end;
end $$;
create function bigmais_exp.ferias_descanso_v1(p text,d date,r bigmais_exp.ferias_regras_v1) returns boolean language sql stable set search_path='' as $$
 select case when r.usar_jornada and exists(select 1 from bigmais_exp.colaboradores_jornadas j join bigmais_exp.colaboradores_vinculos v on v.pessoa_id=j.pessoa_id and v.criado_em=j.ciclo_vinculo and v.loja_id=j.loja_id where j.pessoa_id=p and j.vigencia_inicio<=d and (j.vigencia_fim is null or j.vigencia_fim>=d))
 then not exists(select 1 from bigmais_exp.colaboradores_jornadas j join bigmais_exp.colaboradores_vinculos v on v.pessoa_id=j.pessoa_id and v.criado_em=j.ciclo_vinculo and v.loja_id=j.loja_id where j.pessoa_id=p and j.vigencia_inicio<=d and (j.vigencia_fim is null or j.vigencia_fim>=d) and j.dia_semana=extract(isodow from d))
 else extract(isodow from d)=any(r.repouso) end
$$;
create function bigmais_exp.ferias_impedimento_v1(p text,d date) returns text language plpgsql stable set search_path='' as $$
declare r bigmais_exp.ferias_regras_v1:=bigmais_exp.ferias_regra_data_v1(d); i int; nome text;
begin
 if not (extract(isodow from d)=any(r.dias_inicio)) then return 'Dia da semana não permitido pelas regras de férias.'; end if;
 for i in 0..r.antes_feriado loop
  nome:=bigmais_exp.ferias_feriado_v1(d+i);
  if nome is not null then return 'Início no feriado ou dentro do bloqueio anterior a '||nome||' ('||to_char(d+i,'DD/MM/YYYY')||').';end if;
  if (d+i)=any(r.datas_especiais) then return 'Data especial bloqueada: '||to_char(d+i,'DD/MM/YYYY')||'.';end if;
 end loop;
 for i in 0..r.antes_repouso loop
  if bigmais_exp.ferias_descanso_v1(p,d+i,r) then return 'Início no repouso ou dentro do bloqueio anterior ao repouso de '||to_char(d+i,'DD/MM/YYYY')||'.';end if;
 end loop;
 return null;
end $$;
create function bigmais_exp.ferias_calcular_v1(p text,di date,df date) returns jsonb language plpgsql stable set search_path='' as $$
declare r bigmais_exp.ferias_regras_v1; erro text; sugestao date; retorno date; dias int; i int;
begin
 if di is null or di<'1900-01-01' or di>'2199-12-31' or df is null or df<di or df>'2200-12-31' then return jsonb_build_object('valido',false,'motivo','Informe datas de início e término válidas.');end if;
 r:=bigmais_exp.ferias_regra_data_v1(di);dias:=df-di+1;erro:=bigmais_exp.ferias_impedimento_v1(p,di);
 if erro is not null then
  for i in 1..90 loop
   if bigmais_exp.ferias_impedimento_v1(p,di+i) is null then sugestao:=di+i;exit;end if;
  end loop;
 end if;
 if dias<r.minimo or dias>30 then erro:=concat_ws(' ',erro,'Duração deve ser entre '||r.minimo||' e 30 dias corridos.');end if;
 for i in 1..90 loop
  if bigmais_exp.ferias_feriado_v1(df+i) is null and not ((df+i)=any((bigmais_exp.ferias_regra_data_v1(df+i)).datas_especiais)) and not bigmais_exp.ferias_descanso_v1(p,df+i,bigmais_exp.ferias_regra_data_v1(df+i)) then retorno:=df+i;exit;end if;
 end loop;
 return jsonb_build_object('valido',erro is null,'motivo',erro,'sugestao',sugestao,'dias',dias,'retorno',retorno,'aviso_ate',di-r.aviso,'pagamento_ate',di-r.pagamento,'regra',r.id);
end $$;
create function bigmais_exp.ferias_regras_acesso_v1() returns boolean language plpgsql stable security definer set search_path='' as $$
declare a uuid:=auth.uid(); s text:=auth.jwt()->>'session_id';
begin
 if a is null or s is null or s !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false;end if;
 return exists(select 1 from auth.sessions x where x.id=s::uuid and x.user_id=a and (x.not_after is null or x.not_after>now()))
 and exists(select 1 from bigmais_exp.acessos_auth_exp x where x.auth_id=a and x.ativo and ('consultar_ferias_folgas'=any(x.acoes) or 'gerenciar_ferias_folgas'=any(x.acoes) or bigmais_exp.raiz54(a)));
end $$;
create function bigmais_exp.ferias_regras_listar_v1() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not bigmais_exp.ferias_regras_acesso_v1() then raise exception 'Acesso não autorizado' using errcode='42501';end if;
 return jsonb_build_object('editar',bigmais_exp.raiz54(auth.uid()),'hoje',(now() at time zone 'America/Sao_Paulo')::date,'atual',to_jsonb(bigmais_exp.ferias_regra_data_v1((now() at time zone 'America/Sao_Paulo')::date))-'criado_por','historico',(select coalesce(jsonb_agg(to_jsonb(x) order by x.vigencia desc,x.id desc),'[]') from (select r.id,r.vigencia,r.dias_inicio,r.repouso,r.usar_jornada,r.antes_feriado,r.antes_repouso,r.aviso,r.pagamento,r.minimo,r.datas_especiais,r.motivo,r.criado_em, a.usuario_id as autor from bigmais_exp.ferias_regras_v1 r left join bigmais_exp.acessos_auth_exp a on a.auth_id=r.criado_por order by r.vigencia desc,r.id desc limit 50) x));
end $$;
create function bigmais_exp.ferias_regras_salvar_v1(p_dados jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare d date; id_novo bigint; dias smallint[]; folgas smallint[];
begin
 if not bigmais_exp.ferias_regras_acesso_v1() or not bigmais_exp.raiz54(auth.uid()) then raise exception 'Apenas administradores autorizados podem alterar regras.' using errcode='42501';end if;
 if p_dados is null or jsonb_typeof(p_dados)<>'object' or length(p_dados::text)>12000 then raise exception 'Configuração inválida.';end if;
 d:=(p_dados->>'vigencia')::date;
 if d is null or d<(now() at time zone 'America/Sao_Paulo')::date or d>'2199-12-31' then raise exception 'Vigência deve ser hoje ou futura.';end if;
 select array_agg(distinct v::smallint) into dias from jsonb_array_elements_text(p_dados->'dias_inicio') v;
 select array_agg(distinct v::smallint) into folgas from jsonb_array_elements_text(p_dados->'repouso') v;
 if dias is null or folgas is null or not exists(select 1 from unnest(dias) x where not x=any(folgas)) then raise exception 'Selecione dias de início e repouso compatíveis.';end if;
 perform pg_advisory_xact_lock(902038,1);
 insert into bigmais_exp.ferias_regras_v1(vigencia,dias_inicio,repouso,usar_jornada,antes_feriado,antes_repouso,aviso,pagamento,minimo,datas_especiais,motivo,criado_por)
 values(d,dias,folgas,(p_dados->>'usar_jornada')::boolean,(p_dados->>'antes_feriado')::int,(p_dados->>'antes_repouso')::int,(p_dados->>'aviso')::int,(p_dados->>'pagamento')::int,(p_dados->>'minimo')::int,array(select distinct x::date from jsonb_array_elements_text(p_dados->'datas_especiais') x),btrim(p_dados->>'motivo'),auth.uid()) returning id into id_novo;
 return jsonb_build_object('id',id_novo,'vigencia',d);
end $$;
create function bigmais_exp.ferias_validar_v1(p_pessoa text,p_inicio date,p_fim date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare loja text;
begin
 select v.loja_id into loja from bigmais_exp.colaboradores_vinculos v where v.pessoa_id=p_pessoa;
 if auth.uid() is null or loja is null or not bigmais_exp.colaboradores_pode_v1('gerenciar_ferias_folgas',loja) or not bigmais_exp.registro_colaborador_alvo_v1(p_pessoa) then raise exception 'Acesso não autorizado' using errcode='42501';end if;
 return bigmais_exp.ferias_calcular_v1(p_pessoa,p_inicio,p_fim);
end $$;
create function bigmais_exp.ferias_validar_registro_v1() returns trigger language plpgsql security definer set search_path='' as $$
declare v jsonb;
begin
 if new.tipo<>'ferias' then return new;end if;
 if tg_op='UPDATE' then if (new.tipo,new.data_inicio,new.data_fim,new.pessoa_id) is not distinct from (old.tipo,old.data_inicio,old.data_fim,old.pessoa_id) then return new;end if;end if;
 v:=bigmais_exp.ferias_calcular_v1(new.pessoa_id,new.data_inicio,new.data_fim);
 if not coalesce((v->>'valido')::boolean,false) then raise exception using errcode='22023',message=(v->>'motivo')||coalesce(' Próxima data válida: '||to_char((v->>'sugestao')::date,'DD/MM/YYYY')||'.','');end if;
 return new;
end $$;
create trigger ferias_validar_registro_v1 before insert or update of tipo,data_inicio,data_fim,pessoa_id on bigmais_exp.colaboradores_registros for each row execute function bigmais_exp.ferias_validar_registro_v1();
create function public.bigmais_exp_ferias_regras_listar_v1() returns jsonb language sql set search_path='' as $$select bigmais_exp.ferias_regras_listar_v1()$$;
create function public.bigmais_exp_ferias_regras_salvar_v1(p_dados jsonb) returns jsonb language sql set search_path='' as $$select bigmais_exp.ferias_regras_salvar_v1(p_dados)$$;
create function public.bigmais_exp_ferias_validar_v1(p_pessoa text,p_inicio date,p_fim date) returns jsonb language sql set search_path='' as $$select bigmais_exp.ferias_validar_v1(p_pessoa,p_inicio,p_fim)$$;
revoke all on function bigmais_exp.ferias_regra_data_v1(date), bigmais_exp.ferias_feriado_v1(date), bigmais_exp.ferias_descanso_v1(text,date,bigmais_exp.ferias_regras_v1), bigmais_exp.ferias_impedimento_v1(text,date), bigmais_exp.ferias_calcular_v1(text,date,date), bigmais_exp.ferias_regras_acesso_v1(), bigmais_exp.ferias_validar_registro_v1() from public,anon,authenticated;
revoke all on function bigmais_exp.ferias_regras_listar_v1(), bigmais_exp.ferias_regras_salvar_v1(jsonb), bigmais_exp.ferias_validar_v1(text,date,date), public.bigmais_exp_ferias_regras_listar_v1(),public.bigmais_exp_ferias_regras_salvar_v1(jsonb),public.bigmais_exp_ferias_validar_v1(text,date,date) from public,anon,authenticated;
grant execute on function bigmais_exp.ferias_regras_listar_v1(), bigmais_exp.ferias_regras_salvar_v1(jsonb), bigmais_exp.ferias_validar_v1(text,date,date), public.bigmais_exp_ferias_regras_listar_v1(),public.bigmais_exp_ferias_regras_salvar_v1(jsonb),public.bigmais_exp_ferias_validar_v1(text,date,date) to authenticated;
notify pgrst,'reload schema';
