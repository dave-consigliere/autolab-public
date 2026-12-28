import type { Form } from "@/features/simulation-workspace/model/form";
import type { Step } from "@/shared/components/Steps";
import { formatNumber, formatPoly } from "@/shared/lib/engine";

export interface Quantity {
  key: string;
  label: string;
  unit?: string;
  value: number;
  min: number;
  max: number;
  step: number;
}

export type Values = Record<string, number>;

/** Un système réel : ses grandeurs physiques, sa mise en équation et sa fonction de transfert. */
export interface RealSystem {
  id: string;
  title: string;
  text: string;
  input: string;
  output: string;
  quantities: Quantity[];
  transfer: (v: Values) => { num: number[]; den: number[]; delay?: number };
  /** Des lois physiques à G(s), avec les valeurs choisies. */
  steps: (v: Values) => Step[];
  /** Ce qu'il est intéressant d'essayer. */
  tries: string[];
}

const n = (v: number) => formatNumber(v, 4);
const q = (key: string, label: string, unit: string | undefined, value: number, min: number, max: number, step: number): Quantity =>
  ({ key, label, unit, value, min, max, step });
const G = 9.81;

const list: RealSystem[] = [
  {
    id: "circuit-rc", title: "Circuit RC", text: "Un condensateur se charge à travers une résistance. Le premier ordre par excellence.",
    input: "tension d’entrée e(t), en V", output: "tension du condensateur u(t), en V",
    quantities: [q("R", "Résistance R", "kΩ", 10, 1, 100, 1), q("C", "Capacité C", "µF", 100, 1, 500, 1)],
    transfer: ({ R, C }) => ({ num: [1], den: [R * C * 1e-3, 1] }),
    steps: ({ R, C }) => [
      { text: "Loi des mailles, avec le courant du condensateur $i = C·{du|dt}$ :", math: ["e(t) = R·C·{du|dt} + u(t)"] },
      { text: "Avec des conditions initiales nulles, dériver revient à multiplier par $s$ :", math: ["G(s) = {U(s)|E(s)} = {1|R·C·s + 1}"] },
      { text: "On reconnaît un premier ordre de gain 1. Sa constante de temps est :", math: [`τ = R·C = ${n(R)}·10^{3} × ${n(C)}·10^{−6} = ${n(R * C * 1e-3)}\u202fs`] },
    ],
    tries: ["Doublez R, puis C : l’effet est le même, car seul le produit R·C compte.", "Mesurez l’instant où la sortie atteint 63 % : c’est τ."],
  },
  {
    id: "circuit-rlc", title: "Circuit RLC série", text: "Une bobine et un condensateur échangent de l’énergie, la résistance la dissipe.",
    input: "tension d’entrée e(t), en V", output: "tension du condensateur u(t), en V",
    quantities: [q("R", "Résistance R", "Ω", 20, 1, 200, 1), q("L", "Inductance L", "mH", 100, 10, 500, 10), q("C", "Capacité C", "µF", 100, 10, 500, 10)],
    transfer: ({ R, L, C }) => ({ num: [1], den: [L * C * 1e-9, R * C * 1e-6, 1] }),
    steps: ({ R, L, C }) => {
      const wn = 1 / Math.sqrt(L * C * 1e-9);
      return [
        { text: "Loi des mailles, avec $i = C·{du|dt}$ :", math: ["e = L·{di|dt} + R·i + u"] },
        { text: "Dans le domaine de Laplace :", math: ["G(s) = {1|L·C·s² + R·C·s + 1}"] },
        {
          text: "On compare à la forme du second ordre $1/(s²/ω_{n}² + 2ζs/ω_{n} + 1)$ :",
          math: [`ω_{n} = {1|√{L·C}} = ${n(wn)}\u202frad/s`, `ζ = {R|2}·√{{C|L}} = ${n((R * C * 1e-6 * wn) / 2)}`],
        },
      ];
    },
    tries: ["Baissez R : l’amortissement diminue et les oscillations apparaissent.", "Cherchez la résistance critique, où ζ = 1 : le dépassement disparaît."],
  },
  {
    id: "moteur-vitesse", title: "Moteur à courant continu, vitesse", text: "Deux équations couplées, l’une électrique, l’autre mécanique.",
    input: "tension d’induit u(t), en V", output: "vitesse de rotation Ω(t), en rad/s",
    quantities: [
      q("R", "Résistance d’induit R", "Ω", 1, 0.1, 10, 0.1), q("L", "Inductance L", "mH", 10, 1, 500, 1),
      q("K", "Constante de couple K", "N·m/A", 0.1, 0.01, 0.5, 0.01), q("J", "Inertie J", "g·m²", 2, 0.1, 50, 0.1), q("f", "Frottement f", "mN·m·s", 1, 0, 50, 0.5),
    ],
    transfer: ({ R, L, K, J, f }) => motor(R, L * 1e-3, K, J * 1e-3, f * 1e-3),
    steps: ({ R, L, K, J, f }) => motorSteps(motor(R, L * 1e-3, K, J * 1e-3, f * 1e-3)),
    tries: ["Augmentez l’inertie J : le moteur met plus de temps à démarrer, mais sa vitesse finale ne change pas.", "Annulez l’inductance ou presque : le système se comporte comme un premier ordre."],
  },
  {
    id: "moteur-position", title: "Moteur à courant continu, position", text: "La position est l’intégrale de la vitesse : le système devient intégrateur.",
    input: "tension d’induit u(t), en V", output: "angle de l’arbre θ(t), en rad",
    quantities: [
      q("R", "Résistance d’induit R", "Ω", 1, 0.1, 10, 0.1), q("L", "Inductance L", "mH", 10, 1, 500, 1),
      q("K", "Constante de couple K", "N·m/A", 0.1, 0.01, 0.5, 0.01), q("J", "Inertie J", "g·m²", 2, 0.1, 50, 0.1), q("f", "Frottement f", "mN·m·s", 1, 0, 50, 0.5),
    ],
    transfer: ({ R, L, K, J, f }) => {
      const m = motor(R, L * 1e-3, K, J * 1e-3, f * 1e-3);
      return { num: m.num, den: [...m.den, 0] };
    },
    steps: ({ R, L, K, J, f }) => {
      const m = motor(R, L * 1e-3, K, J * 1e-3, f * 1e-3);
      return [
        ...motorSteps(m),
        { text: "L’angle est l’intégrale de la vitesse, $Θ(s) = Ω(s)/s$ :", math: [`{Θ(s)|U(s)} = {${formatPoly(m.num)}|${formatPoly([...m.den, 0])}}`] },
      ];
    },
    tries: ["Sous tension constante, l’angle augmente sans fin : la sortie ne se stabilise jamais.", "Dans le laboratoire, bouclez avec un gain seul : l’erreur statique est nulle sans action intégrale."],
  },
  {
    id: "cuve", title: "Niveau d’une cuve", text: "Une cuve se remplit par le haut et se vide par le bas.",
    input: "variation du débit d’entrée q(t), en L/s", output: "variation du niveau h(t), en m",
    quantities: [q("S", "Section S", "m²", 0.5, 0.05, 5, 0.05), q("H", "Niveau de repos H", "m", 1, 0.1, 5, 0.1), q("Q", "Débit de repos Q", "L/s", 5, 0.5, 50, 0.5)],
    transfer: ({ S, H, Q }) => ({ num: [(2 * H) / Q], den: [(S * 2 * H) / (Q * 1e-3), 1] }),
    steps: ({ S, H, Q }) => [
      { text: "Le volume varie selon la différence des débits :", math: ["S·{dh|dt} = q_{e} − q_{s}"] },
      { text: "Le débit de sortie suit la loi de Torricelli, qui n’est pas linéaire. On la linéarise autour du repos $(H, Q)$ :", math: ["q_{s} = k·√{h}", "q_{s} ≈ {Q|2H}·h"] },
      {
        text: "Autour du repos, la cuve est donc un premier ordre :",
        math: ["{H(s)|Q_{e}(s)} = {2H/Q|{2·S·H|Q}·s + 1}", `gain = {2H|Q} = ${n((2 * H) / Q)}\u202fm/(L/s)`, `τ = {2·S·H|Q} = ${n((S * 2 * H) / (Q * 1e-3))}\u202fs`],
      },
    ],
    tries: ["Augmentez la section : la cuve réagit plus lentement, mais le niveau final est le même.", "Changez le niveau de repos : le gain et la constante de temps changent. Le modèle n’est valable qu’autour de ce point."],
  },
  {
    id: "four", title: "Four électrique", text: "La chaleur met du temps à atteindre le capteur : il y a un retard pur.",
    input: "puissance de chauffe p(t), en kW", output: "échauffement θ(t), en °C",
    quantities: [q("Rth", "Résistance thermique R", "°C/kW", 80, 10, 300, 5), q("C", "Capacité thermique C", "kJ/°C", 5, 0.5, 50, 0.5), q("L", "Retard du capteur L", "s", 40, 0, 300, 5)],
    transfer: ({ Rth, C, L }) => ({ num: [Rth], den: [Rth * C, 1], delay: L }),
    steps: ({ Rth, C, L }) => [
      { text: "La puissance reçue chauffe le four ou s’échappe par les parois :", math: ["p(t) = C·{dθ|dt} + {θ|R}"] },
      { text: "Sans le capteur, c’est un premier ordre de gain R et de constante de temps :", math: [`τ = R·C = ${n(Rth)} × ${n(C)} = ${n(Rth * C)}\u202fs`] },
      { text: "Le capteur mesure la température avec un retard L, qui se traduit par une exponentielle :", math: [`G(s) = {${n(Rth)}|${n(Rth * C)} s + 1}·e^{−${n(L)} s}`] },
    ],
    tries: ["Le rapport L/τ dit si le four est facile à réguler. Au-dessus de 0,5, un PID devient difficile à régler.", "Dans le laboratoire, bouclez et augmentez Kp : le retard finit par déstabiliser la boucle."],
  },
  {
    id: "suspension", title: "Masse, ressort et amortisseur", text: "Le modèle d’une suspension, d’un capteur sismique ou d’un pont.",
    input: "force appliquée F(t), en N", output: "déplacement x(t), en m",
    quantities: [q("m", "Masse m", "kg", 2, 0.1, 50, 0.1), q("c", "Amortissement c", "N·s/m", 4, 0, 100, 0.5), q("k", "Raideur k", "N/m", 50, 1, 500, 1)],
    transfer: ({ m, c, k }) => ({ num: [1], den: [m, c, k] }),
    steps: ({ m, c, k }) => [
      { text: "Deuxième loi de Newton appliquée à la masse :", math: ["m·{d²x|dt²} = F − c·{dx|dt} − k·x"] },
      { text: "Dans le domaine de Laplace :", math: ["G(s) = {X(s)|F(s)} = {1|m·s² + c·s + k}"] },
      {
        text: "On en tire les paramètres du second ordre :",
        math: [`K = {1|k} = ${n(1 / k)}\u202fm/N`, `ω_{n} = √{{k|m}} = ${n(Math.sqrt(k / m))}\u202frad/s`, `ζ = {c|2·√{k·m}} = ${n(c / (2 * Math.sqrt(k * m)))}`],
      },
    ],
    tries: ["Retirez l’amortisseur : la masse oscille sans jamais s’arrêter.", "Doublez la masse : le mouvement ralentit et l’amortissement ζ diminue aussi."],
  },
  {
    id: "pendule", title: "Pendule inversé", text: "Un balai en équilibre sur la main. Sans régulation, il tombe.",
    input: "couple au pivot C(t), en N·m", output: "angle θ(t) avec la verticale, en rad",
    quantities: [q("m", "Masse m", "kg", 0.2, 0.05, 5, 0.05), q("l", "Longueur l", "m", 0.5, 0.1, 2, 0.05)],
    transfer: ({ m, l }) => ({ num: [1 / (m * l * l)], den: [1, 0, -G / l] }),
    steps: ({ l }) => [
      { text: "Équilibre des moments autour du pivot, la masse étant au bout de la tige :", math: ["m·l²·{d²θ|dt²} = m·g·l·sin(θ) + C"] },
      { text: "Près de la verticale, $sin(θ) ≈ θ$ :", math: ["G(s) = {Θ(s)|C(s)} = {1/(m·l²)|s² − g/l}"] },
      { text: "Le dénominateur s’annule en deux pôles réels opposés. L’un est positif, donc le système est instable :", math: [`p = ±√{{g|l}} = ±${n(Math.sqrt(G / l))}\u202frad/s`] },
    ],
    tries: ["Raccourcissez la tige : le pôle instable s’éloigne et la chute est plus rapide. Un balai long est plus facile à tenir.", "Le TP « Tenir un pendule inversé » montre comment le stabiliser."],
  },
];

function motor(R: number, L: number, K: number, J: number, f: number) {
  return { num: [K], den: [L * J, R * J + L * f, R * f + K * K] };
}
const motorSteps = ({ num, den }: { num: number[]; den: number[] }): Step[] => [
  { text: "Équation électrique, où $K·Ω$ est la force contre-électromotrice :", math: ["u = R·i + L·{di|dt} + K·Ω"] },
  { text: "Équation mécanique, où $K·i$ est le couple moteur :", math: ["J·{dΩ|dt} = K·i − f·Ω"] },
  { text: "On élimine le courant $i$ :", math: ["{Ω(s)|U(s)} = {K|(L·s + R)(J·s + f) + K²}"] },
  { text: "Avec vos valeurs :", math: [`{Ω(s)|U(s)} = {${formatPoly(num)}|${formatPoly(den)}}`, `gain statique = ${n(num[0] / den[2])}\u202f(rad/s)/V`] },
];

export const SYSTEMS = list;

export const defaults = (s: RealSystem): Values => Object.fromEntries(s.quantities.map((x) => [x.key, x.value]));

/** Réglage du laboratoire équivalent au système. */
export function systemForm(s: RealSystem, v: Values): Partial<Form> {
  const { num, den, delay = 0 } = s.transfer(v);
  const text = (p: number[]) => p.map((c) => String(Number(c.toPrecision(6)))).join(", ");
  return { kind: "general", numText: text(num), denText: text(den), delay };
}
