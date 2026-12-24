// The papers kept on this device. This page must work with no network at all.
import { listCopies, deleteCopy } from "./offline.js";

const $ = (id) => document.getElementById(id);
const jour = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

async function montrer() {
  const copies = await listCopies();
  $("vide").hidden = copies.length > 0;
  $("copies").hidden = !copies.length;
  $("copies").replaceChildren(...copies.map((c) => {
    const li = document.createElement("li"), titre = document.createElement("a"), note = document.createElement("p"), retirer = document.createElement("button");
    titre.href = `lire.html?doc=${encodeURIComponent(c.id)}`;
    titre.append(Object.assign(document.createElement("strong"), { textContent: c.title }));
    note.textContent = `Gardé le ${jour(c.savedAt)}`;
    retirer.type = "button";
    retirer.className = "lien petit";
    retirer.textContent = "Effacer de cet appareil";
    retirer.addEventListener("click", async () => { await deleteCopy(c.id); montrer(); });
    li.append(titre, note, retirer);
    return li;
  }));
}

const reseau = () => { $("coupe").hidden = navigator.onLine; };
addEventListener("online", reseau);
addEventListener("offline", reseau);
reseau();
montrer();
