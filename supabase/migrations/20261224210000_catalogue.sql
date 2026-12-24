-- The list of papers online, at every level, readable without an account: only what is written on the home page.
-- Never the file, the author, or anything still waiting to be checked.
create function public.catalogue()
returns table (id uuid, title text, level text, classe text, subject text, kind text, year int, school text, page_count int)
language sql stable security definer set search_path = '' as $$
  select d.id, d.title, d.level, d.classe, d.subject, d.kind, d.year::int, d.school, d.page_count::int
    from public.documents d
   where d.status = 'published'
   order by d.year desc, d.title
   limit 1000;
$$;
revoke execute on function public.catalogue() from public;
grant execute on function public.catalogue() to anon, authenticated;
