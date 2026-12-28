import type { Step } from "@/shared/components/Steps";
import { Analysis, characteristic, Complex, dcGain, degree, formatNumber, formatPoly, polesStability, routh } from "@/shared/lib/engine";
import { MeasureId, wouldHold } from "./explain";

const n = (v: number) => formatNumber(v, 3);
const deg = 180 / Math.PI;

/** Paramètres canoniques quand le procédé seul est un premier ou un second ordre sans zéro ni retard. */
function canonical({ scenario: { plant, pid } }: Analysis) {
  if (pid || plant.delay > 0 || degree(plant.num) !== 0) return null;
  const den = plant.den.slice(-1 - degree(plant.den));
  if (den[den.length - 1] === 0) return null;
  if (den.length === 2 && den[0] / den[1] > 0) return { order: 1 as const, tau: den[0] / den[1] };
  if (den.length === 3 && den[2] / den[0] > 0) {
    const wn = Math.sqrt(den[2] / den[0]);
    return { order: 2 as const, wn, zeta: den[1] / den[0] / (2 * wn) };
  }
  return null;
}

/** D'où vient une grandeur : sa définition, puis le calcul avec les valeurs de l'étudiant. */
export function details(id: MeasureId, a: Analysis): Step[] {
  const { metrics: m, margins, scenario: { plant, pid, saturation }, open, type, stability } = a;
  const c = canonical(a);
  const steps: Step[] = [];
  const L = pid ? "L" : "G";

  switch (id) {
    case "overshoot": {
      steps.push({ text: "Écart entre le plus haut pic et la valeur finale, rapporté à la valeur finale.", math: ["D = 100·{y_{max} − y(∞)|y(∞)}"] });
      if (m.finalValue !== null && m.overshoot) {
        const top = m.finalValue * (1 + m.overshoot / 100);
        steps.push({ text: `Sur votre courbe${m.peakTime === null ? "" : `, le pic arrive à ${n(m.peakTime)} s`} :`, math: [`D = 100·{${n(top)} − ${n(m.finalValue)}|${n(m.finalValue)}} = ${n(m.overshoot)}\u202f%`] });
      } else if (m.overshoot === 0) steps.push({ text: "Votre courbe ne dépasse jamais sa valeur finale." });
      if (c?.order === 1) steps.push({ text: "Un premier ordre ne dépasse jamais." });
      if (c?.order === 2) {
        steps.push(c.zeta < 1 && c.zeta > 0
          ? { text: `Pour un second ordre, il ne dépend que de l’amortissement, ici $ζ = ${n(c.zeta)}$ :`, math: ["D = 100·e^{−π·ζ/√{1 − ζ²}}"] }
          : { text: `L’amortissement vaut $ζ = ${n(c.zeta)}$.${c.zeta >= 1 ? " À partir de 1, il n’y a plus de dépassement." : ""}` });
      }
      break;
    }
    case "rise":
      steps.push({ text: "Temps que met la sortie pour passer de 10 % à 90 % de sa valeur finale." });
      if (c?.order === 1) steps.push({ text: "Pour un premier ordre :", math: [`t_{m} = τ·ln(9) = 2,2 × ${n(c.tau)} = ${n(c.tau * Math.log(9))}\u202fs`] });
      else if (m.riseTime !== null && m.finalValue !== null) steps.push({ text: `Sur votre courbe, c’est le temps pour aller de ${n(0.1 * m.finalValue)} à ${n(0.9 * m.finalValue)} :`, math: [`t_{m} = ${n(m.riseTime)}\u202fs`] });
      break;
    case "settling":
      steps.push({ text: "Instant à partir duquel la sortie reste à moins de 5 % de sa valeur finale." });
      if (m.finalValue !== null) steps.push({ text: `Ici, la bande va de ${n(0.95 * m.finalValue)} à ${n(1.05 * m.finalValue)}.` });
      if (c?.order === 1) steps.push({ text: "Pour un premier ordre :", math: [`t_{r} = 3τ = 3 × ${n(c.tau)} = ${n(3 * c.tau)}\u202fs`] });
      if (c?.order === 2 && c.zeta > 0 && c.zeta < 0.7) {
        steps.push({ text: "Pour un second ordre peu amorti, l’enveloppe des oscillations donne un ordre de grandeur :", math: [`t_{r} ≈ {3|ζ·ω_{n}} = ${n(3 / (c.zeta * c.wn))}\u202fs`] });
      }
      break;
    case "error": {
      steps.push({ text: "Écart qui reste entre la consigne et la sortie en régime permanent. Il dépend du gain de la boucle ouverte à $s = 0$." });
      if (stability.verdict !== "stable") steps.push({ text: "Elle n’a de sens que si la boucle est stable." });
      else if (type > 0) steps.push({ text: "Votre boucle ouverte contient un intégrateur : son gain est infini à $s = 0$.", math: ["ε = {1|1 + L(0)} = 0"] });
      else {
        const k = dcGain(open);
        steps.push({ text: "Sans intégrateur, il reste une erreur :", math: [`L(0) = ${n(k)}`, `ε = {1|1 + ${n(k)}} = ${n(100 / (1 + k))}\u202f%`] });
      }
      if (saturation && m.finalValue !== null && type > 0 && Math.abs(m.finalValue - 1) > 1e-6) steps.push({ text: "La limite de commande empêche pourtant d’atteindre la consigne." });
      break;
    }
    case "final":
      steps.push({ text: "Le théorème de la valeur finale donne, pour un échelon unité et un système stable :", math: ["y(∞) = lim_{s→0} G(s) = G(0)"] });
      if (m.finalValue !== null) steps.push({ text: "On garde les termes constants :", math: [`G(0) = {${n(plant.num[plant.num.length - 1])}|${n(plant.den[plant.den.length - 1])}} = ${n(m.finalValue)}`] });
      break;
    case "gain-margin":
      steps.push({ text: `Ce que l’on peut ajouter au gain de $${L}$ avant l’instabilité. On la lit où la phase vaut $−180°$.` });
      if (margins.gain) {
        steps.push({
          text: `La phase vaut $−180°$ à $ω = ${n(margins.gain.w)}$ rad/s. Le gain y est de ${n(-margins.gain.value)} dB :`,
          math: [`M_{G} = 0 − (${n(-margins.gain.value)}) = ${n(margins.gain.value)}\u202fdB`, `10^{${n(margins.gain.value)}/20} = ${n(10 ** (margins.gain.value / 20))}`],
        }, { text: "Le dernier nombre est le facteur par lequel on peut multiplier le gain." });
      } else {
        const safe = stability.verdict === "stable" && polesStability(open.den).unstable === 0;
        steps.push({ text: `Ici, la phase ne passe jamais par $−180°$${safe ? " : on peut augmenter le gain sans rendre la boucle instable" : ""}.` });
      };
      break;
    case "phase-margin":
      steps.push({ text: `Écart entre la phase de $${L}$ et $−180°$, à la pulsation où le gain vaut 0 dB.` });
      if (margins.phase) {
        steps.push({
          text: `Le gain vaut 0 dB à $ω_{c} = ${n(margins.phase.w)}$ rad/s :`,
          math: [`M_{φ} = 180° + (${n(margins.phase.value - 180)}°) = ${n(margins.phase.value)}°`],
        }, { text: "On vise en général au moins 45°. En dessous, la réponse oscille." });
      } else steps.push({ text: "Ici, le gain ne passe jamais par 0 dB : il n’y a pas de limite de ce côté." });
      break;
    case "delay-margin": {
      steps.push({ text: "Retard pur que l’on peut ajouter dans la boucle avant qu’elle devienne instable. Un retard $T$ enlève $ω·T$ radians de phase." });
      const p = margins.phase;
      if (p && margins.delay !== null && Math.abs(p.value / deg / p.w - margins.delay) < 0.01 * margins.delay) {
        steps.push({ text: "On divise la marge de phase, en radians, par la pulsation de coupure :", math: [`T = {M_{φ}|ω_{c}} = {${n(p.value / deg)}|${n(p.w)}} = ${n(margins.delay)}\u202fs`] });
      } else if (margins.delay !== null) steps.push({ text: "Le gain passe plusieurs fois par 0 dB. On garde le passage le plus contraignant." });
      break;
    }
    case "modulus":
      steps.push({ text: `Plus courte distance entre la courbe de Nyquist de $${L}$ et le point −1.`, math: [`Δ = min |1 + ${L}(jω)|`] });
      if (margins.modulus) steps.push({ text: `Elle est atteinte à $ω = ${n(margins.modulus.w)}$ rad/s. À partir de 0,5, la boucle est robuste : cela garantit une marge de gain d’au moins 6 dB.` });
      break;
  }
  if (["gain-margin", "phase-margin", "delay-margin"].includes(id) && !wouldHold(a)) {
    steps.push({ text: "Attention : cette boucle n’est pas stable. Une marge ne garantit quelque chose que pour une boucle stable." });
  }
  return steps;
}

const root = ({ re, im }: Complex) => (Math.abs(im) < 1e-9 * Math.max(1, Math.abs(re)) ? n(re) : `${n(re)} ± ${n(Math.abs(im))}j`);

export interface StabilityProof {
  steps: Step[];
  /** Tableau de Routh : la puissance de s, puis les termes de la ligne. */
  table: { power: number; row: number[] }[] | null;
  conclusion: string;
}

/** Démonstration du verdict : équation caractéristique, racines et tableau de Routh. */
export function stabilityProof(a: Analysis): StabilityProof | null {
  const { scenario: { plant, pid }, open, stability } = a;
  if (pid && plant.delay > 0) {
    return {
      steps: [{ text: "Avec un retard dans la boucle, l’équation caractéristique contient une exponentielle et a une infinité de racines. On compte celles à partie réelle positive avec le critère de Nyquist.", math: ["1 + C(s)·G(s) = 0"] }],
      table: null,
      conclusion: stability.verdict === "stable" ? "Aucune racine n’est à partie réelle positive." : "La courbe de Nyquist entoure ou touche le point −1.",
    };
  }
  const p = pid ? characteristic(open) : plant.den;
  if (degree(p) < 1) return null;
  const poles = stability.poles.filter((q) => q.im >= -1e-9 * Math.max(1, Math.abs(q.re)));
  const steps: Step[] = [
    pid
      ? { text: "Les pôles de la boucle fermée annulent l’équation caractéristique :", math: ["1 + C(s)·G(s) = 0", `${formatPoly(p)} = 0`] }
      : { text: "Les pôles du procédé annulent son dénominateur :", math: [`${formatPoly(p)} = 0`] },
    { text: "Ses racines sont :", math: poles.map((q) => `p = ${root(q)}`) },
  ];
  const table = degree(p) >= 2 && degree(p) <= 6 ? routh(p) : null;
  const count = stability.unstable;
  return {
    steps,
    table: table && table.rows.map((row, i) => ({ power: table.rows.length - 1 - i, row: row.slice(0, Math.floor((table.rows.length - 1 - i) / 2) + 1) })),
    conclusion: table
      ? table.changes === 0
        ? "La première colonne ne change pas de signe : aucun pôle n’a de partie réelle positive."
        : `La première colonne change ${table.changes} fois de signe : il y a ${table.changes} pôle${table.changes > 1 ? "s" : ""} à partie réelle positive.`
      : count > 0 ? "Au moins une partie réelle est positive." : stability.verdict === "stable" ? "Toutes les parties réelles sont négatives." : "Au moins un pôle est sur l’axe imaginaire.",
  };
}
