-- Mock exam (concours-blanc.html): the paper opens at a fixed time, its answers later.
-- Files live in the private bucket "concours-blanc": <date>/sujet* and <date>/corrige*.
-- This repository is public: never put a paper or its answers here before the exam.
create table public.concours_blancs (
  id text primary key check (id ~ '^\d{4}-\d{2}-\d{2}$'), -- the date, and the folder of its files
  ouvre_le timestamptz not null,
  corrige_le timestamptz, -- null: the answers are not announced, and nobody can read them
  minutes int not null default 180 check (minutes between 10 and 600),
  parties jsonb not null, -- {"sujet": [{titre, points, tel: [w, h], pc: [w, h]}], "corrige": [...]}: sizes only
  check (corrige_le > ouvre_le)
);
alter table public.concours_blancs enable row level security; -- no policy: only the functions below read it
revoke all on public.concours_blancs from public, anon, authenticated;

insert into storage.buckets (id, name, public) values ('concours-blanc', 'concours-blanc', false) on conflict (id) do nothing;

-- The clock is the server's: changing the time of a phone opens nothing.
create function public.concours_blanc_lisible(p_fichier text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.concours_blancs c
    where c.id = split_part(p_fichier, '/', 1)
      and now() >= case when split_part(p_fichier, '/', 2) like 'sujet%' then c.ouvre_le else c.corrige_le end
  );
$$;
create policy "concours blanc: read once it is open" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'concours-blanc' and public.concours_blanc_lisible(name));

-- The latest one, for everybody.
create function public.concours_blanc() returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) || jsonb_build_object('maintenant', now())
  from public.concours_blancs c order by c.ouvre_le desc limit 1;
$$;
revoke execute on function public.concours_blanc_lisible(text), public.concours_blanc() from public;
grant execute on function public.concours_blanc_lisible(text), public.concours_blanc() to anon, authenticated, service_role;
