-- Problème de la semaine du 22 au 27 décembre 2026 : le cuisinier et les pirates.

insert into public.problemes (titre, enonce, question, solution, debut, fin) values (
  'Le cuisinier et les pirates',
  'Dix-sept pirates mettent la main sur un coffre rempli de pièces d''or. Ils décident de se partager le trésor en parts égales. Une fois le partage fait, il reste 3 pièces. Personne n''arrive à se mettre d''accord sur qui les garde, alors on les donne à Konan, le cuisinier du bateau.

Le soir même, une bagarre éclate et six pirates n''y survivent pas. Les onze qui restent reprennent tout le trésor et refont le partage. Cette fois, il reste 4 pièces, et elles reviennent encore au cuisinier.

Quelques jours plus tard, le bateau fait naufrage. Seuls six pirates, Konan et le coffre arrivent sur une île. On partage une dernière fois : il reste 5 pièces.

Konan commence à faire ses calculs. Et s''il gardait le coffre entier pour lui ?',
  'Combien de pièces y a-t-il au minimum dans le coffre ? Expliquez votre méthode étape par étape.',
  'Le coffre contient au minimum 785 pièces.

1. On cherche un nombre N tel que le reste de N divisé par 17 vaut 3, le reste de N divisé par 11 vaut 4 et le reste de N divisé par 6 vaut 5.

2. On commence par les deux plus petits diviseurs. Les nombres qui laissent 5 quand on les divise par 6 sont 5, 11, 17, 23, 29, 35, 41, 47, 53, 59… Le premier qui laisse aussi 4 quand on le divise par 11 est 59, car 59 = 5 × 11 + 4. Les solutions de ces deux conditions sont donc 59, puis tous les 66 (6 × 11) : 59, 125, 191…

3. On teste cette liste avec 17 : 59, 125, 191, 257, 323, 389, 455, 521, 587, 653, 719, 785. Seul 785 laisse un reste de 3, car 785 = 46 × 17 + 3.

4. Les solutions suivantes s''obtiennent en ajoutant 17 × 11 × 6 = 1 122. La plus petite est donc 785.',
  '2026-12-22 00:00:00+00',
  '2026-12-27 23:59:59+00'
);
