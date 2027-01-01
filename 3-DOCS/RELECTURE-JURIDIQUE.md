# Fiche de relecture juridique — Arène Mathématique v2.4.1

À remettre à un juriste avec `docs/LEGAL.fr.md`. Cette fiche décrit ce que fait le code ; elle n'est pas un avis juridique.

## Données sur le serveur (PythonAnywhere)
| Données | Quand | Durée actuelle |
|---|---|---|
| Invité : nom aléatoire, date, version des conditions acceptées | jeu en ligne sans compte | 60 jours d'inactivité |
| Compte : pseudo, code (haché), e-mail, version et date d'acceptation | inscription | jusqu'à suppression |
| Parties classées, salles, journaux de coups, cote | jeu en ligne | tant que le compte existe (journal anonyme possible après) |
| Amis, invitations, indicateur « en ligne » | social | invitations 3 min à 7 jours |
| Duel éclair : piège, réponse, temps, score | duel en ligne | 30 jours (purge au fil des nouveaux duels) ; totaux : durée du profil |
| Compteurs anonymes par jour | duels et liens | illimitée |
| Adresse IP | limitation de débit (mémoire) ; journaux de l'hébergeur | politique de l'hébergeur |

Hébergeurs tiers : PythonAnywhere (serveur), GitHub Pages (site et APK), Gmail (e-mails de récupération).

## Questions à poser
1. Quel droit s'applique (Comores, pays des hébergeurs, pays des joueurs) ?
2. Le seuil « moins de 15 ans : accord d'un parent », déclaré par une case à cocher, suffit-il ?
3. Les ajouts de la v2.4 (stockage des duels, compteurs) exigent-ils de faire **ré-accepter** les conditions ? (La version acceptée reste « 2026-12 ».)
4. Faut-il un responsable et une adresse de contact privée (aujourd'hui : signalements publics sur GitHub) ?
5. Transfert de données hors du pays des joueurs : quelles mentions ?
6. Licence « tous droits réservés » et composants tiers : rédaction correcte ?
