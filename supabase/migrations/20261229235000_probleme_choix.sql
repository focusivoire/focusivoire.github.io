-- Problem of the day as a multiple-choice question, with a ranking for each week.
-- One answer per member, final. The right one leaves the server only once the problem is closed.
-- Problems without choices (before 29 December 2026) keep working as they did.

alter table public.problemes
  add column choix text[],
  add column bonne smallint,
  add constraint problemes_choix check (
    (choix is null and bonne is null)
    or (choix is not null and bonne is not null
        and array_ndims(choix) = 1 and cardinality(choix) between 2 and 6
        and array_position(choix, null) is null and array_position(choix, '') is null
        and bonne between 1 and cardinality(choix))
  );

create table public.reponses_probleme (
  probleme_id uuid not null references public.problemes (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  choix smallint not null,
  envoye_le timestamptz not null default now(),
  primary key (probleme_id, author_id)
);
create index reponses_probleme_author on public.reponses_probleme (author_id);

-- Written through repondre_probleme() only. Each member reads their own, moderators all.
alter table public.reponses_probleme enable row level security;
revoke all on public.reponses_probleme from anon, authenticated;
grant select, insert, update, delete on public.reponses_probleme to service_role;
grant select on public.reponses_probleme to authenticated;
create policy "reponses: own or moderators" on public.reponses_probleme
  for select to authenticated
  using (author_id = (select auth.uid()) or (select public.is_moderator()));

-- A problem with choices no longer takes PDF solutions (used by the policies on public.solutions).
create or replace function public.probleme_ouvert(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.problemes where id = p and choix is null and now() between debut and fin);
$$;

-- What the page shows, for everyone. problemes_publics() stays for the home page and older saved pages.
create function public.problemes_du_jour()
returns table (id uuid, titre text, enonce text, question text, debut timestamptz, fin timestamptz,
               ouvert boolean, choix text[], bonne smallint, solution text, gagnant_nom text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.titre, p.enonce, p.question, p.debut, p.fin, now() <= p.fin, p.choix,
         case when now() > p.fin then p.bonne end,
         case when now() > p.fin then nullif(p.solution, '') end,
         case when now() > p.fin then p.gagnant_nom end
  from public.problemes p
  where p.debut <= now()
  order by p.debut desc
  limit 30;
$$;
revoke execute on function public.problemes_du_jour() from public;
grant execute on function public.problemes_du_jour() to anon, authenticated;

-- Sends the member's answer and returns the one that counts: the first one, always.
create function public.repondre_probleme(p_probleme uuid, p_choix int) returns smallint
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := (select auth.uid());
  retenue smallint;
begin
  if (select public.my_display_name()) is null then
    raise exception 'Il faut un compte pour répondre.' using errcode = '42501';
  end if;
  select r.choix into retenue from public.reponses_probleme r where r.probleme_id = p_probleme and r.author_id = moi;
  if found then return retenue; end if;
  if not exists (select 1 from public.problemes p where p.id = p_probleme and now() between p.debut and p.fin
                 and p_choix between 1 and cardinality(p.choix)) then
    raise exception 'Ce problème est terminé.' using errcode = 'P0002';
  end if;
  insert into public.reponses_probleme (probleme_id, author_id, choix) values (p_probleme, moi, p_choix)
    on conflict do nothing; -- two taps at once
  select r.choix into retenue from public.reponses_probleme r where r.probleme_id = p_probleme and r.author_id = moi;
  return retenue;
end;
$$;
revoke execute on function public.repondre_probleme(uuid, int) from public, anon;
grant execute on function public.repondre_probleme(uuid, int) to authenticated;

-- Ranking of one week (Monday to Sunday, by the day the problem came out; Abidjan is on UTC).
-- One point per right answer; when equal, the member who took less time in all comes first.
-- Only closed problems count, otherwise the ranking would give today's answer away.
-- Moderators write the problems, so they are not ranked. Members only, like classement().
-- `problemes`: how many problems of that week are closed.
create function public.classement_problemes(p_jour date default null)
returns table (rang int, nom text, justes int, moi boolean, problemes int)
language sql stable security definer set search_path = '' as $$
  with semaine as (
    select date_trunc('week', coalesce(p_jour, (now() at time zone 'UTC')::date)::timestamp) as lundi
  ), clos as (
    select p.id, p.bonne, p.debut
    from public.problemes p, semaine s
    where p.choix is not null and p.fin < now()
      and p.debut at time zone 'UTC' >= s.lundi and p.debut at time zone 'UTC' < s.lundi + interval '7 days'
  ), points as (
    select r.author_id, count(*)::int as n, sum(r.envoye_le - c.debut) as temps
    from public.reponses_probleme r join clos c on c.id = r.probleme_id and c.bonne = r.choix
    group by r.author_id
  ), ranges as (
    select rank() over (order by t.n desc, t.temps)::int as rang, pr.display_name as nom, t.n as justes,
           t.author_id = (select auth.uid()) as moi
    from points t join public.profiles pr on pr.id = t.author_id
    where pr.role not in ('moderator', 'admin')
  )
  select g.rang, g.nom, g.justes, g.moi, (select count(*)::int from clos)
  from ranges g
  where (select public.my_display_name()) is not null and (g.rang <= 10 or g.moi)
  order by g.rang, g.nom;
$$;
revoke execute on function public.classement_problemes(date) from public, anon;
grant execute on function public.classement_problemes(date) to authenticated;
