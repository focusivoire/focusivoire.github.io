// For moderators, under the problem of the day: the solutions received and the next problems.
export async function equipe(app) {
  const { sb, esc, formatDate, errorText } = app;
  const zone = document.getElementById("equipe");
  zone.hidden = false;
  zone.innerHTML = `<h2>Pour l’équipe</h2><p class="etat" role="status"></p><ul class="liste"></ul>
    <div class="liens"><details><summary>Ajouter un problème</summary><div><form class="formulaire">
      <div><label class="nom" for="n-titre">Titre</label><input class="champ" id="n-titre" name="titre" required minlength="3" maxlength="120"></div>
      <div><label class="nom" for="n-enonce">Énoncé</label><textarea class="champ" id="n-enonce" name="enonce" required minlength="10" maxlength="4000" rows="8"></textarea><p class="petit doux">Une ligne vide entre les paragraphes.</p></div>
      <div><label class="nom" for="n-question">Question</label><textarea class="champ" id="n-question" name="question" required minlength="3" maxlength="500" rows="2"></textarea></div>
      <div><label class="nom" for="n-solution">Réponse</label><textarea class="champ" id="n-solution" name="solution" maxlength="4000" rows="6"></textarea><p class="petit doux">Affichée après la clôture.</p></div>
      <div class="deux"><div><label class="nom" for="n-debut">Début</label><input class="champ" id="n-debut" name="debut" type="datetime-local" required></div>
      <div><label class="nom" for="n-fin">Fin</label><input class="champ" id="n-fin" name="fin" type="datetime-local" required></div></div>
      <button class="bouton second" type="submit">Enregistrer ce problème</button>
      <p class="etat" role="status"></p>
    </form></div></details></div>`;
  const etat = zone.querySelector(".etat"), liste = zone.querySelector(".liste"), form = zone.querySelector("form"), etatForm = form.querySelector(".etat");

  // The latest problems (scheduled ones included) with every solution received.
  async function charger() {
    const { data: tous, error: e1 } = await sb.from("problemes").select("id, titre, debut, fin, gagnant_solution")
      .order("debut", { ascending: false }).limit(6);
    if (e1) return void (etat.textContent = errorText(e1));
    const { data: recues, error } = await sb.from("solutions").select("*").in("probleme_id", tous.map((p) => p.id)).order("envoye_le");
    if (error) return void (etat.textContent = errorText(error));
    liste.innerHTML = tous.map((p) => {
      const siennes = recues.filter((s) => s.probleme_id === p.id), maintenant = new Date();
      const quand = new Date(p.debut) > maintenant ? `Programmé pour le ${formatDate(p.debut)}`
        : new Date(p.fin) < maintenant ? "Terminé" : `Ouvert jusqu’au ${formatDate(p.fin)}. Le nom choisi ne s’affiche qu’après la clôture`;
      return `<li data-pb="${p.id}"><strong>${esc(p.titre)}</strong><p>${quand}. ${siennes.length || "Aucune"} solution${siennes.length > 1 ? "s" : ""}.</p>
        ${siennes.map((s) => `<p class="ligne"><span>${esc(s.author_name)}${s.id === p.gagnant_solution ? ", choisie" : ""}</span>
          <button class="lien" type="button" data-ouvrir="${esc(s.author_id)}/${p.id}.pdf">Ouvrir le PDF</button>
          <button class="lien" type="button" data-choix="${s.id === p.gagnant_solution ? "" : s.id}">${s.id === p.gagnant_solution ? "Annuler le choix" : "Choisir comme meilleure"}</button></p>`).join("")}</li>`;
    }).join("");
  }

  liste.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    b.disabled = true;
    etat.textContent = "";
    try {
      if (b.dataset.ouvrir) {
        const onglet = window.open("", "_blank");
        const { data, error } = await sb.storage.from("solutions").createSignedUrl(b.dataset.ouvrir, 600);
        if (error) throw error;
        if (onglet) onglet.location = data.signedUrl; else location.href = data.signedUrl;
      } else {
        const { error } = await sb.rpc("choisir_gagnant", { probleme: b.closest("[data-pb]").dataset.pb, gagnante: b.dataset.choix || null });
        if (error) throw error;
        await charger();
      }
    } catch (err) {
      etat.textContent = errorText(err);
    } finally {
      b.disabled = false;
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = form.elements, debut = new Date(f.debut.value), fin = new Date(f.fin.value);
    if (!(fin > debut)) return void (etatForm.textContent = "La fin doit être après le début.");
    const { error } = await sb.from("problemes").insert({
      titre: f.titre.value.trim(), enonce: f.enonce.value.trim(), question: f.question.value.trim(),
      solution: f.solution.value.trim(), debut: debut.toISOString(), fin: fin.toISOString(),
    });
    if (error) return void (etatForm.textContent = errorText(error));
    form.reset();
    etatForm.textContent = "C’est enregistré. Il s’affichera tout seul à sa date de début.";
    return charger();
  });
  return charger();
}
