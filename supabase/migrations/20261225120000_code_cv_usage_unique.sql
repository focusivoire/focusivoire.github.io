-- A CV code now works once: one payment, one PDF (it was 20 downloads for one name).
-- The "liberer" action of modifier_code_cv() still gives one more download when something went wrong.
create or replace function public.utiliser_code_cv(p_code text, p_nom text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c public.codes_cv;
  propre text := public.code_cv_propre(p_code);
  nom text := lower(trim(left(coalesce(p_nom, ''), 200)));
begin
  if nom = '' then return jsonb_build_object('ok', false, 'raison', 'nom'); end if;
  -- "for update": two phones sending the same code at the same moment cannot both pass.
  select * into c from public.codes_cv where code = propre for update;
  if not found then return jsonb_build_object('ok', false, 'raison', 'inconnu'); end if;
  if c.bloque then return jsonb_build_object('ok', false, 'raison', 'bloque'); end if;
  if c.utilisations >= 1 then return jsonb_build_object('ok', false, 'raison', 'epuise'); end if;
  update public.codes_cv
    set empreinte = encode(sha256(convert_to(c.code || ':' || nom, 'UTF8')), 'hex'), utilisations = 1, dernier_le = now()
    where code = c.code;
  return jsonb_build_object('ok', true);
end;
$$;
