-- Additive. The authenticated account is the personal workspace boundary.
create table public.life_records (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 id uuid not null,
 kind text not null check(kind in ('Action','Project','Note','Routine','Course','Assignment','Bill','Income','Expense','Client','Goal','Review','Settings','Journal','Resource','Session')),
 title text not null check(length(trim(title)) between 1 and 500),
 hub text not null check(hub in ('Productivity','Lifestyle','Academic','Control','Memory')),
 status text not null default 'open' check(status in ('open','doing','done','dropped','paused')),
 due date,
 parent uuid,
 source text,
 data jsonb not null default '{}' check(jsonb_typeof(data)='object'),
 version int not null default 1,
 created_at timestamptz not null default now(),
 completed_at timestamptz,
 primary key(owner_id,id),
 unique(owner_id,source),
 foreign key(owner_id,parent) references public.life_records(owner_id,id) deferrable initially deferred,
 check(parent is distinct from id),
 check(kind <> 'Journal' or (title='Private journal' and data ? 'cipher'))
);
create index life_due on public.life_records(owner_id,status,due);
create table public.life_changes (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 operation uuid not null, record_id uuid not null, version int not null, status text not null,
 happened_at timestamptz not null default now(),
 primary key(owner_id,operation,record_id)
);
alter table public.life_records enable row level security;
alter table public.life_changes enable row level security;
create policy my_records on public.life_records for select to authenticated using(owner_id=(select auth.uid()));
create policy my_history on public.life_changes for select to authenticated using(owner_id=(select auth.uid()));
revoke all on public.life_records,public.life_changes from anon,authenticated;
grant select on public.life_records,public.life_changes to authenticated;

-- One transaction per user gesture. Replaying a lost response is safe.
create function public.save_life(operation_id uuid, changes jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid();
 r public.life_records;
 v int;
begin
 if u is null or jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes) not between 1 and 500 then
  raise exception 'Invalid request';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 if exists(select 1 from public.life_changes where owner_id=u and operation=operation_id) then return; end if;
 for r in select * from jsonb_populate_recordset(null::public.life_records,changes) loop
  if r.version=0 then
   insert into public.life_records(owner_id,id,kind,title,hub,status,due,parent,source,data,completed_at)
   values(u,r.id,r.kind,r.title,r.hub,r.status,r.due,r.parent,r.source,r.data,case when r.status='done' then now() end)
   returning version into v;
  else
   update public.life_records set title=r.title,kind=r.kind,hub=r.hub,status=r.status,due=r.due,
    parent=r.parent,data=r.data,version=version+1,
    completed_at=case when r.status='done' then coalesce(completed_at,now()) end
   where owner_id=u and id=r.id and version=r.version returning version into v;
   if not found then raise exception 'Record changed' using errcode='40001'; end if;
  end if;
  insert into public.life_changes(owner_id,operation,record_id,version,status) values(u,operation_id,r.id,v,r.status);
 end loop;
end $$;
revoke all on function public.save_life(uuid,jsonb) from public,anon;
grant execute on function public.save_life(uuid,jsonb) to authenticated;
