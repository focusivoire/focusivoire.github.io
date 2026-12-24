// "Questions et corrigés" under a paper: members ask about an exercise, others answer,
// and anyone can write up a correction. Posts go through public.poster().

const TYPES = {
  question: { label: "Question", bouton: "Poser la question", aide: "À l’exercice 2, je ne comprends pas comment trouver la limite en +∞." },
  corrige: { label: "Corrigé", bouton: "Publier le corrigé", aide: "Votre corrigé, étape par étape." },
};

/** Groups top-level posts with their answers, oldest answers first, newest posts first. */
export function threads(rows) {
  const top = rows.filter((r) => !r.parent_id);
  const byParent = new Map(top.map((t) => [t.id, []]));
  for (const r of rows) if (r.parent_id && byParent.has(r.parent_id)) byParent.get(r.parent_id).push(r);
  return top
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((t) => ({ ...t, reponses: byParent.get(t.id).sort((a, b) => a.created_at.localeCompare(b.created_at)) }));
}

/** "3 questions, 1 corrigé", or "" when nothing was posted yet. */
export function countText(rows) {
  const n = (type) => rows.filter((r) => r.type === type).length;
  const part = (k, one, many) => (k ? `${k}\u00a0${k > 1 ? many : one}` : "");
  return [part(n("question"), "question", "questions"), part(n("corrige"), "corrigé", "corrigés")].filter(Boolean).join(", ");
}

export async function showDiscussions(app, docId, member) {
  const $ = (id) => document.getElementById(id);
  const { esc } = app;
  const fil = $("fil"), form = $("ecrire"), compte = $("questions-compte"), etat = $("ecrire-etat");
  let rows = [];

  const jour = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const qui = (r) => `<p class="qui"><strong>${esc(r.author_name)}</strong>${r.parent_id ? "" : `, ${TYPES[r.type].label.toLowerCase()}${r.exercice ? `, ${esc(r.exercice)}` : ""}`}, le ${jour(r.created_at)}</p>`;
  const supprimer = (r) => (r.author_id === member.id || member.isMod ? `<button type="button" class="lien petit" data-del="${r.id}">Supprimer</button>` : "");

  function render() {
    const texte = countText(rows);
    compte.textContent = texte ? `${texte}.` : "Personne n’a encore écrit sur ce sujet. Posez une question, ou proposez votre corrigé.";
    $("lien-questions").querySelector("small").textContent = texte;
    fil.hidden = !rows.length;
    fil.innerHTML = threads(rows).map((t) => `<li id="m-${t.id}">${qui(t)}
      <p class="dit">${esc(t.texte)}</p>
      ${t.reponses.length ? `<ol class="reponses">${t.reponses.map((r) => `<li id="m-${r.id}">${qui(r)}<p class="dit">${esc(r.texte)}</p>${supprimer(r)}</li>`).join("")}</ol>` : ""}
      <p class="ligne"><button type="button" class="lien petit" data-reply="${t.id}">Répondre</button>${supprimer(t)}</p>
      <form class="formulaire" data-parent="${t.id}" hidden>
        <textarea class="champ" name="texte" maxlength="4000" required aria-label="Votre réponse"></textarea>
        <button class="bouton second" type="submit">Envoyer la réponse</button>
        <p class="etat petit" role="status"></p>
      </form></li>`).join("");
  }

  async function post(fields, statusEl) {
    statusEl.textContent = "";
    const { data, error } = await app.sb.rpc("poster", { doc: docId, ...fields });
    if (error) {
      statusEl.textContent = error.code === "PGRST301" ? app.errorText(error) : error.message || app.errorText(error);
      return null;
    }
    rows.push(data);
    return data;
  }

  // The form stays closed until somebody wants to write.
  $("ouvrir-ecrire").addEventListener("click", (e) => {
    e.currentTarget.hidden = true;
    form.hidden = false;
    form.elements.texte.focus();
  });
  const syncType = () => {
    const t = TYPES[form.elements.type.value];
    form.elements.texte.placeholder = t.aide;
    form.querySelector("[type=submit]").textContent = t.bouton;
  };
  form.querySelectorAll("[name=type]").forEach((i) => i.addEventListener("change", syncType));
  syncType();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const bouton = form.querySelector("[type=submit]");
    bouton.disabled = true;
    const fd = new FormData(form);
    const made = await post({ type: fd.get("type"), texte: fd.get("texte"), exercice: fd.get("exercice") || "" }, etat);
    bouton.disabled = false;
    if (!made) return;
    form.reset();
    syncType();
    form.hidden = true;
    $("ouvrir-ecrire").hidden = false;
    render();
    $(`m-${made.id}`)?.scrollIntoView({ block: "center" });
  });

  // Answers, deleting (the button asks once more before it does it).
  fil.addEventListener("click", async (e) => {
    const { reply, del } = e.target.dataset || {};
    if (reply) {
      const f = fil.querySelector(`form[data-parent="${reply}"]`);
      f.hidden = !f.hidden;
      if (!f.hidden) f.elements.texte.focus();
    } else if (del) {
      if (e.target.dataset.sure !== "1") {
        e.target.dataset.sure = "1";
        e.target.textContent = "Supprimer pour de bon";
        return;
      }
      const { error } = await app.sb.from("discussions").delete().eq("id", del);
      if (error) {
        e.target.textContent = app.errorText(error);
        return;
      }
      rows = rows.filter((r) => r.id !== del && r.parent_id !== del);
      render();
    }
  });
  fil.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, bouton = f.querySelector("button");
    bouton.disabled = true;
    const made = await post({ type: "reponse", texte: f.elements.texte.value, parent: f.dataset.parent }, f.querySelector("[role=status]"));
    bouton.disabled = false;
    if (!made) return;
    render();
    $(`m-${made.id}`)?.scrollIntoView({ block: "center" });
  });

  $("questions").hidden = false;
  $("lien-questions").hidden = false;
  const { data, error } = await app.sb.from("discussions")
    .select("id, parent_id, type, exercice, texte, author_id, author_name, created_at")
    .eq("document_id", docId).order("created_at").limit(500);
  if (error) {
    compte.textContent = app.errorText(error);
    return;
  }
  rows = data;
  render();
  if (/^#m-[\w-]+$/.test(location.hash)) document.querySelector(location.hash)?.scrollIntoView({ block: "center" });
}
