-- Codes that unlock the PDF download of the ENSEA CV (cv.html).
-- The visitor pays outside the site (Wave); an admin creates a code on codes-cv.html and sends it.
-- A code works for one name only. The CV itself never reaches the server: only the name is
-- checked, and it is kept as a hash, not in clear.
create table public.codes_cv (
  code text primary key,
  note text not null check (length(note) between 1 and 80), -- who paid, written by the admin
  empreinte text,                                           -- hash of the name the code is tied to
  utilisations int not null default 0,
  bloque boolean not null default false,
  cree_le timestamptz not null default now(),
  dernier_le timestamptz
);
-- Nobody reads or writes the table directly: only the functions below do.
alter table public.codes_cv enable row level security;
revoke all on public.codes_cv from public, anon, authenticated;

create function public.exiger_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.exiger_admin() from public, anon, authenticated;

-- What the visitor typed -> 8 characters, without "CV", spaces or dashes.
create function public.code_cv_propre(p_code text) returns text
language sql immutable set search_path = '' as $$
  -- "CV" is removed only when it comes on top of the 8 characters: a code may itself start with CV.
  select regexp_replace(regexp_replace(upper(left(coalesce(p_code, ''), 40)), '[^A-Z0-9]', '', 'g'), '^CV(?=.{8}$)', '');
$$;
revoke execute on function public.code_cv_propre(text) from public, anon, authenticated;

-- Called by cv.html, without an account. 31^8 possible codes: guessing one is not realistic.
create function public.utiliser_code_cv(p_code text, p_nom text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.codes_cv;
  propre text := public.code_cv_propre(p_code);
  nom text := lower(trim(left(coalesce(p_nom, ''), 200)));
  marque text;
begin
  if nom = '' then return jsonb_build_object('ok', false, 'raison', 'nom'); end if;
  select * into c from public.codes_cv where code = propre for update;
  if not found then return jsonb_build_object('ok', false, 'raison', 'inconnu'); end if;
  if c.bloque then return jsonb_build_object('ok', false, 'raison', 'bloque'); end if;
  marque := encode(sha256(convert_to(c.code || ':' || nom, 'UTF8')), 'hex');
  if c.empreinte is not null and c.empreinte <> marque then
    return jsonb_build_object('ok', false, 'raison', 'autre_nom');
  end if;
  if c.utilisations >= 20 then return jsonb_build_object('ok', false, 'raison', 'epuise'); end if;
  update public.codes_cv
    set empreinte = marque, utilisations = utilisations + 1, dernier_le = now()
    where code = c.code;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.utiliser_code_cv(text, text) from public;
grant execute on function public.utiliser_code_cv(text, text) to anon, authenticated;

create function public.creer_code_cv(p_note text) returns text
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
    -- Two random UUIDs (244 random bits), hashed into 32 even bytes.
    hasard := sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8'));
    for i in 0..31 loop
      -- Bytes from 248 up are skipped so that every character is equally likely.
      if length(resultat) < 8 and get_byte(hasard, i) < 248 then
        resultat := resultat || substr(lettres, get_byte(hasard, i) % 31 + 1, 1);
      end if;
    end loop;
    continue when length(resultat) < 8;
    insert into public.codes_cv (code, note) values (resultat, trim(p_note)) on conflict do nothing;
    if found then return resultat; end if;
  end loop;
end;
$$;

create function public.liste_codes_cv() returns table (
  code text, note text, lie boolean, utilisations int, bloque boolean, cree_le timestamptz, dernier_le timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  return query select c.code, c.note, c.empreinte is not null, c.utilisations, c.bloque, c.cree_le, c.dernier_le
    from public.codes_cv c order by c.cree_le desc limit 1000;
end;
$$;

-- 'bloquer', 'reactiver', or 'liberer': the buyer corrected their name, the next one is accepted.
create function public.modifier_code_cv(p_code text, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.exiger_admin();
  if p_action = 'bloquer' then update public.codes_cv set bloque = true where code = p_code;
  elsif p_action = 'reactiver' then update public.codes_cv set bloque = false where code = p_code;
  elsif p_action = 'liberer' then update public.codes_cv set empreinte = null, utilisations = 0 where code = p_code;
  else raise exception 'unknown action' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.creer_code_cv(text), public.liste_codes_cv(), public.modifier_code_cv(text, text) from public, anon;
grant execute on function public.creer_code_cv(text), public.liste_codes_cv(), public.modifier_code_cv(text, text) to authenticated;
