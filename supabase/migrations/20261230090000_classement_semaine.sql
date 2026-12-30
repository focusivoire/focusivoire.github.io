-- Ranking of the week for the problem of the day: visible to everyone, and it moves as soon as someone answers.
-- The first member to find the answer gets 10 points, the second 9, and so on down to 1. A wrong answer gets 0.
-- A member who has answered sees the right answer at once; the others wait until the problem is closed.

-- Points of every answer to the problems that came out in [p_de, p_a). Internal: no one can call it directly.
-- Moderators know the answers: they take nobody's place, their own points are only shown to them.
create function public.points_problemes(p_de timestamptz, p_a timestamptz)
returns table (probleme_id uuid, author_id uuid, equipe boolean, place int, points int, temps interval)
language sql stable security definer set search_path = '' as $$
  with reponses as (
    select r.probleme_id, r.author_id, r.envoye_le, r.envoye_le - p.debut as temps, r.choix = p.bonne as juste,
           pr.role in ('moderator', 'admin') as equipe
    from public.reponses_probleme r
    join public.problemes p on p.id = r.probleme_id
    join public.profiles pr on pr.id = r.author_id
    where p.choix is not null and p.debut >= p_de and p.debut < p_a
  ), places as (
    select r.*, case when r.juste then 1 + count(*) filter (where r.juste and not r.equipe) over (
             partition by r.probleme_id order by r.envoye_le, r.author_id
             rows between unbounded preceding and 1 preceding)::int end as place
    from reponses r
  )
  select x.probleme_id, x.author_id, x.equipe, x.place, case when x.juste then greatest(11 - x.place, 1) else 0 end, x.temps
  from places x;
$$;
revoke execute on function public.points_problemes(timestamptz, timestamptz) from public, anon, authenticated;

-- What the member's own answer was worth, with the right one. Nothing for someone who has not answered.
create function public.resultat_probleme(p_probleme uuid)
returns table (choix smallint, bonne smallint, solution text, place int, points int)
language sql stable security definer set search_path = '' as $$
  select r.choix, p.bonne, nullif(p.solution, ''), x.place, x.points
  from public.reponses_probleme r
  join public.problemes p on p.id = r.probleme_id
  cross join lateral public.points_problemes(p.debut, p.debut + interval '1 microsecond') x
  where r.probleme_id = p_probleme and r.author_id = (select auth.uid())
    and x.probleme_id = r.probleme_id and x.author_id = r.author_id;
$$;
revoke execute on function public.resultat_probleme(uuid) from public, anon;
grant execute on function public.resultat_probleme(uuid) to authenticated;

-- One week, Monday to Sunday, by the day the problem came out (Abidjan is on UTC).
-- When equal: more right answers, then less time in all.
-- Visitors see the first word of the name and an initial; members see the whole name.
-- Moderators are not ranked, but each sees their own line (`rang` is null).
create function public.classement_semaine(p_jour date default null)
returns table (rang int, nom text, points int, moi boolean)
language sql stable security definer set search_path = '' as $$
  with semaine as (
    select date_trunc('week', coalesce(p_jour, (now() at time zone 'UTC')::date)::timestamp) at time zone 'UTC' as lundi
  ), scores as (
    select x.author_id, x.equipe, sum(x.points)::int as points, count(x.place) as justes, sum(x.temps) as temps
    from semaine s cross join lateral public.points_problemes(s.lundi, s.lundi + interval '7 days') x
    group by x.author_id, x.equipe
  ), ranges as (
    select case when not s.equipe then row_number() over (
             partition by s.equipe order by s.points desc, s.justes desc, s.temps, s.author_id)::int end as rang,
           s.points, regexp_split_to_array(btrim(pr.display_name), '\s+') as mots,
           coalesce(s.author_id = (select auth.uid()), false) as moi
    from scores s join public.profiles pr on pr.id = s.author_id
  )
  select g.rang,
         case when (select public.my_display_name()) is not null or cardinality(g.mots) = 1 then array_to_string(g.mots, ' ')
              else g.mots[1] || ' ' || upper(left(g.mots[cardinality(g.mots)], 1)) || '.' end,
         g.points, g.moi
  from ranges g
  where g.rang <= 10 or g.moi
  order by g.rang nulls last;
$$;
revoke execute on function public.classement_semaine(date) from public;
grant execute on function public.classement_semaine(date) to anon, authenticated;

-- Replaced by the function above; nothing calls it any more.
revoke execute on function public.classement_problemes(date) from authenticated;
