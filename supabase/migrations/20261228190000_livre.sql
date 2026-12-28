-- The ENSEA book (livre.html): five free minutes, then a code that unlocks the PDF.
-- The visitor pays outside the site (Wave); an admin creates a code on codes-cv.html and sends it.
-- Its codes are separate from those of the CV: the price is not the same.
-- Pages and PDF live in the private bucket "livre"; only the Edge Function "livre" reads them.
create table public.codes_livre (
  code text primary key,
  note text not null check (length(note) between 1 and 60), -- the buyer's name, printed at the foot of their copy
  utilisations int not null default 0,
  bloque boolean not null default false,
  cree_le timestamptz not null default now(),
  premier_le timestamptz,                                   -- first download: the code closes one hour later
  dernier_le timestamptz
);
-- A free reading. No name, no address: a random token kept by the visitor's browser.
create table public.essais_livre (
  jeton uuid primary key default gen_random_uuid(),
  debut timestamptz not null default now(),
  pages int not null default 0
);
create index essais_livre_debut on public.essais_livre (debut);
-- Nobody reads or writes these tables directly: only the functions below do.
alter table public.codes_livre enable row level security;
alter table public.essais_livre enable row level security;
revoke all on public.codes_livre, public.essais_livre from public, anon, authenticated;

insert into storage.buckets (id, name, public) values ('livre', 'livre', false) on conflict (id) do nothing;

-- Asked by the Edge Function before it hands out pages. The clock is the server's.
create function public.essai_livre(p_jeton uuid, p_nombre int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  duree constant int := 315;     -- seconds: the five minutes shown, and 15 for a slow first page
  pages_max constant int := 150; -- one page every two seconds: a reader never gets there, a copying script does
  jour_max constant int := 6000; -- pages a day for everybody, about 140 MB: keeps the free plan (5 GB a month) for the papers
  e public.essais_livre;
  reste int;
begin
  if p_jeton is not null then select * into e from public.essais_livre where jeton = p_jeton for update; end if;
  if e.jeton is null then
    if (select coalesce(sum(pages), 0) from public.essais_livre where debut > now() - interval '1 day') >= jour_max then
      return jsonb_build_object('ok', false, 'raison', 'complet');
    end if;
    delete from public.essais_livre where debut < now() - interval '30 days';
    insert into public.essais_livre default values returning * into e;
  end if;
  reste := least(300, duree - floor(extract(epoch from now() - e.debut))::int);
  if reste <= 0 or e.pages + greatest(p_nombre, 1) > pages_max then
    return jsonb_build_object('ok', false, 'raison', 'fini', 'jeton', e.jeton);
  end if;
  update public.essais_livre set pages = pages + greatest(p_nombre, 1) where jeton = e.jeton;
  return jsonb_build_object('ok', true, 'jeton', e.jeton, 'reste', reste);
end;
$$;

-- One payment, one copy. The same code answers again for an hour: a 3 MB download can be cut on a weak network.
create function public.utiliser_code_livre(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.codes_livre;
  -- "LIVRE" is removed only on top of the 8 characters. I and L are never in a code.
  propre text := regexp_replace(regexp_replace(upper(left(coalesce(p_code, ''), 40)), '[^A-Z0-9]', '', 'g'), '^LIVRE(?=.{8}$)', '');
begin
  select * into c from public.codes_livre where code = propre for update;
  if not found then return jsonb_build_object('ok', false, 'raison', 'inconnu'); end if;
  if c.bloque then return jsonb_build_object('ok', false, 'raison', 'bloque'); end if;
  if c.premier_le < now() - interval '1 hour' then return jsonb_build_object('ok', false, 'raison', 'epuise'); end if;
  update public.codes_livre
    set utilisations = utilisations + 1, premier_le = coalesce(premier_le, now()), dernier_le = now()
    where code = c.code;
  return jsonb_build_object('ok', true, 'code', c.code, 'note', c.note);
end;
$$;
revoke execute on function public.essai_livre(uuid, int), public.utiliser_code_livre(text) from public, anon, authenticated;
grant execute on function public.essai_livre(uuid, int), public.utiliser_code_livre(text) to service_role;

create function public.creer_code_livre(p_note text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  lettres constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; -- no 0/O, 1/I/L
  hasard bytea;
  resultat text;
  i int;
begin
  perform public.exiger_admin();
  loop
    resultat := '';
    hasard := sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8'));
    for i in 0..31 loop
      -- Bytes from 248 up are skipped so that every character is equally likely.
      if length(resultat) < 8 and get_byte(hasard, i) < 248 then
        resultat := resultat || substr(lettres, get_byte(hasard, i) % 31 + 1, 1);
      end if;
    end loop;
    continue when length(resultat) < 8;
    insert into public.codes_livre (code, note) values (resultat, trim(p_note)) on conflict do nothing;
    if found then return resultat; end if;
  end loop;
end;
$$;

create function public.liste_codes_livre() returns table (
  code text, note text, utilisations int, bloque boolean, cree_le timestamptz, dernier_le timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  return query select c.code, c.note, c.utilisations, c.bloque, c.cree_le, c.dernier_le
    from public.codes_livre c order by c.cree_le desc limit 1000;
end;
$$;

-- 'bloquer', 'reactiver', or 'liberer': the buyer lost the file, one more download.
create function public.modifier_code_livre(p_code text, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  if p_action = 'bloquer' then update public.codes_livre set bloque = true where code = p_code;
  elsif p_action = 'reactiver' then update public.codes_livre set bloque = false where code = p_code;
  elsif p_action = 'liberer' then update public.codes_livre set utilisations = 0, premier_le = null where code = p_code;
  else raise exception 'unknown action' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.creer_code_livre(text), public.liste_codes_livre(), public.modifier_code_livre(text, text) from public, anon;
grant execute on function public.creer_code_livre(text), public.liste_codes_livre(), public.modifier_code_livre(text, text) to authenticated;
