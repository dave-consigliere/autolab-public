# AutoLab Pro

**Espace de travail web pour la simulation et l’analyse des systèmes automatiques.**

AutoLab Pro est une plateforme orientée usage professionnel : configurer un système, lancer des simulations, lire les réponses temporelles ou fréquentielles, figer des courbes pour comparer des réglages, exporter les données — le tout dans une interface unique, en français, pensée pour la démonstration et le travail d’ingénierie.

---

## Rôle du produit

- **Accélérer** l’exploration de modèles classiques (1er ordre, 2e ordre, ordre N, PID, analyses fréquentielles).
- **Structurer** le flux de travail : préréglages intelligents, zone d’analyse, comparaisons gelées, export CSV, historique des exécutions de session.
- **Séparer** clairement interface (Next.js) et moteur de calcul (FastAPI), pour une évolution et un déploiement maîtrisés.

---

## Modes de simulation pris en charge

| Mode | Description |
|------|-------------|
| **1er ordre** | Réponse indicielle d’un système du premier ordre (gain, constante de temps, durée). |
| **2e ordre** | Réponse indicielle avec amortissement et pulsation naturelle ; indicateurs KPI (dépassement, temps de montée, temps d’établissement) lorsque disponibles. |
| **Ordre N** | Fonction de transfert saisie par numérateur et dénominateur (coefficients). |
| **PID** | Boucle avec régulateur PID, procédé modélisé et perturbation de charge paramétrable. |
| **Bode** | Diagramme de Bode (gain et phase). |
| **Nyquist** | Diagramme de Nyquist. |
| **Black** | Diagramme de Black (Nichols). |

**Module de modélisation par blocs** : espace dédié sur la route **`/modelisation`** pour composer un schéma avec bibliothèque de blocs et zone de travail (complément au flux de simulation guidé de la page d’accueil).

---

## Structure de l’espace de travail (SaaS)

La page principale **`/`** organise l’application comme un cockpit :

- **Colonne de pilotage** : sélection du type de système, paramètres, lancement de simulation, actions de gel et d’export.
- **Zone centrale** : visualisation des graphiques (Chart.js) selon le mode actif.
- **Panneau d’analyse à droite** : indicateurs KPI lorsque le contexte le permet, synthèse d’exécution, **historique des simulations** (mémoire de session des exécutions réussies), **historique des comparaisons** (instantanés gelés manuellement).

Cette séparation vise une lecture rapide pour démo ou recrutement : configuration à gauche, résultat au centre, décision et contexte à droite.

---

## Fonctionnalités clés

### Smart Presets

Jeux de paramètres **préconfigurés** (1er ordre stable, 2e ordre sous-amorti, PID avec perturbation, balayage Bode, etc.) pour démarrer une analyse crédible en un clic, sans ressaisir les valeurs de base.

### Comparaisons gelées

Après une simulation temporelle réussie, l’utilisateur peut **figer** la courbe courante pour la superposer aux exécutions suivantes. C’est une comparaison **analytique volontaire**, distincte de l’historique automatique des simulations.

### Export CSV

Export des données de la simulation active au format **CSV**, pour reprise dans Excel, Python ou autre outil — sans modifier le moteur de calcul.

### Accessibilité

Régions sémantiques, intitulés pour lecteurs d’écran, états de chargement et d’erreur annoncés de façon cohérente, actions au clavier (focus visible) sur les contrôles critiques.

### Gestion d’erreurs orientée production

Messages d’erreur **en français** en cas d’échec réseau, timeout, surcharge (429) ou indisponibilité serveur, avec possibilité de réessayer sans perdre le contexte de configuration.

### Historique des simulations (session)

Liste des exécutions **réussies** durant la session courante (libellé, mode, heure, résumé compact des paramètres). Effaçable indépendamment des comparaisons gelées ; pas de persistance disque dans la phase actuelle du produit.

---

## Architecture

- **Frontend** : Next.js (App Router), React, TypeScript, Tailwind CSS ; client HTTP (Axios) vers l’API ; graphiques via Chart.js / react-chartjs-2 ; module modélisation avec React Flow.
- **Backend** : FastAPI, organisation modulaire (`backend/app` : routes, schémas, services, simulation scientifique, validation). CORS configuré pour le développement local avec le frontend.

Les **contrats d’API** et la **logique scientifique** évoluent côté backend ; le frontend adapte les formulaires et les adaptateurs de graphiques sans mélanger le calcul dans l’UI.

---

## Prérequis

- **Node.js** 18 ou supérieur (recommandé : LTS actuelle).
- **Python** 3.10+ avec un environnement virtuel.

---

## Lancer le frontend en local

```bash
cd frontend
npm install
npm run dev
```

L’application est servie par défaut sur **http://localhost:3000** (`/` pour l’espace simulation, `/modelisation` pour la modélisation par blocs).

Autres scripts utiles :

```bash
npm run build   # build de production
npm run start   # serveur Next après build
npm run lint    # ESLint
```

---

## Lancer le backend en local

Depuis la **racine du dépôt** (le dossier qui contient `backend/` et `frontend/`), avec l’environnement virtuel activé et les dépendances installées :

```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

L’API est alors exposée (selon configuration) sur le port **8000**. Le frontend doit pointer vers cette base d’URL (variables d’environnement ou client API du projet, selon votre branche).

> **Note Windows** : le script `START.bat` à la racine peut lancer backend et frontend dans des fenêtres séparées si un environnement `venv` est déjà en place à la racine ; adaptez les chemins et la commande `uvicorn` si votre arborescence diffère.

---

## Déploiement

- **Frontend** : déployable comme application Next.js statique/Node sur Vercel, Azure Static Web Apps, ou tout hébergeur compatible Node 18+.
- **Backend** : conteneur ou service Python (Uvicorn derrière un reverse proxy), avec variables d’environnement pour CORS, secrets et URL du frontend.
- En production, aligner **CORS**, **HTTPS** et la **base URL** du client API sur l’origine réelle du frontend.

---

## Licence et contribution

Les modalités exactes dépendent du dépôt public ou privé : consultez le fichier `LICENSE` s’il est présent, et les consignes d’équipe pour les contributions.

---

*AutoLab Pro — plateforme de simulation pour l’automatique, interface française, architecture prête pour la démo et l’industrialisation progressive.*
