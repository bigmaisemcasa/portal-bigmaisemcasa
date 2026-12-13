-- Área privada de homologação: somente convites de remetentes autorizados.
create table bigmais_exp.agenda_externa_eventos_v1 (
 google_id text primary key check(length(google_id) between 1 and 1024),
 pessoa_id text not null references bigmais_exp.entregadores(id),
 loja_id text not null,
 organizador text not null,
 titulo text not null check(length(titulo) between 1 and 160),
 inicio timestamptz not null,
 fim timestamptz not null check(fim>inicio),
 dia_inteiro boolean not null,
 ativo boolean not null default true,
 sincronizado_em timestamptz not null default clock_timestamp()
);
alter table bigmais_exp.agenda_externa_eventos_v1 enable row level security;
revoke all on bigmais_exp.agenda_externa_eventos_v1 from public,anon,authenticated;
create function bigmais_exp.agenda_externa_autorizados_v1()
returns table(email text,pessoa_id text,loja_id text)
language sql stable set search_path='' as $$
 select x.email,x.pessoa_id,v.loja_id from bigmais_exp.agenda_externa_vinculos_v1 x
 join bigmais_exp.entregadores e on e.id=x.pessoa_id
 join bigmais_exp.colaboradores_vinculos v on v.pessoa_id=x.pessoa_id
 where x.ativo and e.status='Ativo' and v.fim_vinculo is null
 and v.inicio_vinculo<=(now() at time zone 'America/Sao_Paulo')::date
 and v.loja_id=any(e.lojas_funcionais)
 and exists(select 1 from bigmais_exp.acessos_entregador_exp ae
 join bigmais_exp.acessos_auth_exp aa on aa.auth_id=ae.auth_id
 where ae.entregador_id=x.pessoa_id and aa.ativo and 'gerenciar_eventos'=any(aa.acoes)
 and (bigmais_exp.raiz54(aa.auth_id) or aa.loja_id=v.loja_id or v.loja_id=any(aa.lojas_adicionais)))
$$;
revoke all on function bigmais_exp.agenda_externa_autorizados_v1() from public,anon,authenticated;
-- RPC de máquina, não acessível a usuários: apenas service_role no servidor.
create function public.bigmais_exp_agenda_externa_remetentes_sync_v1() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Não autorizado';end if;
 return (select coalesce(jsonb_agg(email),'[]'::jsonb) from bigmais_exp.agenda_externa_autorizados_v1());
end $$;
create function public.bigmais_exp_agenda_externa_snapshot_v1(p_eventos jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare item jsonb; remetente record; ids text[]:='{}'; idg text; tit text; di timestamptz; df timestamptz; inteiro boolean; n int:=0; removidos int;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception using errcode='42501',message='Não autorizado';end if;
 if p_eventos is null or jsonb_typeof(p_eventos)<>'array' or jsonb_array_length(p_eventos)>500 or length(p_eventos::text)>500000 then raise exception using errcode='22023',message='Lote inválido';end if;
 perform pg_advisory_xact_lock(902039,1);
 for item in select value from jsonb_array_elements(p_eventos) loop
  if jsonb_typeof(item)<>'object' then raise exception 'Evento inválido';end if;
  idg:=item->>'id';tit:=left(btrim(item->>'titulo'),160);
  if idg is null or length(idg) not between 1 and 1024 or idg=any(ids) or tit is null or tit='' or jsonb_typeof(item->'dia_inteiro') is distinct from 'boolean' then raise exception 'Evento inválido ou duplicado';end if;
  di:=(item->>'inicio')::timestamptz;df:=(item->>'fim')::timestamptz;inteiro:=(item->>'dia_inteiro')::boolean;
  if di is null or df is null or df<=di or df<=now()-interval '2 days' or di>=now()+interval '91 days' then raise exception 'Período fora da janela';end if;
  select * into remetente from bigmais_exp.agenda_externa_autorizados_v1() a where a.email=lower(btrim(item->>'organizador'));
  if not found then continue;end if;
  insert into bigmais_exp.agenda_externa_eventos_v1(google_id,pessoa_id,loja_id,organizador,titulo,inicio,fim,dia_inteiro,ativo)
   values(idg,remetente.pessoa_id,remetente.loja_id,remetente.email,tit,di,df,inteiro,true)
   on conflict(google_id) do update set pessoa_id=excluded.pessoa_id,loja_id=excluded.loja_id,organizador=excluded.organizador,titulo=excluded.titulo,inicio=excluded.inicio,fim=excluded.fim,dia_inteiro=excluded.dia_inteiro,ativo=true,sincronizado_em=clock_timestamp();
  ids:=array_append(ids,idg);n:=n+1;
 end loop;
 update bigmais_exp.agenda_externa_eventos_v1 set ativo=false,sincronizado_em=clock_timestamp() where ativo and not(google_id=any(ids));
 get diagnostics removidos=row_count;
 return jsonb_build_object('importados',n,'desativados',removidos);
end $$;
revoke all on function public.bigmais_exp_agenda_externa_remetentes_sync_v1(),public.bigmais_exp_agenda_externa_snapshot_v1(jsonb) from public,anon,authenticated;
grant execute on function public.bigmais_exp_agenda_externa_remetentes_sync_v1(),public.bigmais_exp_agenda_externa_snapshot_v1(jsonb) to service_role;
notify pgrst,'reload schema';
