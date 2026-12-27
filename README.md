# AutoLab Pro

Laboratoire virtuel d'automatique, en français et sans code. On règle un système avec des curseurs, et toutes les vues réagissent en même temps.

![Capture d'écran d'AutoLab Pro](docs/capture.png)

## Ce que l'on peut faire

- **Choisir un procédé** : 1er ordre, 2nd ordre, intégrateur ou fonction de transfert d'ordre N, avec un retard pur. L'ordre N s'écrit `(s+1)(s^2+2s+5)` ou `1, 2, 5`.
- **Le réguler** avec un PID à dérivée filtrée, une limite de commande, un anti-emballement et une perturbation.
- **Voir toutes les analyses du même système** : réponse temporelle, commande, Bode, Nyquist, Black avec abaque et lieu d'Evans.
- **Suivre une pulsation** : survoler Bode, Nyquist ou Black montre le même point sur les trois diagrammes.
- **Régler depuis le lieu d'Evans** : un clic sur une branche applique le gain correspondant.
- **Lire les résultats** : stabilité, dépassement, temps de montée et de réponse, erreur statique, marges de gain, de phase, de retard et distance au point −1.
- **Comparer** jusqu'à trois essais figés, et exporter en PNG ou en CSV.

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
| `frontend/lib/engine` | Moteur de calcul en TypeScript, exécuté dans le navigateur |
| `frontend/components` | Interface et graphiques SVG (Next.js, React, Tailwind) |
| `backend` | API FastAPI et python-control, facultative pour le site. Elle produit les valeurs de référence des tests |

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
cd backend
uvicorn main:app --reload         # http://localhost:8000/docs
```

Sous Windows, `START.bat` lance ensuite les deux.

## Tests

```bash
cd frontend && npm test && npm run lint
cd backend && pip install -r requirements-dev.txt && pytest
```

Les tests du moteur le comparent à la théorie et à `frontend/lib/engine/fixtures.json`. Ce fichier est produit par python-control et par une intégration numérique indépendante :

```bash
cd backend && python generate_fixtures.py
```
