# AutoLab Pro

Laboratoire virtuel d'automatique, en français et sans code. On règle un système avec des curseurs, et toutes les vues réagissent en même temps.

![Capture d'écran de l'accueil](docs/accueil.png)

L'accueil (`/`) mène à trois espaces, **Laboratoire**, **Atelier de blocs** et **Apprendre**, et à six outils. Tous restent à portée d'un clic : un rail à gauche sur ordinateur, une barre en bas sur téléphone. Ils partagent le même moteur de calcul, exécuté dans le navigateur. La commande numérique et l'espace d'état s'ouvrent avec le réglage en cours du laboratoire. En revenant, on retrouve son travail.

## Laboratoire (`/laboratoire`)

![Capture d'écran du laboratoire](docs/capture.png)

- **Partir d'un exemple**, ou choisir un procédé : 1er ordre, 2nd ordre, intégrateur ou fonction de transfert d'ordre N, avec un retard pur. L'ordre N s'écrit `(s+1)(s^2+2s+5)` ou `1, 2, 5`.
- **Le réguler** avec un PID à dérivée filtrée, une limite de commande, un anti-emballement et une perturbation.
- **Voir toutes les analyses du même système** : réponse temporelle, commande, Bode, Nyquist, Black avec abaque et lieu d'Evans. Survoler un diagramme fréquentiel montre la même pulsation sur les autres.
- **Régler depuis le lieu d'Evans** : un clic sur une branche applique le gain correspondant.
- **Lire les résultats** : stabilité, dépassement, temps de montée et d'établissement, erreur statique, marges de gain, de phase, de retard et distance au point −1.
- **Garder une trace** : trois courbes gelées, un historique cliquable, un rapport Markdown, des exports PNG et CSV.

## Apprendre (`/apprendre`)

![Capture d'écran du sommaire des TP, exercices, systèmes réels et maquettes](docs/apprendre.png)

- **TP guidés** : 7 séances dans le laboratoire. Chaque objectif se valide en direct, avec un indice et une solution si besoin.
- **Exercices corrigés** : 14 thèmes, avec de nouvelles valeurs à chaque essai. La correction reconnaît les erreurs classiques. Le numéro de l'énoncé est dans l'adresse (`#n12`) : toute une classe peut recevoir les mêmes valeurs.
- **Systèmes réels** : circuits RC et RLC, moteur, cuve, four, suspension, pendule inversé. Les grandeurs physiques donnent la fonction de transfert, pas à pas.
- La progression reste dans le navigateur.

Dans le laboratoire, un clic sur une mesure montre son calcul, et « Pourquoi ? » démontre la stabilité avec le tableau de Routh. Le menu Exporter produit un compte rendu PDF et un lien qui contient le réglage.

## Partir de ses mesures (`/mesures`)

![Capture d'écran d'un essai de moteur et de son modèle](docs/mesures.png)

- **Import** : un fichier CSV, des cellules collées depuis un tableur, ou un essai d'exemple. Virgule ou point décimal, colonnes et unités reconnues. Le fichier reste dans le navigateur.
- **Modèle** : 1er ordre, 2nd ordre et intégrateur, avec retard, sont ajustés aux mesures. Le plus simple qui les explique bien est conseillé, et les essais trop courts ou trop espacés sont signalés.
- **Réglage** : un clic ouvre ce modèle dans le laboratoire avec le réglage automatique.

Dans le laboratoire, **Régler automatiquement** propose un PI ou un PID (doux, équilibré ou rapide), le compare au réglage en cours et montre le calcul des gains.

## Passer au numérique (`/numerique`)

![Capture d'écran d'un PID échantillonné comparé au PID continu](docs/numerique.png)

Dans le laboratoire, **Passer au numérique** reprend le PID réglé et le fait tourner comme sur une carte.

- **Échantillonnage** : la période se règle au curseur, avec une valeur conseillée et la limite de stabilité. Le PID s'écrit avec Tustin, Euler arrière ou Euler avant, et un calcul lent peut être simulé.
- **Comparaison** : réponses continue et numérique superposées, marge de phase perdue, pôles dans le plan z.
- **Programme Arduino** : complet, avec le réglage et la période choisis. Il envoie ses mesures dans un format que la page Mesures relit.

## Espace d'état (`/etat`)

![Capture d'écran d'un pendule inversé stabilisé par retour d'état](docs/etat.png)

Dans le laboratoire, **Passer en espace d'état** écrit le système choisi sous forme de matrices.

- **Modèle** : A, B, C et D se saisissent comme dans le cours, jusqu'à 6 états, ou se collent depuis un tableur ou MATLAB (`[0 1; -4 -0.4]`). Stabilité, commandabilité et observabilité se mettent à jour à chaque chiffre, et un mode qui échappe à la commande est nommé.
- **Commande** : les pôles se déplacent à la souris ou au doigt. La commande optimale (LQR) et l'action intégrale sont à un clic.
- **Observateur** : états réels et estimés superposés, avec la marge de phase qui reste.
- **Calcul** : toutes les étapes, avec les valeurs saisies. L'adresse de la page contient le réglage complet.

## Systèmes non linéaires (`/non-lineaire`)

![Capture d'écran du plan de phase d'un pendule, avec ses équilibres et la frontière entre ses destins](docs/non-lineaire.png)

Pendule, Van der Pol, Duffing, proies et prédateurs, deux cuves, ou vos propres équations.

- **Plan de phase** : toucher le plan lance une trajectoire, et chaque départ se déplace à la souris ou au doigt. Une phrase dit ce qu'elle devient : elle se pose, rejoint un cycle limite, tourne sur une orbite fermée ou diverge.
- **Équilibres** : trouvés et classés dans le cadre affiché (nœud, foyer, col, centre). Les pointillés rouges passent par les cols et séparent les départs qui n'ont pas le même destin.
- **Linéarisation** : autour de l'équilibre choisi, avec le calcul des pentes. Le modèle se superpose au vrai système, et s'ouvre dans le laboratoire ou en espace d'état.
- **Vos équations** : elles s'écrivent `-k*x1 - c*x2 + u`, et chaque lettre inconnue devient un curseur. Les fonctions acceptées sont affichées sous la saisie. L'adresse de la page contient le réglage complet.

## Espace enseignant (`/enseignant`)

![Capture d'écran des notes d'une classe et des erreurs à reprendre en cours](docs/enseignant.png)

- **Préparer** : choisir des exercices, un barème, et partager le lien du devoir. Les valeurs sont les mêmes pour tous, ou propres à chaque étudiant. Le sujet et le corrigé s'impriment.
- **Écrire ses questions** : un énoncé, une formule tapée comme `G(s) = 3/(0,8s+1)` et mise en forme aussitôt, puis la bonne réponse, en nombre ou au choix. Elles se corrigent comme les exercices et resservent d'un devoir à l'autre.
- **Répondre** (`/devoir`) : l'étudiant ouvre le lien, donne son nom et répond, sur ordinateur ou téléphone. Son travail est gardé sur son appareil. Sa copie tient dans un lien qu'il envoie à l'enseignant.
- **Corriger** : coller les liens reçus, ou toute une conversation. Les notes, le détail de chaque copie et les erreurs les plus fréquentes apparaissent, avec un export pour Excel.

Il n'y a ni compte ni serveur : les copies restent dans le navigateur de l'enseignant. Les réponses attendues se calculent donc aussi dans celui de l'étudiant, et rien ne prouve qui a répondu. C'est un outil d'entraînement et de travail à la maison, pas d'examen.

## Maquettes animées (`/maquettes`)

![Capture d'écran d'un pendule inversé retenu à la main pendant que le PID le redresse](docs/maquettes.png)

Un pendule inversé, un moteur, une cuve et une suspension bougent à l'écran selon le réglage. Tirez la maquette à la souris ou au doigt, et la boucle réagit.

- **Commande** : par un PID, réglable à la main ou automatiquement, ou par vous-même avec le curseur **À la main**.
- **Physique** : équations non linéaires, commande limitée, butées. Le pendule qui part trop loin tombe, et la zone rouge montre d'où le moteur ne peut plus le rattraper.
- **Liens** : les grandeurs sont celles des fiches « Systèmes réels », et la même boucle s'ouvre dans le laboratoire. L'adresse de la page contient le réglage.

## Modélisation par blocs (`/modelisation`)

![Capture d'écran de l'atelier de blocs](docs/blocs.png)

- **Poser** : glisser un bloc, à la souris ou au doigt, ou cliquer dessus pour l'ajouter à la suite du bloc choisi, déjà relié. Lâché sur une liaison, il s'y insère.
- **Relier** : tirer depuis la sortie d'un bloc et lâcher n'importe où sur le suivant. Dans le vide, la liste des blocs s'ouvre. Un retour sur un sommateur prend l'entrée « − ».
- **Tourner** : bouton ↻ au-dessus du bloc ou touche `R` (`Maj+R` dans l'autre sens). Le signal peut aller vers la droite, le bas, la gauche ou le haut ; les liaisons suivent.
- **Supprimer** : corbeille au-dessus du bloc, croix sur la liaison ou touche Suppr. `Ctrl+Z` annule, `Ctrl+Y` rétablit, `Ctrl+D` duplique.
- **Ranger** le schéma d'un clic. Il est gardé dans le navigateur.
- **Partager** : menu Fichier, pour enregistrer le schéma ou copier un lien qui le contient en entier.
- **Simuler ce qui est câblé** : boucles imbriquées, branches et systèmes en série, jusqu'à l'ordre 20.
- **Calculer et décider** : produit, fonctions (|u|, u², √u, sin, cos, exp), min et max, zone morte, comparateur, porte logique, relais à hystérésis, commutateur, bascule, créneaux.
- **Regrouper** des blocs dans un sous-système : les entourer, puis `Ctrl+G`. Un double-clic l'ouvre, `Ctrl+Maj+G` le dégroupe. Jusqu'à cinq niveaux, avec six entrées et six sorties au plus.
- **Comparer** : « Garder » fige la réponse en pointillés, nommée d'après les réglages qui ont changé depuis (« Kp = 2 »). Trois essais au plus, avec leur tableau de mesures. Les sorties se tracent ensemble ou séparément.
- **Lire** les pôles du schéma, sa stabilité, et pour chaque sortie son transfert et ses mesures.
- **Être averti** d'un PID qui n'est pas bouclé, d'une entrée libre, d'un bloc ignoré, d'une boucle algébrique ou d'une division par zéro.

Avec un retard ou une saturation, la réponse est calculée pas à pas. La stabilité tient compte du retard exact ; avec une saturation, le verdict vaut tant que la limite n'est pas atteinte.

Avec un bloc mathématique ou logique, le calcul est aussi pas à pas : chaque seuil franchi est daté et le pas s'y arrête. Si ce bloc est dans une boucle, il n'y a plus de pôles : le verdict décrit ce qui est observé sur la durée simulée (se stabilise, oscille, diverge), avec l'amplitude et la période d'un cycle limite.

## Style

Les couleurs sont des variables CSS en tête de `app/globals.css`, pour les thèmes clair et sombre. L'encre sert à la navigation et aux actions principales, le bleu au signal : courbes, curseurs, liens. Les autres teintes sont réservées aux familles de blocs et aux verdicts.

Les textes et les titres sont en Instrument Sans, les formules et les lettres grecques en STIX Two. Les pictogrammes viennent de Phosphor (licence MIT) et passent tous par `shared/components/Icon.tsx` ; ceux des blocs y sont dessinés à la main, comme de petites courbes. Si la police change, remplacer aussi celles de `shared/preview/fonts`, que les images d'aperçu utilisent.

Les liens envoyés avant la page d'accueil (`/#reglage?…`) ouvrent toujours le laboratoire.

## Aperçu des liens partagés

Un lien envoyé sur WhatsApp, Teams ou LinkedIn s'affiche avec une image, un titre et une phrase propres à la page. Les images sont dessinées à la construction du site : chaque page a son `opengraph-image.tsx`, sur le modèle commun de `shared/preview`, et les courbes viennent du moteur de calcul. Une nouvelle page sans ce fichier reprend l'image de l'accueil.

## Conventions de calcul

- La consigne est un échelon unité. La perturbation s'ajoute à la commande, à l'entrée du procédé.
- Le régulateur est `C(s) = Kp + Ki/s + Kd·s/(Tf·s + 1)`.
- Le temps de montée est mesuré de 10 à 90 %, et le temps de réponse à 5 %.
- Les mesures s'arrêtent à l'instant de la perturbation.
- Avec un retard, la réponse, la stabilité et les marges utilisent le retard exact. Seul le lieu d'Evans l'approche (Padé, ordre 3).
- S'il existe plusieurs marges de gain ou de phase, la plus petite en valeur absolue est affichée.

## Architecture

| Dossier | Rôle |
| --- | --- |
| `frontend/shared/lib/engine` | Moteur de calcul en TypeScript, y compris les schémas-blocs (`diagram.ts`) |
| `frontend/features/accueil` | Page d'accueil |
| `frontend/features/simulation-workspace` | Laboratoire principal |
| `frontend/features/numerique` | Commande numérique et programme Arduino |
| `frontend/features/etat` | Espace d'état : retour d'état, LQR et observateur |
| `frontend/features/maquettes` | Maquettes animées : physique non linéaire et dessins |
| `frontend/features/mesures` | Import de mesures et identification |
| `frontend/features/apprendre` | TP, exercices et systèmes réels |
| `frontend/features/modelisation` | Atelier de blocs (React Flow) |
| `frontend/features/charts` | Graphiques SVG et exports |
| `frontend/shared/components/spaces.ts` | Liste des espaces, lue par la navigation et l'accueil |
| `backend/app` | API FastAPI et python-control, facultative pour le site : routes, schémas, services, calcul, validation |

## Installation

Il faut Node.js 22.12 ou plus. Python 3.11 ou plus n'est nécessaire que pour l'API.

```bash
git clone https://github.com/dave-consigliere/autolab-public.git
cd autolab-public

# Site
cd frontend
npm install
npm run dev          # http://localhost:3000
```

API facultative, depuis la racine du projet :

```bash
python -m venv venv
source venv/bin/activate          # Windows : venv\Scripts\activate
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload         # http://localhost:8000/docs
```

Sous Windows, `START.bat` lance ensuite les deux.

## Tests

```bash
cd frontend && npm test && npm run lint
cd backend && pip install -r requirements-dev.txt && pytest
```

Les tests du moteur le comparent à la théorie et à `frontend/shared/lib/engine/fixtures.json`, à `sampled.fixtures.json` pour la commande numérique, à `state.fixtures.json` pour l'espace d'état, à `hybrid.fixtures.json` pour les blocs mathématiques et logiques, à `phase.fixtures.json` pour les systèmes non linéaires et, pour les maquettes, à `frontend/features/maquettes/model/rigs.fixtures.json`. Ces fichiers sont produits par python-control et par une intégration numérique indépendante :

```bash
cd backend && python generate_fixtures.py
python generate_sampled_fixtures.py  # commande numérique
python generate_state_fixtures.py    # espace d'état
python generate_hybrid_fixtures.py   # blocs mathématiques et logiques
python generate_phase_fixtures.py    # systèmes non linéaires
python generate_rig_fixtures.py      # maquettes animées
```
