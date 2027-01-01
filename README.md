# FocusIvoire

Bibliothèque gratuite de sujets scolaires et universitaires. Pages statiques servies par GitHub Pages ; comptes, documents et filigrane gérés par Supabase (offre gratuite, sans carte bancaire).

## Ce qu'il y a dans le dépôt

| Dossier ou fichier | Rôle |
| --- | --- |
| `*.html`, `site.css` | Pages du site. Les élèves ont quatre onglets : `index` (les sujets, un rayon par niveau : lycée, prépa, université, concours), `deposer` (envoyer ou demander un sujet), `probleme`, `compte`. `lire` ouvre un sujet. `concours` et `anciens-sujets-ensea` présentent le concours ENSEA. |
| `moderation`, `statistiques`, `codes-cv`, `admin.css` | Pages de l'équipe. |
| `cv.html`, `page-cv.css` | Créateur de CV, avec sa propre mise en page pour l'impression. |
| `livre.html`, `page-livre.css` | Le livre « Réussir l'ENSEA » : 5 minutes de lecture gratuite, puis un code pour le PDF. |
| `bibliotheque`, `niveaux`, `demandes` | Anciennes adresses : elles renvoient vers les nouvelles pages, pour les liens déjà partagés. |
| `scripts/` | Code des pages (modules ES, sans étape de compilation). `supabase-config.js` désigne le projet Supabase utilisé, `catalog.js` les niveaux, les classes et les matières, `sujets.js` les sujets écrits en dur sur l'accueil. |
| `js/`, `styles.css`, `cv.css`, `fonts/inter.woff2`, `fonts/bricolage.woff2`, `fonts/syne.woff2` | L'ancien site, à ne plus modifier. Un téléphone qui a gardé une ancienne page en mémoire y trouve encore ses fichiers. À supprimer à partir d'avril 2027. |
| `images/` | Première page des sujets de présélection, lisible sans compte. Tout ce qui est ici est public : jamais les autres pages. |
| `sw.js` | Garde les pages et les sujets ouverts pour les relire sans connexion. |
| `supabase/migrations/` | Tables, règles de sécurité (RLS) et dossiers de fichiers. |
| `supabase/functions/bibliotheque/` | Fonction serveur : vérification des dépôts, publication, refus, retrait, lecture filigranée, rôles, suppression de compte. |
| `tests/` | Tests du parcours complet et des règles sur un Supabase local. |
| `.github/workflows/keep-alive.yml` | Interroge la base chaque jour pour éviter la mise en pause d'un projet gratuit. |

## Fonctionnement

1. **Connexion** : Google ou code reçu par e-mail. Le premier passage demande le nom et le niveau (lycée, prépa, université ou concours) ; l'établissement se remplit dans « Compte ».
2. **Dépôt** : l'élève donne le fichier, la classe ou le concours, le nom du sujet, la matière et l'année. `scripts/classer.js` en déduit le rayon (niveau, classe, matière, type) et l'équipe corrige avant de publier. Le document est créé « en attente », le PDF va dans le dossier `incoming`, puis la fonction vérifie que c'est un PDF lisible (10 Mo maximum).
3. **Modération** : un modérateur corrige les informations, puis publie ou refuse avec une raison visible par l'auteur.
4. **Lecture** : le PDF publié n'est jamais envoyé tel quel. La fonction ajoute sur chaque page « Lu par {nom} · {date} » et un identifiant de lecteur, enregistre la lecture, puis la page l'affiche. Limite : 30 ouvertures par heure et par lecteur. Sans compte, on voit la première page quand elle existe dans `images/`, sinon une couverture avec l'année.

## Le livre

Les 776 pages (images) et le PDF ne sont **jamais dans ce dépôt**, il est public. Ils sont dans le dossier privé `livre` de Supabase : `pages/1.webp` à `pages/776.webp`, et `livre.pdf`. La fonction `livre` donne les pages pendant 5 minutes, puis le PDF contre un code, avec le nom de l'acheteur en bas des pages. Durée, limites et codes : `supabase/migrations/20261228190000_livre.sql`. L'administrateur crée les codes sur `codes-cv.html`.

Nouvelle version du livre : relancer `preparer.py` (dossier du livre, `pour-le-site`), remplacer les fichiers dans Supabase, et changer `PAGES` dans `supabase/functions/livre/index.ts` et `scripts/livre.js` si le nombre de pages change.

## Le concours blanc

`probleme.html` : un problème par jour, en choix multiples (`problemes.choix` ; `problemes.bonne` compte à partir de 1). Une seule réponse par membre, et la bonne ne sort de la base qu’après la fermeture, ou pour le membre qui a déjà répondu (`resultat_probleme`). Les points comptent tout de suite : 10 pour la première personne à trouver, 9 pour la deuxième, jusqu’à 1 ; 0 pour une mauvaise réponse (`points_problemes`). `classement_semaine` les additionne du lundi au dimanche ; à égalité, les bonnes réponses puis le temps départagent. Les visiteurs ne voient que le premier mot du nom et une initiale. L’équipe n’est pas classée. Les problèmes à venir et leurs réponses ne vont **jamais dans ce dépôt**, il est public.

`concours-blanc.html` ouvre un sujet à une heure fixée, puis son corrigé si `corrige_le` a une date (vide : personne ne peut le lire). Le sujet et le corrigé ne sont **jamais dans ce dépôt** avant l'épreuve, il est public : ils sont dans le dossier privé `concours-blanc` de Supabase, rangés par date (`2026-12-31/sujet.pdf`, `sujet-tel-1.webp`, `sujet-pc-1.webp`, et pareil pour `corrige`). La table `concours_blancs` donne les heures, et la base refuse les fichiers avant (`supabase/migrations/20261229210000_concours_blanc.sql`). Pour changer l'heure : modifier `ouvre_le` et `corrige_le`, puis la phrase de `concours-blanc.html`, `index.html` et `liens.html`. Après `envoi_fin`, ou dès que le corrigé est ouvert, l’épreuve est terminée : plus de bouton « Commencer » ni de chronomètre, le sujet et le corrigé restent lisibles.

Les élèves envoient leur copie sans compte, entre `ouvre_le` et `envoi_fin` (vide : pas d'envoi) : photos ou PDF, 4 Mo au plus, 3 envois au plus par appareil. Les fichiers vont dans le dossier privé `copies`, que seule l'équipe peut lire. On les note sur `copies.html` (lien dans Compte, « Pour l’équipe »). Rien ne s'affiche tout seul : un administrateur touche « Afficher les résultats sur le site ». Les noms sont affichés à partir de 10, et chaque élève voit sa note sur l'appareil qui a envoyé la copie. `resultats_prevus` est la date annoncée dans les textes. Après les résultats, effacer les fichiers depuis la même page (`supabase/migrations/20261229230000_concours_copies.sql`).

## Comment les sujets se rangent sur l'accueil

L'accueil a un rayon par niveau, et dans chaque rayon un groupe par classe ou par école. Les examens et les concours ont une case par année ; les devoirs, les cours et les corrigés ont une ligne chacun, avec leur établissement. Un rayon vide le dit, et propose de déposer le premier sujet. L'accueil s'ouvre sur le niveau choisi à l'inscription ou sur le dernier rayon lu ; à la première visite, ou si ce rayon est vide, sur Concours, le plus rempli aujourd'hui (`n = "concours"` et `ecrits` dans `index.html`).

Un sujet publié depuis « Modération » apparaît tout seul à sa place (`scripts/series.js` la choisit d'après le niveau, la classe, la matière et le titre). Un niveau, une classe ou une matière de plus : `scripts/catalog.js`, puis la liste de `deposer.html`.

Les visiteurs voient aussi les sujets récents si la fonction `catalogue` est installée dans la base (`supabase/migrations/20261224210000_catalogue.sql`) ; sans elle, il faut un compte pour les voir.

Pour écrire un sujet en dur (lien direct pour Google, chapitres affichés, première page sans compte) :

1. une ligne dans `scripts/sujets.js`, avec l'identifiant du document ;
2. l'année au bon endroit dans `index.html`, et dans `anciens-sujets-ensea.html` pour l'ENSEA ;
3. si vous voulez la première page sans compte : `images/<ligne>-<année>-600.webp` et `-900.webp`, et `image: true` ;
4. `cd tests && node --test sujets.test.js` vérifie que tout concorde.

## Travailler en local

Prérequis : Node 22, Docker, le CLI Supabase (`npx supabase`).

```
npx supabase start
python3 -m http.server 5000
```

Ouvrez http://127.0.0.1:5000 : sur `localhost` les pages utilisent automatiquement le Supabase local. Les e-mails de connexion arrivent dans Mailpit (http://127.0.0.1:54324). Pour devenir administrateur en local : `update public.profiles set role = 'admin' where email = '…';` dans la base (port 54322).

Tests : `cd tests && npm install && npm test`. Sans base locale, ceux-ci suffisent pour les pages : `node --test classer.test.js cv.test.js photos.test.js search.test.js share.test.js sujets.test.js`.

## Mise en place sur supabase.com

1. Créez un compte et un projet gratuit (région Europe). Aucune carte n'est demandée pour l'offre gratuite.
2. **SQL Editor** : collez et exécutez `supabase/migrations/20261214150000_bibliotheque.sql`.
3. **Edge Functions** : créez une fonction `bibliotheque` avec les fichiers `index.ts` et `stamp.ts` (ou `npx supabase functions deploy bibliotheque`).
4. **Authentication > URL Configuration** : Site URL `https://focusivoire.com`, et ajoutez `https://focusivoire.com/**` aux Redirect URLs.
5. **Authentication > Providers** : activez Google (identifiants OAuth créés dans Google Cloud Console, gratuit) ; la connexion par e-mail est active par défaut. Pour qu'elle envoie un code : **SMTP Settings** avec un service d'envoi (Resend), puis `supabase/modeles/code-connexion.html` dans les deux modèles **Magic link or OTP** et **Confirm sign up**.
6. Copiez l'URL du projet et la clé publique (publishable / anon) dans `scripts/supabase-config.js`.
7. Dans le SQL Editor : `insert into public.admin_emails values ('votre@adresse');`. Ce compte devient administrateur à sa première connexion (pour un compte déjà créé : `update public.profiles set role = 'admin' where email = 'votre@adresse';`).

Limites de l'offre gratuite : 1 Go de fichiers, 5 Go téléchargés par mois, mise en pause après 1 semaine sans activité (évitée par `keep-alive.yml`). L'envoi d'e-mails intégré à Supabase est limité à 2 messages par heure pour tout le site : il faut un service d'envoi (SMTP).

## Adresse du site

https://focusivoire.com/
