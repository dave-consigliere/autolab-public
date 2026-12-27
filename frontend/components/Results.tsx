import { clsx } from "clsx";
import { Analysis, formatNumber } from "@/lib/engine";

const fmt = (v: number, d = 3) => formatNumber(v, d);

/** Verdict de stabilité et grandeurs mesurées sur l'essai courant. */
export default function Results({ a }: { a: Analysis }) {
  const { metrics: m, margins, stability, scenario, type } = a;
  const loop = scenario.pid !== null;
  const stable = stability.verdict === "stable";
  const outside = stable ? "non atteint" : "–";
  const final = m.finalValue;
  const error = loop && final !== null ? 1 - final : null;

  const time: [string, string][] = [
    ["Dépassement", m.overshoot === null ? outside : `${fmt(m.overshoot)} %`],
    ["Temps de montée 10-90 %", m.riseTime === null ? outside : `${fmt(m.riseTime)} s`],
    ["Temps de réponse à 5 %", m.settlingTime === null ? outside : `${fmt(m.settlingTime)} s`],
    loop
      ? ["Erreur statique", error === null ? "–" : `${fmt(Math.abs(error) < 1e-9 ? 0 : error * 100)} %`]
      : ["Valeur finale", final === null ? "–" : fmt(final, 4)],
  ];
  // Pour un procédé seul, les marges décrivent la boucle que l'on obtiendrait avec C = 1.
  const marginsApply = loop ? stable : true;
  const robust: [string, string][] = [
    ["Marge de gain", margins.gain ? `${fmt(margins.gain.value)} dB` : "infinie"],
    ["Marge de phase", margins.phase ? `${fmt(margins.phase.value)}°` : "infinie"],
    ["Retard admissible", !marginsApply || margins.delay === null ? (marginsApply ? "infini" : "–") : `${fmt(margins.delay)} s`],
    ["Distance à −1", margins.modulus ? fmt(margins.modulus.value) : "–"],
  ];

  return (
    <section aria-label="Résultats" className="rounded-xl border border-line bg-surface p-4">
      <p className="mb-4 text-sm leading-6" aria-live="polite">
        <Badge verdict={stability.verdict} /> {explain(a)}
      </p>
      <Tiles items={time} />
      <h2 className="mt-4 mb-2 text-xs text-ink-2">
        {loop ? `Robustesse de la boucle (classe ${type})` : "Robustesse si l'on boucle G avec un retour unitaire"}
      </h2>
      <Tiles items={robust} />
    </section>
  );
}

function Tiles({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
      {items.map(([name, value]) => (
        <div key={name}>
          <dt className="text-xs text-ink-2">{name}</dt>
          <dd className="text-lg font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Badge({ verdict }: { verdict: Analysis["stability"]["verdict"] }) {
  const [text, color] = {
    stable: ["✓ Stable", "text-good"], marginal: ["! Limite de stabilité", "text-warn"], unstable: ["✕ Instable", "text-bad"],
  }[verdict];
  return <strong className={clsx("mr-1", color)}>{text}.</strong>;
}

function explain({ stability: s, scenario, margins, time, metrics }: Analysis): string {
  const loop = scenario.pid !== null;
  const what = loop ? "de la boucle fermée" : "du procédé";
  const parts: string[] = [];
  if (s.verdict === "stable") {
    parts.push(`Tous les pôles ${what} ont une partie réelle négative.`);
    const mp = margins.phase?.value;
    if (loop && margins.modulus && margins.modulus.value < 0.5) {
      parts.push(`La courbe de Nyquist passe à ${fmt(margins.modulus.value)} du point −1 : la boucle est peu robuste. On vise en général au moins 0,5.`);
    } else if (loop && mp !== undefined && mp >= 45) {
      parts.push("La marge de phase dépasse 45°, ce qui est confortable.");
    }
    if (loop && metrics.finalValue !== null && Math.abs(metrics.finalValue - 1) > 1e-6) {
      parts.push(scenario.pid!.ki === 0 ? "Il reste une erreur statique : une action intégrale l'annulerait." : "La commande limitée ne permet pas d'atteindre la consigne.");
    }
  } else if (s.verdict === "marginal") {
    parts.push(`Au moins un pôle ${what} est sur l'axe imaginaire : la réponse ne revient pas à l'équilibre d'elle-même.`);
  } else {
    parts.push(
      Number.isFinite(s.unstable) && s.unstable > 0
        ? `${s.unstable} pôle${s.unstable > 1 ? "s" : ""} ${what} ${s.unstable > 1 ? "ont" : "a"} une partie réelle positive : la réponse diverge.`
        : s.unstable === Infinity
          ? "Avec ce retard et un gain qui reste élevé en haute fréquence, une infinité de pôles sont instables."
          : `Un pôle multiple ${what} est sur l'axe imaginaire : la réponse diverge.`,
    );
    if (scenario.saturation) parts.push("La limite de commande peut transformer cette divergence en oscillation entretenue.");
  }
  if (time.diverged) parts.push("La courbe est coupée quand la sortie devient trop grande.");
  return parts.join(" ");
}
