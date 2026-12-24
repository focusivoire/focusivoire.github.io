// Sign-in page: where Google brings people back, and where the name is asked the first time.
import { currentUser, safeNext } from "./app.js";
import { entrer } from "./entrer.js";

const params = new URLSearchParams(location.search);
const user = await currentUser();
const bloc = entrer(document.getElementById("entrer"), {
  next: safeNext(params.get("next")),
  erreur: params.get("error_description") ? "Cette connexion a expiré. Recommencez."
    // Links sent before the codes (and Google) only finish in the browser that asked.
    : params.get("code") && !user ? "Ce lien s’est ouvert dans un autre navigateur que celui de votre demande. Recevez un code ici : il marchera." : "",
});
if (user) {
  document.getElementById("titre").textContent = "Bienvenue";
  document.getElementById("intro").textContent = "Une dernière chose, et votre compte est prêt.";
  await bloc.connu();
} else bloc.commencer();
