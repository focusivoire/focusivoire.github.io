// For moderators, under the problem of the day: the answers received and the next problems.
import { lettre } from "./enigme.js";

export async function equipe(app) {
  const { sb, esc, formatDate, errorText } = app;
  const zone = document.getElementById("equipe");
  zone.hidden = false;
  zone.innerHTML = `<h2>Pour l’équipe</h2><p class="etat" role="status"></p><ul class="liste"></ul>
    <div class="liens"><details><summary>Ajouter un problème</summary><div><form class="formulaire">
      <div><label class="nom" for="n-titre">Titre</label><input class="champ" id="n-titre" name="titre" required minlength="3" maxlength="120"></div>
      <div><label class="nom" for="n-enonce">Énoncé</label><textarea class="champ" id="n-enonce" name="enonce" required minlength="10" maxlength="4000" rows="8"></textarea><p class="petit doux">Une ligne vide entre les paragraphes.</p></div>
      <div><label class="nom" for="n-question">Question</label><textarea class="champ" id="n-question" name="question" required minlength="3" maxlength="500" rows="2"></textarea></div>
      <fieldset class="proposer"><legend class="nom">Les choix</legend>${[1, 2, 3, 4].map((n) => `
        <div><input type="radio" name="bonne" value="${n}" aria-label="${lettre(n)} est la bonne réponse" required><input class="champ" name="choix" aria-label="Choix ${lettre(n)}" placeholder="${lettre(n)}" maxlength="120"${n < 3 ? " required" : ""}></div>`).join("")}
        <p class="petit doux">Cochez la bonne réponse. Deux choix au minimum.</p></fieldset>
      <div><label class="nom" for="n-solution">Explication</label><textarea class="champ" id="n-solution" name="solution" maxlength="4000" rows="6"></textarea><p class="petit doux">Affichée après la clôture.</p></div>
      <div class="deux"><div><label class="nom" for="n-debut">Début</label><input class="champ" id="n-debut" name="debut" type="datetime-local" required></div>
      <div><label class="nom" for="n-fin">Fin</label><input class="champ" id="n-fin" name="fin" type="datetime-local" required></div></div>
      <button class="bouton second" type="submit">Enregistrer ce problème</button>
      <p class="etat" role="status"></p>
    </form></div></details></div>`;
  const etat = zone.querySelector(".etat"), liste = zone.querySelector(".liste"), form = zone.querySelector("form"), etatForm = form.querySelector(".etat");

  // The open problem, tomorrow’s and the last ones, with what was received.
  async function charger() {
    const { data: tous, error: e1 } = await sb.from("problemes").select("id, titre, debut, fin, choix, bonne, gagnant_solution, reponses_probleme(count)")
      .lte("debut", new Date(Date.now() + 864e5).toISOString()).order("debut", { ascending: false }).limit(6);
    if (e1) return void (etat.textContent = errorText(e1));
    const { data: recues, error } = await sb.from("solutions").select("*").in("probleme_id", tous.map((p) => p.id)).order("envoye_le");
    if (error) return void (etat.textContent = errorText(error));
    const { data: dernier } = await sb.from("problemes").select("fin").order("fin", { ascending: false }).limit(1).maybeSingle();
    if (dernier) etat.textContent = `Des problèmes sont programmés jusqu’au ${formatDate(dernier.fin)}.`;
    liste.innerHTML = tous.map((p) => {
      const siennes = recues.filter((s) => s.probleme_id === p.id), maintenant = new Date();
      const quand = new Date(p.debut) > maintenant ? `Programmé pour le ${formatDate(p.debut)}`
        : new Date(p.fin) < maintenant ? "Terminé" : `Ouvert jusqu’au ${formatDate(p.fin)}`;
      const n = p.choix ? p.reponses_probleme[0].count : siennes.length, mot = p.choix ? "réponse" : "solution";
      return `<li data-pb="${p.id}"><strong>${esc(p.titre)}</strong><p>${quand}. ${n || "Aucune"} ${mot}${n > 1 ? "s" : ""}.${p.choix ? ` La bonne : ${lettre(p.bonne)}. ${esc(p.choix[p.bonne - 1])}.` : ""}</p>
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
    const choix = [...f.choix].map((c) => c.value.trim()), bonne = Number(f.bonne.value), remplis = choix.filter(Boolean);
    if (choix.slice(0, remplis.length).some((c) => !c)) return void (etatForm.textContent = "Remplissez les choix dans l’ordre, sans laisser de trou.");
    if (bonne > remplis.length) return void (etatForm.textContent = "La bonne réponse est vide.");
    const { error } = await sb.from("problemes").insert({
      choix: remplis, bonne,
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
