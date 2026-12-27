import type { Form } from "@/features/simulation-workspace/model/form";
import type { View } from "@/features/simulation-workspace/model/presets";
import type { Analysis } from "@/shared/lib/engine";
import type { NumberField } from "./exercises";

interface Common {
  title: string;
  /** Consigne ; les formules sont entre `$`. */
  text: string;
  hint: string;
  /** Ce qu'il faut retenir, montré une fois l'étape réussie. */
  lesson: string;
  /** Réglages changés à l'entrée de l'étape. */
  set?: Partial<Form>;
  view?: View;
}
/** Un objectif à atteindre dans le laboratoire. */
export interface Goal extends Common {
  goal: string;
  check: (a: Analysis) => boolean;
  /** Un réglage qui convient. */
  solution: Partial<Form>;
}
/** Une valeur à lire ou à calculer. */
export interface Question extends Common {
  question: NumberField;
}
export type TpStep = Goal | Question;

export interface Tp {
  id: string;
  title: string;
  text: string;
  minutes: number;
  start: Partial<Form>;
  steps: TpStep[];
}

const stable = (a: Analysis) => a.stability.verdict === "stable";
const precise = (a: Analysis) => stable(a) && a.metrics.finalValue !== null && Math.abs(a.metrics.finalValue - 1) < 1e-6;
const over = (a: Analysis) => a.metrics.overshoot ?? Infinity;
const settle = (a: Analysis) => a.metrics.settlingTime ?? Infinity;
const peakCommand = (a: Analysis) => Math.max(...(a.time.u ?? [Infinity]).map(Math.abs));
const near = (v: number, target: number, tolerance: number) => Math.abs(v - target) <= tolerance * Math.abs(target);
const phase = (a: Analysis) => a.margins.phase?.value ?? Infinity;
const gain = (a: Analysis) => a.margins.gain?.value ?? Infinity;

export const TPS: Tp[] = [
  {
    id: "premier-ordre", title: "Apprivoiser un premier ordre", text: "Gain, constante de temps et bande passante.", minutes: 10,
    start: { kind: "first", K: 2, tau: 1.5 },
    steps: [
      {
        title: "Lire la valeur finale", text: "La courbe montre la réponse à un échelon unité. Vers quelle valeur tend-elle ?",
        question: { label: "Valeur finale", answer: 2, tolerance: 0.03 }, hint: "Passez le curseur sur la fin de la courbe.",
        lesson: "La valeur finale est le gain statique $K = G(0)$, multiplié par l'amplitude de l'échelon.",
      },
      {
        title: "Mesurer la constante de temps", text: "À quel instant la sortie atteint-elle 63 % de sa valeur finale ?",
        question: { label: "Instant", unit: "s", answer: 1.5, tolerance: 0.07, traps: [{ value: 0.63, message: "C'est le pourcentage. On cherche l'instant où la sortie vaut 0,63 × 2 = 1,26." }] }, hint: "Cherchez l'instant où la sortie vaut $0,63 × 2 = 1,26$.",
        lesson: "C'est la constante de temps $τ$. Elle se lit toujours à 63 %, quel que soit le gain.",
      },
      {
        title: "Changer seulement le gain", text: "Amenez la valeur finale à 3 sans changer la vitesse du système.",
        goal: "Valeur finale de 3, avec τ = 1,5 s", check: (a) => near(a.metrics.finalValue ?? 0, 3, 0.01) && near(a.scenario.plant.den[0], 1.5, 0.01),
        hint: "Un seul curseur agit sur la valeur finale.", solution: { K: 3 },
        lesson: "$K$ étire la courbe en hauteur, $τ$ l'étire en largeur. Les deux effets sont indépendants.",
      },
      {
        title: "Accélérer le système", text: "Réglez maintenant le temps d'établissement à 5 % sous une seconde.",
        goal: "Établissement en moins de 1 s", check: (a) => settle(a) < 1, hint: "Le temps d'établissement vaut $3τ$.", solution: { tau: 0.3 },
        lesson: "Pour un premier ordre, $t_{r} = 3τ$. Il faut donc $τ < 0,33$ s.",
      },
      {
        title: "Passer en fréquentiel", text: "Voici le diagramme de Bode pour $K = 1$ et $τ = 0,5$ s. À quelle pulsation le gain vaut-il −3 dB ?", set: { K: 1, tau: 0.5 }, view: "bode",
        question: { label: "Pulsation de coupure", unit: "rad/s", answer: 2, tolerance: 0.06, traps: [{ value: 0.5, message: "C'est τ. La pulsation de coupure est son inverse." }] }, hint: "À cette pulsation, la phase vaut $−45°$.",
        lesson: "La pulsation de coupure est $1/τ$. Un système rapide laisse donc passer des fréquences plus élevées.",
      },
    ],
  },
  {
    id: "second-ordre", title: "Dompter les oscillations", text: "Amortissement, dépassement et résonance.", minutes: 10,
    start: { kind: "second", K: 1, zeta: 0.2, wn: 5 },
    steps: [
      {
        title: "Lire un dépassement", text: "La sortie dépasse sa valeur finale avant de s'y stabiliser. De combien, en pourcentage ?",
        question: { label: "Dépassement", unit: "%", answer: 52.66, tolerance: 0.05, traps: [{ value: 1.527, message: "C'est la hauteur du pic. Le dépassement est l'écart avec la valeur finale, en %." }] }, hint: "Comparez le premier pic à la valeur finale, qui vaut 1.",
        lesson: "Le dépassement ne dépend que de l'amortissement : $D = 100·e^{−π·ζ/√{1 − ζ²}}$.",
      },
      {
        title: "Réduire le dépassement", text: "Gardez $ω_{n} = 5$ rad/s et ramenez le dépassement sous 5 %.",
        goal: "Dépassement inférieur à 5 %", check: (a) => over(a) < 5 && near(a.scenario.plant.den[2], 25, 0.01), hint: "Augmentez l'amortissement $ζ$.", solution: { zeta: 0.75 },
        lesson: "Avec $ζ = 0,7$, le dépassement est d'environ 5 %. C'est un réglage très courant.",
      },
      {
        title: "Trouver le plus rapide", text: "Un amortissement fort supprime le dépassement, mais ralentit la réponse. Trouvez le meilleur compromis, toujours à $ω_{n} = 5$ rad/s.", set: { zeta: 1.2 },
        goal: "Établissement en moins de 0,62 s", check: (a) => settle(a) < 0.62 && near(a.scenario.plant.den[2], 25, 0.01), hint: "Descendez $ζ$ pas à pas et surveillez le temps d'établissement.", solution: { zeta: 0.7 },
        lesson: "Le temps d'établissement à 5 % est minimal pour $ζ ≈ 0,7$ : la sortie dépasse juste assez pour rester dans la bande de ±5 %.",
      },
      {
        title: "Faire disparaître la résonance", text: "Sur Bode, le pic signale une résonance. Faites-le disparaître.", set: { zeta: 0.2 }, view: "bode",
        goal: "Aucun gain au-dessus du gain statique", check: (a) => Math.max(...a.frequency.db) <= a.frequency.db[0] + 0.01, hint: "Le pic existe tant que $ζ < 1/√{2}$.", solution: { zeta: 0.75 },
        lesson: "La résonance fréquentielle disparaît à partir de $ζ = 0,707$. Le dépassement temporel, lui, ne disparaît qu'à $ζ = 1$.",
      },
    ],
  },
  {
    id: "precision", title: "Du gain à l'action intégrale", text: "Précision, perturbation et limite de commande.", minutes: 15,
    start: { kind: "first", K: 2, tau: 1.5, loop: true, kp: 1, ki: 0, kd: 0 },
    steps: [
      {
        title: "Constater l'erreur", text: "La boucle est réglée avec un gain seul. La sortie n'atteint pas la consigne. Quelle est l'erreur statique ?",
        question: { label: "Erreur statique", unit: "%", answer: 100 / 3, tolerance: 0.03, traps: [{ value: 200 / 3, message: "C'est la valeur atteinte. L'erreur est ce qui manque." }] }, hint: "La consigne vaut 1. Lisez la valeur finale de la sortie.",
        lesson: "Sans intégrateur, $ε = 1/(1 + K_{p}·K)$. Ici, $1/(1 + 1 × 2) = 33 %$.",
      },
      {
        title: "Augmenter le gain", text: "Passez l'erreur sous 10 % avec l'action proportionnelle seule.",
        goal: "Erreur sous 10 %, avec Ki = 0", check: (a) => stable(a) && a.scenario.pid?.ki === 0 && 1 - (a.metrics.finalValue ?? 0) < 0.1, hint: "Il faut $K_{p}·K > 9$.", solution: { kp: 5 },
        lesson: "L'erreur diminue mais ne s'annule jamais. Regardez aussi la commande : elle devient très forte au départ.",
      },
      {
        title: "Annuler l'erreur", text: "Ajoutez une action intégrale.", goal: "Erreur statique nulle", check: precise, hint: "N'importe quel $K_{i}$ positif convient ici.", solution: { ki: 2 },
        lesson: "L'intégrale accumule l'erreur tant qu'elle existe. La commande ne se stabilise que lorsque l'erreur est nulle.",
      },
      {
        title: "Résister à une perturbation", text: "Une charge agit maintenant à 8 s. Limitez la chute de la sortie.", set: { kp: 1, ki: 0.5, disturb: true, distTime: 8, distAmp: -1, autoDuration: false, duration: 20 },
        goal: "Sortie au-dessus de 0,8 après la charge, puis retour à 1", hint: "Augmentez $K_{p}$ pour limiter la chute, et $K_{i}$ pour revenir plus vite.", solution: { kp: 5, ki: 5 },
        check: (a) => {
          const after = a.time.y.filter((_, i) => a.time.t[i] >= 8);
          return stable(a) && a.scenario.disturbance?.amplitude === -1 && Math.min(...after) > 0.8 && Math.abs(after[after.length - 1] - 1) < 0.02;
        },
        lesson: "La consigne et la perturbation n'empruntent pas le même chemin. Une boucle peut bien suivre l'une et mal rejeter l'autre.",
      },
      {
        title: "Ménager l'actionneur", text: "L'actionneur ne peut pas dépasser 3. Gardez une boucle rapide et précise sans dépasser cette valeur.", set: { kp: 6, ki: 1, disturb: false, autoDuration: true },
        goal: "Commande ≤ 3, erreur nulle, dépassement < 5 %, établissement < 1 s", check: (a) => precise(a) && peakCommand(a) <= 3.01 && over(a) < 5 && settle(a) < 1,
        hint: "Au départ, la commande vaut $K_{p}$. Choisissez ensuite $K_{i} = K_{p}/τ$ pour compenser le pôle.", solution: { kp: 3, ki: 2 },
        lesson: "Avec $K_{p}/K_{i} = τ$, le zéro du PI compense le pôle du procédé : la boucle fermée devient un premier ordre, sans dépassement.",
      },
    ],
  },
  {
    id: "stabilite", title: "Chercher la limite de stabilité", text: "Gain critique, marges et réglage de Ziegler et Nichols.", minutes: 20,
    start: { kind: "general", numText: "1", denText: "(s+1)^3", loop: true, kp: 1, ki: 0, kd: 0 },
    steps: [
      {
        title: "Atteindre l'oscillation entretenue", text: "Trois premiers ordres à la suite sont bouclés avec un gain. Augmentez $K_{p}$ jusqu'à ce que la sortie oscille sans s'amortir ni diverger.",
        goal: "Marge de gain nulle, à 0,2 dB près", check: (a) => a.stability.verdict === "marginal" || Math.abs(gain(a)) < 0.2, hint: "La marge de gain dit de combien vous pouvez encore augmenter le gain, en dB.", solution: { kp: 8 },
        lesson: "Le gain critique est $K_{u} = 8$. Au-delà, la boucle diverge.",
      },
      {
        title: "Mesurer la période", text: "Au gain critique, quelle est la période des oscillations ?", set: { kp: 8 },
        question: { label: "Période Tu", unit: "s", answer: (2 * Math.PI) / Math.sqrt(3), tolerance: 0.05, traps: [{ value: Math.PI / Math.sqrt(3), message: "C'est une demi-période. Mesurez l'écart entre deux sommets successifs." }, { value: Math.sqrt(3), message: "C'est la pulsation. La période vaut 2π/ω." }] }, hint: "Mesurez l'écart entre deux sommets.",
        lesson: "La pulsation est celle où la phase de $L$ vaut $−180°$ : $ω = √{3}$ rad/s, donc $T_{u} = 2π/√{3} = 3,63$ s.",
      },
      {
        title: "Prendre des marges", text: "Une boucle à la limite est inutilisable. Choisissez un gain qui laisse des marges confortables, sans trop perdre en précision.",
        goal: "Marge de gain ≥ 6 dB, marge de phase ≥ 45°, erreur ≤ 30 %", check: (a) => stable(a) && gain(a) >= 6 && phase(a) >= 45 && 1 - (a.metrics.finalValue ?? 0) <= 0.3, hint: "L'erreur vaut $1/(1 + K_{p})$ : il faut $K_{p} ≥ 2,34$.", solution: { kp: 2.5 },
        lesson: "Précision et stabilité s'opposent : c'est le dilemme de tout asservissement réglé par un gain seul.",
      },
      {
        title: "Appliquer Ziegler et Nichols", text: "Cette méthode déduit un PID du gain et de la période critiques : $K_{p} = 0,6·K_{u}$, $K_{i} = 2K_{p}/T_{u}$ et $K_{d} = K_{p}·T_{u}/8$. Entrez ce réglage.",
        goal: "Réglage de Ziegler et Nichols, à 3 % près", check: ({ scenario: { pid } }) => pid !== null && near(pid.kp, 4.8, 0.03) && near(pid.ki, 2.646, 0.03) && near(pid.kd, 2.177, 0.03), hint: "$K_{p} = 4,8$ ; $K_{i} = 9,6/3,63$ ; $K_{d} = 4,8 × 3,63/8$.", solution: { kp: 4.8, ki: 2.65, kd: 2.18 },
        lesson: "La boucle est précise et rapide, mais elle dépasse beaucoup. Ce réglage est un point de départ, pas un résultat.",
      },
      {
        title: "Affiner à la main", text: "Partez de ce réglage et calmez la réponse.",
        goal: "Erreur nulle et dépassement < 10 %, établissement < 6 s", check: (a) => precise(a) && over(a) < 10 && settle(a) < 6, hint: "Diminuez d'abord $K_{i}$, qui cause l'essentiel du dépassement.", solution: { kp: 3, ki: 1, kd: 2.5 },
        lesson: "Moins d'intégrale enlève du dépassement, plus de dérivée ajoute de l'amortissement. Le temps de réponse tranche entre les deux.",
      },
    ],
  },
  {
    id: "retard", title: "Vivre avec un retard", text: "Pourquoi un réseau ou un capteur lent déstabilise une boucle.", minutes: 10,
    start: { kind: "first", K: 2, tau: 1.5, loop: true, kp: 2, ki: 1.33, kd: 0 },
    steps: [
      {
        title: "Prévoir la limite", text: "Cette boucle n'a pas de retard. D'après sa marge de phase, proche de 90°, et sa pulsation de coupure de 2,67 rad/s, quel retard la rendrait instable ?", view: "bode",
        question: { label: "Retard admissible", unit: "s", answer: 0.589, tolerance: 0.04, traps: [{ value: 33.7, message: "Convertissez d'abord la marge de phase en radians." }] }, hint: "$T = M_{φ}/ω_{c}$, avec $M_{φ}$ en radians.",
        lesson: "Un retard laisse le gain intact mais enlève $ω·T$ radians de phase. C'est ce qui le rend si gênant.",
      },
      {
        title: "Vérifier la prévision", text: "Augmentez le retard pur jusqu'à voir la sortie diverger.", view: "time",
        goal: "Boucle instable à cause du retard", check: (a) => a.stability.verdict === "unstable" && a.scenario.plant.delay > 0 && a.scenario.plant.delay < 0.8 && near(a.scenario.pid?.kp ?? 0, 2, 0.01), hint: "La limite est vers 0,59 s.", solution: { delay: 0.65 },
        lesson: "La prévision fréquentielle est exacte : au-delà de 0,59 s, chaque correction arrive trop tard et amplifie l'écart.",
      },
      {
        title: "Régler malgré le retard", text: "Le retard est de 0,5 s et vous n'y pouvez rien. Réglez de nouveau le PI.", set: { delay: 0.5 },
        goal: "Erreur nulle, marge de phase ≥ 50°, distance à −1 ≥ 0,5, établissement < 4 s", check: (a) => precise(a) && a.scenario.plant.delay === 0.5 && phase(a) >= 50 && (a.margins.modulus?.value ?? 0) >= 0.5 && settle(a) < 4,
        hint: "Gardez $K_{p}/K_{i} = 1,5$ et divisez les deux gains par deux.", solution: { kp: 0.9, ki: 0.6 },
        lesson: "Avec un retard, il faut ralentir la boucle. Plus $ω_{c}·T$ est petit, plus elle est robuste.",
      },
    ],
  },
  {
    id: "moteur", title: "Tenir un cahier des charges", text: "Asservir la vitesse d'un moteur, comme en projet.", minutes: 15,
    start: { kind: "general", numText: "2", denText: "(0.5s+1)(0.05s+1)", loop: true, kp: 0.5, ki: 0, kd: 0 },
    steps: [
      {
        title: "La précision d'abord", text: "Le moteur a une constante de temps mécanique de 0,5 s et une constante électrique de 0,05 s. La vitesse doit atteindre exactement la consigne.",
        goal: "Erreur statique nulle", check: precise, hint: "Quelle action annule l'erreur statique ?", solution: { kp: 0.5, ki: 1 },
        lesson: "L'action intégrale est presque toujours nécessaire pour réguler une vitesse, car la charge varie.",
      },
      {
        title: "Puis la rapidité", text: "Le moteur doit être établi à 5 % en moins de 0,4 s.",
        goal: "Erreur nulle et établissement < 0,4 s", check: (a) => precise(a) && settle(a) < 0.4, hint: "Compensez le pôle le plus lent : $K_{p}/K_{i} = 0,5$. Montez ensuite les deux gains ensemble.", solution: { kp: 2, ki: 4 },
        lesson: "Compenser le pôle dominant ne laisse que la constante électrique, bien plus rapide.",
      },
      {
        title: "Le cahier des charges complet", text: "Dernière étape : tenez toutes les spécifications à la fois.", set: { kp: 1, ki: 2 },
        goal: "Erreur nulle, établissement < 0,3 s, dépassement < 5 %, commande ≤ 3", check: (a) => precise(a) && settle(a) < 0.3 && over(a) < 5 && peakCommand(a) <= 3, hint: "Restez sur $K_{i} = 2K_{p}$ et cherchez $K_{p}$ entre 2 et 3.", solution: { kp: 2.4, ki: 4.8 },
        lesson: "La boucle est un second ordre avec $ζ = 1/√{0,8·K_{p}}$. Pour $K_{p} ≈ 2,4$, on retrouve l'amortissement optimal de 0,7.",
      },
    ],
  },
  {
    id: "pendule", title: "Tenir un pendule inversé", text: "Stabiliser un système naturellement instable.", minutes: 15,
    start: { kind: "general", numText: "20", denText: "s^2 - 19.62" },
    steps: [
      {
        title: "Regarder tomber le pendule", text: "Sans régulation, l'angle s'éloigne de la verticale. Quel est le pôle instable de $20/(s² − 19,62)$ ?",
        question: { label: "Pôle instable", unit: "rad/s", answer: Math.sqrt(19.62), tolerance: 0.02, traps: [{ value: 19.62, message: "C'est le carré du pôle." }] }, hint: "Résolvez $s² = 19,62$.",
        lesson: "L'écart est multiplié par $e$ toutes les $1/4,43 = 0,23$ s. Le régulateur doit réagir plus vite que cela.",
      },
      {
        title: "Essayer un gain seul", text: "Bouclez avec $K_{p}$, sans intégrale ni dérivée. Quel que soit le gain, la boucle ne devient jamais vraiment stable. Trouvez un gain où elle ne diverge plus.", set: { loop: true, kp: 0.5, ki: 0, kd: 0 },
        goal: "Limite de stabilité avec Kp seul", check: (a) => a.stability.verdict === "marginal" && a.scenario.pid?.kd === 0, hint: "L'équation caractéristique est $s² + 20K_{p} − 19,62 = 0$.", solution: { kp: 2 },
        lesson: "Un gain suffisant agit comme un ressort : le pendule oscille autour de la verticale, mais rien n'amortit son mouvement.",
      },
      {
        title: "Ajouter de l'amortissement", text: "Il manque un terme en $s$ dans l'équation caractéristique.",
        goal: "Boucle stable", check: stable, hint: "L'action dérivée apporte ce terme.", solution: { kp: 2, kd: 0.4, tf: 0.01 },
        lesson: "La dérivée réagit à la vitesse de chute. Elle joue le rôle d'un amortisseur : $s² + 20K_{d}·s + 20K_{p} − 19,62 = 0$.",
      },
      {
        title: "Revenir exactement à la consigne", text: "L'angle ne rejoint pas la consigne, car la gravité tire toujours dans le même sens. Corrigez cette erreur sans perdre la stabilité.",
        goal: "Erreur nulle, stable, dépassement < 40 %", check: (a) => precise(a) && over(a) < 40, hint: "Ajoutez un peu de $K_{i}$, puis montez $K_{p}$ et $K_{d}$.", solution: { kp: 8, ki: 5, kd: 1.2, tf: 0.01 },
        lesson: "Vous avez réglé un PID complet sur un système instable. Le dépassement restant est inévitable : une boucle qui contient un pôle instable dépasse toujours.",
      },
    ],
  },
];
