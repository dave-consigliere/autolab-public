import type { Form } from "@/features/simulation-workspace/model/form";
import type { View } from "@/features/simulation-workspace/model/presets";
import type { Step } from "@/shared/components/Steps";
import { formatNumber } from "@/shared/lib/engine";

export interface NumberField {
  label: string;
  unit?: string;
  answer: number;
  /** Écart relatif accepté. */
  tolerance: number;
  /** Erreurs classiques : la valeur qu'elles donnent, et ce qu'il faut revoir. */
  traps?: { value: number; message: string }[];
}

export interface ChoiceField {
  label: string;
  choices: string[];
  /** Rang de la bonne réponse. */
  answer: number;
}

export type AnswerField = NumberField | ChoiceField;

export interface Problem {
  /** Énoncé ; les formules sont entre `$`. */
  text: string;
  math?: string[];
  fields: AnswerField[];
  hint: string;
  solution: Step[];
  /** Réglage du laboratoire qui permet de vérifier le résultat. */
  lab: { form: Partial<Form>; view: View };
  /** Trace la réponse indicielle dans l'énoncé. */
  curve?: boolean;
}

export interface Exercise {
  id: string;
  title: string;
  theme: "Réponse temporelle" | "Stabilité" | "Fréquentiel" | "Réglage" | "Non linéaire";
  text: string;
  make: (r: Random) => Problem;
}

export interface Random {
  pick: <T>(items: readonly T[]) => T;
}

/** Tirage reproductible : le même numéro donne le même énoncé à toute la classe. */
export function random(id: string, number: number): Random {
  let state = number * 2654435761;
  for (const c of id) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { pick: (items) => items[Math.floor(next() * items.length)] };
}

const n = (v: number) => formatNumber(v, 3);
const DEG = 180 / Math.PI;
const overshoot = (z: number) => 100 * Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z));

export const EXERCISES: Exercise[] = [
  {
    id: "premier-ordre", title: "Valeur finale et temps de réponse", theme: "Réponse temporelle", text: "Prévoir la réponse d’un premier ordre sans la tracer.",
    make: ({ pick }) => {
      const K = pick([0.5, 1.5, 2, 3, 4, 5]);
      const tau = pick([0.2, 0.5, 0.8, 1.5, 2, 4]);
      const E = pick([2, 3, 4, 5]);
      return {
        text: `On applique un échelon d’amplitude ${n(E)} à l’entrée du système :`, math: [`G(s) = {${n(K)}|${n(tau)} s + 1}`],
        fields: [
          { label: "Valeur finale de la sortie", answer: K * E, tolerance: 0.02, traps: [{ value: K, message: "C’est le gain statique. Il faut encore le multiplier par l’amplitude de l’échelon." }] },
          {
            label: "Temps de réponse à 5 %", unit: "s", answer: 3 * tau, tolerance: 0.03,
            traps: [{ value: tau, message: "C’est la constante de temps : la sortie n’est alors qu’à 63 %." }, { value: 5 * tau, message: "À 5τ, l’écart n’est plus que de 1 %. Pour 5 %, 3τ suffisent." }],
          },
        ],
        hint: "Le gain statique est $G(0)$. L’écart à la valeur finale décroît comme $e^{−t/τ}$.",
        solution: [
          { text: "La valeur finale est le gain statique multiplié par l’amplitude :", math: [`y(∞) = G(0) × ${n(E)} = ${n(K)} × ${n(E)} = ${n(K * E)}`] },
          { text: "Il reste 5 % d’écart quand $e^{−t/τ} = 0,05$, donc $t = τ·ln(20) ≈ 3τ$ :", math: [`t_{r} = 3 × ${n(tau)} = ${n(3 * tau)}\u202fs`] },
        ],
        lab: { form: { kind: "first", K, tau }, view: "time" },
      };
    },
  },
  {
    id: "lire-premier-ordre", title: "Identifier un premier ordre", theme: "Réponse temporelle", text: "Retrouver K et τ sur une courbe.",
    make: ({ pick }) => {
      const K = pick([0.8, 1.6, 2, 2.5, 3.2, 4]);
      const tau = pick([0.5, 0.8, 1, 1.5, 2, 3]);
      return {
        text: "Voici la réponse d’un premier ordre à un échelon unité. Promenez le curseur sur la courbe pour lire ses valeurs.", curve: true,
        fields: [
          { label: "Gain statique K", answer: K, tolerance: 0.04 },
          { label: "Constante de temps τ", unit: "s", answer: tau, tolerance: 0.1, traps: [{ value: 3 * tau, message: "C’est le temps de réponse à 5 %. La constante de temps se lit à 63 %." }] },
        ],
        hint: "À l’instant $t = τ$, la sortie a parcouru 63 % de son chemin.",
        solution: [
          { text: "L’entrée est un échelon unité, donc la valeur finale est directement le gain :", math: [`K = y(∞) = ${n(K)}`] },
          { text: "On cherche l’instant où la courbe atteint 63 % de cette valeur :", math: [`0,63 × ${n(K)} = ${n(0.63 * K)}`, `τ = ${n(tau)}\u202fs`] },
        ],
        lab: { form: { kind: "first", K, tau }, view: "time" },
      };
    },
  },
  {
    id: "forme-second-ordre", title: "Reconnaître un second ordre", theme: "Réponse temporelle", text: "Tirer le gain, la pulsation et l’amortissement d’une fonction de transfert.",
    make: ({ pick }) => {
      const wn = pick([2, 3, 4, 5, 8, 10]);
      const zeta = pick([0.2, 0.3, 0.4, 0.5, 0.6, 0.8]);
      const K = pick([0.5, 2, 3, 4]);
      const [b, c] = [2 * zeta * wn, wn * wn];
      return {
        text: "Donnez les paramètres canoniques du système :", math: [`G(s) = {${n(K * c)}|s² + ${n(b)} s + ${n(c)}}`],
        fields: [
          { label: "Gain statique K", answer: K, tolerance: 0.02, traps: [{ value: K * c, message: "Le gain statique est G(0) : divisez par le terme constant du dénominateur." }] },
          { label: "Pulsation propre ωn", unit: "rad/s", answer: wn, tolerance: 0.02, traps: [{ value: c, message: "Le terme constant est le carré de ωn." }] },
          { label: "Amortissement ζ", answer: zeta, tolerance: 0.03, traps: [{ value: 2 * zeta, message: "Le terme en s vaut 2ζωn : il manque une division par 2." }] },
        ],
        hint: "Comparez avec $K·ω_{n}²/(s² + 2ζω_{n}·s + ω_{n}²)$.",
        solution: [
          { text: "Le terme constant du dénominateur donne la pulsation propre :", math: [`ω_{n} = √{${n(c)}} = ${n(wn)}\u202frad/s`] },
          { text: "Le terme en $s$ donne l’amortissement :", math: [`ζ = {${n(b)}|2 × ${n(wn)}} = ${n(zeta)}`] },
          { text: "Le gain statique est $G(0)$ :", math: [`K = {${n(K * c)}|${n(c)}} = ${n(K)}`] },
        ],
        lab: { form: { kind: "second", K, zeta, wn }, view: "time" },
      };
    },
  },
  {
    id: "depassement", title: "Prévoir un dépassement", theme: "Réponse temporelle", text: "Dépassement et temps de pic d’un second ordre.",
    make: ({ pick }) => {
      const zeta = pick([0.2, 0.3, 0.4, 0.5, 0.6]);
      const wn = pick([2, 4, 5, 8, 10]);
      const wd = wn * Math.sqrt(1 - zeta * zeta);
      return {
        text: `Un second ordre a un amortissement $ζ = ${n(zeta)}$ et une pulsation propre $ω_{n} = ${n(wn)}$ rad/s. On lui applique un échelon.`,
        fields: [
          { label: "Premier dépassement", unit: "%", answer: overshoot(zeta), tolerance: 0.04, traps: [{ value: overshoot(zeta) / 100, message: "Le calcul est bon, mais la réponse est attendue en %." }] },
          { label: "Instant du premier pic", unit: "s", answer: Math.PI / wd, tolerance: 0.015, traps: [
            { value: Math.PI / wn, message: "Les oscillations se font à la pulsation amortie ωd, plus lente que ωn." },
            { value: (2 * Math.PI) / wd, message: "C’est une période entière. Le premier pic arrive au bout d’une demi-période." },
          ] },
        ],
        hint: "Le dépassement ne dépend que de $ζ$. Le pic arrive au bout d’une demi-période de la pulsation amortie $ω_{d} = ω_{n}·√{1 − ζ²}$.",
        solution: [
          { text: "Dépassement :", math: [`D = 100·e^{−π·ζ/√{1 − ζ²}} = 100·e^{−${n((Math.PI * zeta) / Math.sqrt(1 - zeta * zeta))}} = ${n(overshoot(zeta))}\u202f%`] },
          { text: "Pulsation amortie, puis demi-période :", math: [`ω_{d} = ${n(wn)} × √{1 − ${n(zeta)}²} = ${n(wd)}\u202frad/s`, `t_{pic} = {π|ω_{d}} = ${n(Math.PI / wd)}\u202fs`] },
        ],
        lab: { form: { kind: "second", K: 1, zeta, wn }, view: "time" },
      };
    },
  },
  {
    id: "lire-second-ordre", title: "Identifier un second ordre", theme: "Réponse temporelle", text: "Du dépassement lu sur la courbe à l’amortissement et à la pulsation.",
    make: ({ pick }) => {
      const zeta = pick([0.2, 0.25, 0.3, 0.4, 0.5]);
      const wn = pick([1, 2, 3, 4, 5]);
      const K = pick([1, 2, 3]);
      const D = overshoot(zeta) / 100;
      const tp = Math.PI / (wn * Math.sqrt(1 - zeta * zeta));
      return {
        text: "Voici la réponse d’un second ordre à un échelon unité. Lisez le premier pic, puis remontez aux paramètres.", curve: true,
        fields: [
          { label: "Amortissement ζ", answer: zeta, tolerance: 0.1 },
          { label: "Pulsation propre ωn", unit: "rad/s", answer: wn, tolerance: 0.1, traps: [{ value: (2 * Math.PI) / (tp * Math.sqrt(1 - zeta * zeta)), message: "Le premier pic arrive au bout d’une demi-période, pas d’une période." }] },
        ],
        hint: "Avec le dépassement $D$ entre 0 et 1 : $ζ = −ln(D)/√{π² + ln²(D)}$.",
        solution: [
          { text: "Lecture du pic et de la valeur finale :", math: [`D = {${n(K * (1 + D))} − ${n(K)}|${n(K)}} = ${n(D)}`, `t_{pic} = ${n(tp)}\u202fs`] },
          { text: "On inverse la formule du dépassement :", math: [`ζ = {−ln(D)|√{π² + ln²(D)}} = ${n(zeta)}`] },
          { text: "Puis celle du temps de pic :", math: [`ω_{n} = {π|t_{pic}·√{1 − ζ²}} = ${n(wn)}\u202frad/s`] },
        ],
        lab: { form: { kind: "second", K, zeta, wn }, view: "time" },
      };
    },
  },
  {
    id: "poles", title: "Stable ou instable ?", theme: "Stabilité", text: "Juger un système d’après ses pôles.",
    make: ({ pick }) => {
      const a = pick([1, 2, 3]);
      const b = pick([4, 5, 6]);
      const den = pick([
        { shown: `(s + ${a})(s + ${b})`, text: `(s+${a})(s+${b})`, verdict: 0, poles: `−${a} et −${b}`, why: "Tous les pôles ont une partie réelle négative." },
        { shown: `(s − ${a})(s + ${b})`, text: `(s-${a})(s+${b})`, verdict: 2, poles: `${a} et −${b}`, why: "Un seul pôle à partie réelle positive suffit à rendre le système instable." },
        { shown: `s(s + ${b})`, text: `s(s+${b})`, verdict: 1, poles: `0 et −${b}`, why: "Le pôle en 0 est sur l’axe imaginaire : la sortie monte sans fin sous un échelon." },
        { shown: `s² + ${b * b}`, text: `s^2+${b * b}`, verdict: 1, poles: `±${b}j`, why: "Les pôles sont sur l’axe imaginaire : la sortie oscille sans s’amortir." },
        { shown: `s² − ${2 * a} s + ${b * b}`, text: `s^2-${2 * a}s+${b * b}`, verdict: 2, poles: `${a} ± ${n(Math.sqrt(b * b - a * a))}j`, why: "La partie réelle est positive : les oscillations s’amplifient." },
        { shown: `s² + ${2 * a} s + ${b * b}`, text: `s^2+${2 * a}s+${b * b}`, verdict: 0, poles: `−${a} ± ${n(Math.sqrt(b * b - a * a))}j`, why: "La partie réelle est négative : les oscillations s’amortissent." },
      ]);
      return {
        text: "Que peut-on dire de ce système ?", math: [`G(s) = {${b}|${den.shown}}`],
        fields: [{ label: "Verdict", choices: ["Stable", "À la limite de stabilité", "Instable"], answer: den.verdict }],
        hint: "Cherchez les racines du dénominateur, et regardez seulement le signe de leur partie réelle.",
        solution: [{ text: "Racines du dénominateur :", math: [`p = ${den.poles}`] }, { text: den.why }],
        lab: { form: { kind: "general", numText: String(b), denText: den.text }, view: "evans" },
      };
    },
  },
  {
    id: "routh", title: "Gain limite par Routh", theme: "Stabilité", text: "Trouver le gain à partir duquel une boucle diverge.",
    make: ({ pick }) => {
      const a = pick([2, 3, 4, 5, 6]);
      const b = pick([2, 3, 5, 8, 10]);
      return {
        text: "Ce système est bouclé avec un retour unitaire et un gain $K$ positif :", math: [`G(s) = {K|s(s² + ${a} s + ${b})}`],
        fields: [
          { label: "Gain limite de stabilité", answer: a * b, tolerance: 0.02, traps: [{ value: b, message: "Vérifiez la ligne s¹ du tableau : son premier terme est (a·b − K)/a." }] },
          { label: "Pulsation d’oscillation à la limite", unit: "rad/s", answer: Math.sqrt(b), tolerance: 0.03, traps: [{ value: b, message: "C’est le carré de la pulsation." }] },
        ],
        hint: "Écrivez l’équation caractéristique $1 + G(s) = 0$, puis la première colonne du tableau de Routh.",
        solution: [
          { text: "Équation caractéristique de la boucle fermée :", math: [`s³ + ${a} s² + ${b} s + K = 0`] },
          { text: "Première colonne du tableau de Routh :", math: ["s³ : 1", `s² : ${a}`, `s¹ : {${a} × ${b} − K|${a}}`, "s⁰ : K"] },
          { text: "Tous les termes doivent être positifs :", math: [`0 < K < ${a * b}`] },
          { text: "À la limite, la ligne $s²$ donne les pôles imaginaires :", math: [`${a} s² + ${a * b} = 0`, `ω = √{${b}} = ${n(Math.sqrt(b))}\u202frad/s`] },
        ],
        lab: { form: { kind: "general", numText: String(a * b), denText: `s(s^2+${a}s+${b})`, loop: true, kp: 1, ki: 0, kd: 0 }, view: "time" },
      };
    },
  },
  {
    id: "marge-phase", title: "Marge de phase", theme: "Fréquentiel", text: "De la pulsation de coupure à la marge de phase.",
    make: ({ pick }) => {
      const K = pick([1, 2, 4, 5, 8]);
      const tau = pick([0.1, 0.2, 0.25, 0.5, 1]);
      const w = Math.sqrt((-1 + Math.sqrt(1 + 4 * K * K * tau * tau)) / 2) / tau;
      const lag = Math.atan(w * tau) * DEG;
      return {
        text: "Voici la fonction de transfert en boucle ouverte :", math: [`L(s) = {${n(K)}|s(${n(tau)} s + 1)}`],
        fields: [
          { label: "Pulsation où le gain vaut 0 dB", unit: "rad/s", answer: w, tolerance: 0.03, traps: K * tau > 0.3 ? [{ value: K, message: "Vous avez négligé le terme (τs + 1), qui compte à cette pulsation." }] : [] },
          { label: "Marge de phase", unit: "°", answer: 90 - lag, tolerance: 0.03, traps: [
            { value: -90 - lag, message: "C’est la phase de L. La marge est son écart avec −180°." },
            { value: 180 - lag, message: "N’oubliez pas les −90° apportés par l’intégrateur." },
          ] },
        ],
        hint: "Résolvez $|L(jω)| = 1$ en posant $x = ω²$. La marge est $M_{φ} = 180° + arg L(jω_{c})$.",
        solution: [
          { text: "Le gain vaut 1 quand :", math: [`ω·√{1 + (${n(tau)} ω)²} = ${n(K)}`] },
          { text: "En posant $x = ω²$, on résout une équation du second degré :", math: [`${n(tau * tau)} x² + x − ${n(K * K)} = 0`, `ω_{c} = √{x} = ${n(w)}\u202frad/s`] },
          { text: "Phase à cette pulsation, puis marge :", math: [`arg L = −90° − arctan(${n(tau)} × ${n(w)}) = ${n(-90 - lag)}°`, `M_{φ} = 180° − ${n(90 + lag)}° = ${n(90 - lag)}°`] },
        ],
        lab: { form: { kind: "integrator", K, tau, loop: true, kp: 1, ki: 0, kd: 0 }, view: "bode" },
      };
    },
  },
  {
    id: "marge-gain", title: "Marge de gain", theme: "Fréquentiel", text: "Jusqu’où peut-on augmenter le gain ?",
    make: ({ pick }) => {
      const K = pick([1, 1.5, 2, 3, 4, 5]);
      const tau = pick([0.5, 1, 2]);
      const w = Math.sqrt(3) / tau;
      return {
        text: "Voici la fonction de transfert en boucle ouverte :", math: [`L(s) = {${n(K)}|(${tau === 1 ? "" : `${n(tau)} `}s + 1)³}`],
        fields: [
          { label: "Pulsation où la phase vaut −180°", unit: "rad/s", answer: w, tolerance: 0.03 },
          { label: "Marge de gain", unit: "dB", answer: 20 * Math.log10(8 / K), tolerance: 0.04, traps: [
            { value: 8 / K, message: "C’est le facteur par lequel on peut multiplier le gain. Il reste à le convertir en dB." },
            { value: 20 * Math.log10(K / 8), message: "C’est le gain de L en dB. La marge est son opposé." },
          ] },
        ],
        hint: "Chacun des trois pôles apporte $−60°$ quand la phase totale vaut $−180°$.",
        solution: [
          { text: "Chaque facteur apporte un tiers de la phase :", math: [`arctan(${n(tau)} ω) = 60°`, `ω_{π} = {√{3}|${n(tau)}} = ${n(w)}\u202frad/s`] },
          { text: "À cette pulsation, chaque facteur a pour module $√{1 + 3} = 2$ :", math: [`|L(jω_{π})| = {${n(K)}|2³} = ${n(K / 8)}`] },
          { text: "La marge de gain est ce qui manque pour atteindre 1 :", math: [`M_{G} = −20·log(${n(K / 8)}) = ${n(20 * Math.log10(8 / K))}\u202fdB`] },
        ],
        lab: { form: { kind: "general", numText: String(K), denText: `(${tau}s+1)^3`, loop: true, kp: 1, ki: 0, kd: 0 }, view: "bode" },
      };
    },
  },
  {
    id: "marge-retard", title: "Retard admissible", theme: "Fréquentiel", text: "Combien de retard une boucle supporte-t-elle ?",
    make: ({ pick }) => {
      const w = pick([0.5, 2, 4, 5, 8, 10]);
      const limit = Math.PI / 2 / w;
      return {
        text: "La boucle ouverte ci-dessous est un intégrateur. Un réseau ajoute un retard pur entre la mesure et le régulateur.", math: [`L(s) = {${n(w)}|s}`],
        fields: [
          { label: "Marge de phase sans retard", unit: "°", answer: 90, tolerance: 0.02 },
          { label: "Retard qui rend la boucle instable", unit: "s", answer: limit, tolerance: 0.03, traps: [
            { value: 90 / w, message: "Convertissez d’abord la marge de phase en radians." },
            { value: Math.PI / 2, message: "Il reste à diviser par la pulsation de coupure." },
          ] },
        ],
        hint: "Un retard $T$ enlève une phase de $ω·T$ radians, sans changer le gain.",
        solution: [
          { text: `Le gain vaut 1 à $ω_{c} = ${n(w)}$ rad/s, où la phase est de $−90°$ :`, math: ["M_{φ} = 180° − 90° = 90° = {π|2} rad"] },
          { text: "La boucle devient instable quand le retard a consommé toute la marge :", math: [`T = {M_{φ}|ω_{c}} = {${n(Math.PI / 2)}|${n(w)}} = ${n(limit)}\u202fs`] },
        ],
        lab: { form: { kind: "general", numText: String(w), denText: "s", loop: true, kp: 1, ki: 0, kd: 0, delay: Number(limit.toPrecision(3)) }, view: "time" },
      };
    },
  },
  {
    id: "erreur-statique", title: "Erreur statique", theme: "Réglage", text: "Pourquoi un gain seul ne suffit pas.",
    make: ({ pick }) => {
      const K = pick([0.5, 1, 2, 4, 5]);
      const tau = pick([0.5, 1, 2, 3]);
      const kp = pick([1.5, 2.5, 3, 4]);
      const target = pick([5, 10, 20]);
      const need = (100 / target - 1) / K;
      return {
        text: `Ce procédé est bouclé avec un régulateur proportionnel $K_{p} = ${n(kp)}$ et une consigne en échelon unité :`, math: [`G(s) = {${n(K)}|${n(tau)} s + 1}`],
        fields: [
          { label: "Erreur statique", unit: "%", answer: 100 / (1 + kp * K), tolerance: 0.03, traps: [
            { value: (100 * kp * K) / (1 + kp * K), message: "C’est la valeur finale de la sortie. L’erreur est ce qui manque pour atteindre 100 %." },
            { value: 1 / (1 + kp * K), message: "Le calcul est bon, mais la réponse est attendue en %." },
          ] },
          { label: `Kp nécessaire pour une erreur de ${target}\u202f%`, answer: need, tolerance: 0.03, traps: [{ value: (100 / target) / K, message: "Presque : l’erreur vaut 1/(1 + Kp·K), pas 1/(Kp·K)." }] },
        ],
        hint: "En régime permanent, $ε = 1/(1 + K_{p}·G(0))$.",
        solution: [
          { text: "Le gain de boucle en régime permanent est :", math: [`K_{p}·G(0) = ${n(kp)} × ${n(K)} = ${n(kp * K)}`] },
          { text: "D’où l’erreur statique :", math: [`ε = {1|1 + ${n(kp * K)}} = ${n(100 / (1 + kp * K))}\u202f%`] },
          { text: `Pour une erreur de ${target} %, il faut $1 + K_{p}·K = ${n(100 / target)}$ :`, math: [`K_{p} = {${n(100 / target)} − 1|${n(K)}} = ${n(need)}`] },
          { text: "Une action intégrale annulerait l’erreur sans demander un gain aussi élevé." },
        ],
        lab: { form: { kind: "first", K, tau, loop: true, kp, ki: 0, kd: 0 }, view: "time" },
      };
    },
  },
  {
    id: "regler-pi", title: "Régler un PI par compensation", theme: "Réglage", text: "Calculer Kp et Ki pour un temps de réponse voulu.",
    make: ({ pick }) => {
      const K = pick([0.5, 1, 2, 4]);
      const tau = pick([1, 2, 3, 5]);
      const ratio = pick([2, 3, 4, 5]);
      const T = Number(((3 * tau) / ratio).toPrecision(2));
      const ki = 3 / (K * T);
      const kp = ki * tau;
      return {
        text: `On veut un temps de réponse à 5 % de ${n(T)} s, sans erreur statique ni dépassement. Le régulateur est $C(s) = K_{p} + K_{i}/s$, et son zéro doit compenser le pôle du procédé :`,
        math: [`G(s) = {${n(K)}|${n(tau)} s + 1}`],
        fields: [
          { label: "Gain proportionnel Kp", answer: kp, tolerance: 0.03, traps: [{ value: tau / (K * T), message: "La constante de temps visée est T/3, car le temps de réponse à 5 % vaut 3 constantes de temps." }] },
          { label: "Gain intégral Ki", answer: ki, tolerance: 0.03, traps: [{ value: 1 / (K * T), message: "La constante de temps visée est T/3, car le temps de réponse à 5 % vaut 3 constantes de temps." }] },
        ],
        hint: "Écrivez $C(s) = K_{i}·(1 + {K_{p}|K_{i}}·s)/s$ : la compensation impose $K_{p}/K_{i} = τ$.",
        solution: [
          { text: "On met le régulateur en facteur, et on choisit le zéro sur le pôle du procédé :", math: [`{K_{p}|K_{i}} = τ = ${n(tau)}\u202fs`] },
          { text: "Après simplification, la boucle ouverte est un simple intégrateur :", math: ["L(s) = {K_{i}·K|s}"] },
          { text: "La boucle fermée est un premier ordre de constante de temps $1/(K_{i}·K)$, à fixer à un tiers du temps de réponse :", math: [`K_{i} = {3|K·T} = {3|${n(K)} × ${n(T)}} = ${n(ki)}`, `K_{p} = τ·K_{i} = ${n(kp)}`] },
        ],
        lab: { form: { kind: "first", K, tau, loop: true, kp: Number(kp.toPrecision(4)), ki: Number(ki.toPrecision(4)), kd: 0 }, view: "time" },
      };
    },
  },
  {
    id: "point-fonctionnement", title: "Linéariser une cuve", theme: "Non linéaire", text: "Du point de fonctionnement à la fonction de transfert.",
    make: ({ pick }) => {
      const S = pick([0.5, 1, 2, 4]);
      const a = pick([0.2, 0.4, 0.5, 0.8]);
      const h = pick([0.25, 0.64, 2.25, 4]);
      const q = Number((a * Math.sqrt(h)).toPrecision(6));
      const K = (2 * Math.sqrt(h)) / a;
      const tau = S * K;
      return {
        text: `Une cuve de section ${n(S)} m² reçoit un débit $q$ et se vide par le fond. Le débit d’équilibre est $q_{0} = ${n(q)}$ m³/s, et on étudie les petites variations du niveau $h$ :`, math: [`${n(S)}·ḣ = q − ${n(a)}·√{h}`],
        fields: [
          { label: "Niveau d’équilibre", unit: "m", answer: h, tolerance: 0.03, traps: [{ value: q / a, message: "C’est la racine du niveau : il reste à l’élever au carré." }] },
          { label: "Gain K autour de ce point", answer: K, tolerance: 0.03, traps: [
            { value: Math.sqrt(h) / a, message: "Il manque le facteur 2 de la dérivée : la pente de √h est 1/(2√h)." },
            { value: a / (2 * Math.sqrt(h)), message: "C’est la pente du débit de fuite. Le gain statique est son inverse." },
          ] },
          { label: "Constante de temps", unit: "s", answer: tau, tolerance: 0.03, traps: [{ value: tau / 2, message: "Il manque le facteur 2 de la dérivée : la pente de √h est 1/(2√h)." }] },
        ],
        hint: "À l’équilibre $ḣ = 0$. Ensuite, remplacez $√{h}$ par sa tangente, de pente $1/(2√{h_{0}})$.",
        solution: [
          { text: "À l’équilibre, ce qui entre est égal à ce qui sort :", math: [`√{h_{0}} = {${n(q)}|${n(a)}} = ${n(Math.sqrt(h))}`, `h_{0} = ${n(h)}\u202fm`] },
          { text: "Près de ce point, le débit de fuite suit sa tangente :", math: [`R = {${n(a)}|2√{h_{0}}} = ${n(1 / K)}`] },
          { text: "Les petites variations obéissent à un premier ordre :", math: [`${n(S)}·ẋ = u − ${n(1 / K)}·x`] },
          { text: "On lit le gain et la constante de temps :", math: [`K = {1|R} = ${n(K)}`, `τ = {${n(S)}|R} = ${n(tau)}\u202fs`] },
          { text: "À un autre niveau, K et τ changent : un réglage fait ici ne vaut que près de ce point." },
        ],
        lab: { form: { kind: "first", K: Number(K.toPrecision(5)), tau: Number(tau.toPrecision(5)) }, view: "time" },
      };
    },
  },
  {
    id: "nature-equilibre", title: "Nature d’un équilibre", theme: "Non linéaire", text: "Ce que les pôles disent des trajectoires voisines.",
    make: ({ pick }) => {
      const i = pick([0, 1, 2]);
      const [trace, det] = [
        pick([[-3, 2], [-4, 3], [-5, 4], [-5, 6]]), pick([[-2, 5], [-2, 10], [-4, 13], [-1, 4]]), pick([[-1, -2], [1, -2], [2, -3], [-3, -4]]),
      ][i];
      const [p, q] = [trace, -det];
      const delta = trace * trace - 4 * det;
      const roots = [(trace - Math.sqrt(Math.max(0, delta))) / 2, (trace + Math.sqrt(Math.max(0, delta))) / 2];
      return {
        text: "Autour d’un équilibre, un système non linéaire se linéarise ainsi :", math: [`A = ⟦0&1;${n(q)}&${n(p)}⟧`],
        fields: [{ label: "Quelle est la nature de cet équilibre ?", choices: ["Nœud stable", "Foyer stable", "Col, instable"], answer: i }],
        hint: "Les pôles sont les racines de $s^{2} − T·s + D$, avec $T$ la somme de la diagonale et $D$ le déterminant.",
        solution: [
          { text: "La somme de la diagonale et le déterminant donnent le polynôme caractéristique :", math: [`T = ${n(trace)},   D = ${n(det)}`, `s^{2} ${trace < 0 ? "+" : "−"} ${Math.abs(trace) === 1 ? "" : `${n(Math.abs(trace))} `}s ${det < 0 ? "−" : "+"} ${n(Math.abs(det))} = 0`] },
          { text: "Le discriminant :", math: [`Δ = T^{2} − 4D = ${n(delta)}`] },
          i === 1
            ? { text: "Il est négatif : les pôles sont complexes, à partie réelle négative. Les trajectoires arrivent en tournant, c’est un foyer stable.", math: [`s = ${n(trace / 2)} ± ${n(Math.sqrt(-delta) / 2)}\u202fj`] }
            : { text: i === 0 ? "Il est positif, et les deux pôles réels sont négatifs. Les trajectoires arrivent sans tourner, c’est un nœud stable." : "Il est positif, et les pôles réels sont de signes contraires. Les trajectoires approchent puis repartent : c’est un col, instable.", math: [`s_{1} = ${n(roots[0])},   s_{2} = ${n(roots[1])}`] },
        ],
        lab: { form: { kind: "general", numText: "1", denText: `1, ${-trace}, ${det}` }, view: "evans" },
      };
    },
  },
];

/** `trap` : rang de l'erreur classique reconnue. */
export type Feedback = { ok: true } | { ok: false; message: string; trap?: number };

/** Corrige une réponse, en reconnaissant les erreurs classiques. */
export function correct(field: AnswerField, given: number): Feedback {
  if ("choices" in field) return given === field.answer ? { ok: true } : { ok: false, message: "Ce n’est pas cela." };
  const near = (target: number, tolerance: number) => Math.abs(given - target) <= Math.max(Math.abs(target) * tolerance, 1e-9);
  if (near(field.answer, field.tolerance)) return { ok: true };
  const trap = field.traps?.findIndex((t) => near(t.value, 0.02)) ?? -1;
  if (trap >= 0) return { ok: false, message: field.traps![trap].message, trap };
  if (field.answer !== 0 && near(-field.answer, field.tolerance)) return { ok: false, message: "La valeur est bonne, mais pas le signe." };
  return { ok: false, message: given > field.answer ? "C’est trop grand." : "C’est trop petit." };
}
