-- Mock exam: a participant sends their copy without an account, the team marks it, then the results go online.
-- What a visitor may do goes through the functions below; the table itself is closed.
alter table public.concours_blancs
  add column envoi_fin timestamptz,    -- null: copies are not collected
  add column resultats_prevus date,    -- the day announced to the participants; nothing goes online by itself
  add column resultats_le timestamptz, -- null: the results are not published
  add constraint envoi_apres_ouverture check (envoi_fin > ouvre_le);

create table public.concours_copies (
  id uuid primary key default gen_random_uuid(), -- known only by the device that sent the copy: it gives access to its mark
  concours_id text not null references public.concours_blancs (id),
  numero int, -- given when the first file arrives
  nom text not null check (char_length(nom) between 2 and 40), -- a name or a nickname
  envois int not null default 0 check (envois between 0 and 3), -- the file to mark is <concours>/<id>-<envois>.pdf
  cree_le timestamptz not null default now(),
  envoye_le timestamptz,
  note numeric(4, 2) check (note between 0 and 20),
  mot text check (char_length(mot) <= 300),
  retiree boolean not null default false,
  corrige_par uuid references public.profiles (id) on delete set null,
  unique (concours_id, numero)
);
alter table public.concours_copies enable row level security; -- no policy: only the functions below read it
revoke all on public.concours_copies from public, anon, authenticated;
grant all on public.concours_copies, public.concours_blancs to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('copies', 'copies', false, 4194304, array['application/pdf']) on conflict (id) do nothing;

/* ------------------------------------------------------------------ the participant */
-- The storage is small (1 GB for the whole site): the copies stop at 700 MB, whatever is sent.
create function public.copies_place() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(sum((metadata->>'size')::bigint), 0) < 734003200 from storage.objects where bucket_id = 'copies';
$$;

-- The one file that may be sent for a copy: its next number, while the exam collects copies.
-- 15 minutes more for a slow network, when the copy was announced in time.
create function public.copie_attendue(p_fichier text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.concours_copies k join public.concours_blancs c on c.id = k.concours_id
    where p_fichier = k.concours_id || '/' || k.id || '-' || (k.envois + 1) || '.pdf'
      and k.envois < 3 and not k.retiree and now() between c.ouvre_le and c.envoi_fin + interval '15 minutes'
  ) and public.copies_place();
$$;
create policy "copies: send the file that is expected" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'copies' and public.copie_attendue(name));

-- Counts the file once it is really there. Called after each sending, and before the next one (a cut network).
create function public.copie_recue(p_copie uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k public.concours_copies;
begin
  perform pg_advisory_xact_lock(hashtext('concours_copies')); -- two copies never get the same number
  update public.concours_copies x set
    envois = x.envois + 1, envoye_le = now(), note = null, mot = null,
    numero = coalesce(x.numero, (select coalesce(max(y.numero), 0) + 1 from public.concours_copies y where y.concours_id = x.concours_id))
  where x.id = p_copie and x.envois < 3 and exists (
    select 1 from storage.objects o where o.bucket_id = 'copies'
      and o.name = x.concours_id || '/' || x.id || '-' || (x.envois + 1) || '.pdf');
  select * into k from public.concours_copies where id = p_copie;
  if k.numero is null then return null; end if;
  return jsonb_build_object('numero', k.numero, 'nom', k.nom, 'envoye_le', k.envoye_le, 'envois', k.envois);
end $$;

-- Announces a copy and says where to send its file. p_copie: the one already sent from this device, to replace it.
create function public.deposer_copie(p_nom text, p_copie uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.concours_blancs;
  k public.concours_copies;
  n text := btrim(regexp_replace(coalesce(p_nom, ''), '\s+', ' ', 'g'));
begin
  select * into c from public.concours_blancs order by ouvre_le desc limit 1;
  if c.id is null or now() < c.ouvre_le then return jsonb_build_object('raison', 'ferme'); end if;
  if c.envoi_fin is null or now() > c.envoi_fin then return jsonb_build_object('raison', 'fini'); end if;
  if char_length(n) not between 2 and 40 then return jsonb_build_object('raison', 'nom'); end if;
  if p_copie is not null then
    perform public.copie_recue(p_copie);
    update public.concours_copies set nom = n where id = p_copie and concours_id = c.id and not retiree returning * into k;
  end if;
  if k.id is null then
    if not public.copies_place() or (select count(*) from public.concours_copies where cree_le > now() - interval '1 minute') >= 120
    then return jsonb_build_object('raison', 'plein'); end if;
    insert into public.concours_copies (concours_id, nom) values (c.id, n) returning * into k;
  end if;
  if k.envois >= 3 then return jsonb_build_object('raison', 'assez'); end if;
  return jsonb_build_object('copie', k.id, 'fichier', k.concours_id || '/' || k.id || '-' || (k.envois + 1) || '.pdf');
end $$;

-- The results, once published: the names from 10 up, and for the device that sent a copy, its own mark.
create function public.resultats_concours(p_copie uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with c as (select * from public.concours_blancs order by ouvre_le desc limit 1),
  k as (
    select x.*, rank() over (order by x.note desc) as rang
    from public.concours_copies x join c on c.id = x.concours_id
    where x.note is not null and x.envois > 0 and not x.retiree and c.resultats_le is not null
  )
  select jsonb_build_object(
    'publie', c.resultats_le is not null,
    'corriges', (select count(*) from k),
    'liste', coalesce((select jsonb_agg(jsonb_build_object('rang', rang, 'nom', nom, 'note', note) order by rang, nom) from k where note >= 10), '[]'),
    'moi', (select jsonb_build_object('numero', x.numero, 'nom', x.nom, 'envoye_le', x.envoye_le, 'envois', x.envois,
        'note', k.note, 'rang', k.rang, 'mot', k.mot)
      from public.concours_copies x left join k on k.id = x.id
      where x.id = p_copie and x.concours_id = c.id and x.numero is not null and not x.retiree)
  ) from c;
$$;

/* ------------------------------------------------------------------ the team */
create policy "copies: the team reads" on storage.objects
  for select to authenticated using (bucket_id = 'copies' and (select public.is_moderator()));
create policy "copies: the team erases" on storage.objects
  for delete to authenticated using (bucket_id = 'copies' and (select public.is_moderator()));

create function public.liste_copies() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_moderator()) then raise exception 'not allowed'; end if;
  return (
    select to_jsonb(c) - 'parties' || jsonb_build_object('copies', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'numero', k.numero, 'nom', k.nom, 'envoye_le', k.envoye_le,
        'note', k.note, 'mot', k.mot, 'retiree', k.retiree,
        -- every file still there, the one to mark last
        'fichiers', (select coalesce(jsonb_agg(o.name order by o.name), '[]') from storage.objects o
          where o.bucket_id = 'copies' and o.name like k.concours_id || '/' || k.id || '-%')) order by k.numero)
      from public.concours_copies k where k.concours_id = c.id and k.envois > 0), '[]'))
    from public.concours_blancs c order by c.ouvre_le desc limit 1);
end $$;

create function public.noter_copie(p_copie uuid, p_note numeric, p_mot text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_moderator()) then raise exception 'not allowed'; end if;
  update public.concours_copies set note = p_note, mot = nullif(btrim(p_mot), ''), corrige_par = (select auth.uid()) where id = p_copie;
end $$;

create function public.retirer_copie(p_copie uuid, p_retiree boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_moderator()) then raise exception 'not allowed'; end if;
  update public.concours_copies set retiree = p_retiree where id = p_copie;
end $$;

create function public.publier_resultats(p_publier boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin') then raise exception 'not allowed'; end if;
  update public.concours_blancs set resultats_le = case when p_publier then now() end
  where id = (select id from public.concours_blancs order by ouvre_le desc limit 1);
end $$;

revoke execute on function public.copies_place(), public.copie_attendue(text), public.copie_recue(uuid), public.deposer_copie(text, uuid), public.resultats_concours(uuid),
  public.liste_copies(), public.noter_copie(uuid, numeric, text), public.retirer_copie(uuid, boolean), public.publier_resultats(boolean) from public, anon, authenticated;
grant execute on function public.copie_attendue(text), public.copie_recue(uuid), public.deposer_copie(text, uuid), public.resultats_concours(uuid)
  to anon, authenticated, service_role;
grant execute on function public.liste_copies(), public.noter_copie(uuid, numeric, text), public.retirer_copie(uuid, boolean), public.publier_resultats(boolean)
  to authenticated, service_role;

-- The exam of 31 December 2026 collects copies until 23:59 (Abidjan is on UTC); the results are announced the next day.
update public.concours_blancs set envoi_fin = '2026-12-31 23:59+00', resultats_prevus = '2027-01-01' where id = '2026-12-31';
