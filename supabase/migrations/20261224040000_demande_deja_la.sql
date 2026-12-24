-- "Déjà sur le site": a moderator answers a request with a subject that is already published,
-- so the students get its "Lire le sujet" button. With no document, the request is open again
-- (wrong subject picked). Only moderators, and only published documents.
create function public.demande_deja_la(demande uuid, sujet uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_moderator()) then
    raise exception 'Action non autorisée.' using errcode = '42501';
  end if;
  if sujet is null then
    update public.demandes set statut = 'ouverte', document_id = null, trouvee_at = null
     where id = demande and statut = 'trouvee';
  else
    if not exists (select 1 from public.documents x where x.id = sujet and x.status = 'published') then
      raise exception 'Ce sujet n''est plus publié.' using errcode = 'P0002';
    end if;
    update public.demandes set statut = 'trouvee', document_id = sujet, trouvee_at = now()
     where id = demande and statut = 'ouverte';
  end if;
  if not found then
    raise exception 'Cette demande a déjà changé. Rechargez la page.' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.demande_deja_la(uuid, uuid) from public, anon;
grant execute on function public.demande_deja_la(uuid, uuid) to authenticated;
