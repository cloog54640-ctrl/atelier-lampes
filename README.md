# Atelier lampes 3D

Outil web pour concevoir des lampes LED à imprimer en 3D, à partir d'un prénom, d'une forme, d'une image ou d'un dessin. Il crée la boîte et son couvercle, propose le chemin du ruban LED et exporte les pièces en STL.

Les prénoms composés (« Jean-Pierre », « Marie Lou ») peuvent être mis sur une ligne ou l'un au-dessus de l'autre.

Un support pour carte ESP32 (réglé pour l'ESP32-C3 SuperMini) est placé dans la première lettre ; s'il n'y a pas la place, un petit boîtier à part est ajouté.

## Utilisation

Le site est statique : rien à installer ni à compiler. Il doit être servi par un serveur web, par exemple GitHub Pages. Ouvrir `index.html` par un double-clic ne suffit pas, car les navigateurs bloquent alors les modules JavaScript.

Pour l'essayer sur son ordinateur, avec Python :

    python3 -m http.server 8000

puis ouvrir http://localhost:8000.

Une connexion internet est nécessaire : three.js et opentype.js sont chargés depuis jsDelivr, et les aperçus de polices depuis Google Fonts.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html` | Page et mise en forme |
| `app.js` | Réglages, vues, dessin, téléchargements |
| `moteur.js` | Construction des pièces 3D et export STL |
| `ruban.js` | Calcul du chemin du ruban LED |
| `formes.js` | Bibliothèque de formes |
| `catalogue.js` | Liste des polices supplémentaires |
| `lib/` | Polices et moteur géométrique Manifold |

## Composants tiers

- Manifold (`manifold-3d` 3.5.4) : Apache 2.0, voir `lib/LICENCE-manifold-3d.txt`
- Polices : OFL ou Apache 2.0, voir `lib/LICENCES-polices.txt`
- three.js et opentype.js : MIT, chargés depuis jsDelivr
