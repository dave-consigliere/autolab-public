import { Fraction } from "@/shared/components/Fraction";
import { MathText } from "@/shared/components/MathText";
import { NumberInput } from "@/shared/components/NumberInput";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { Behaviour, Complex, formatNumber, formatPoly, Stability } from "@/shared/lib/engine";
import { DASHES, Trial, trialName } from "../model/compare";
import type { Model, ModelResult, ScopeResult } from "../model/diagramModel";
import { SCOPE_COLORS, Stroke } from "./ScopeChart";

const fmt = (v: number) => formatNumber(v, 3);

/** Analyse du schéma entier, affichée quand aucun bloc n'est choisi. */
export function DiagramAnalysis({ result, shown, kept, computed, duration, onDuration }: {
  result: ModelResult;
  shown: number;
  kept: Trial[];
  computed: string;
  duration: number | null;
  onDuration: (d: number | null) => void;
}) {
  const scope = result.ok ? result.scopes[shown] : undefined;
  const h = result.ok ? scope?.transfers.find((t) => t.source === result.reference)?.h : undefined;
  return (
    <section aria-label="Analyse du schéma" className="text-sm">
      {scope && kept.length > 0 && <Comparison scope={scope} color={SCOPE_COLORS[shown]} kept={kept} now={JSON.parse(computed) as Model} />}
      <SectionTitle title="Analyse du schéma" />
      {result.ok && (
        <div className="mb-4 grid gap-3 leading-6">
          <p className="text-ink-2">{result.behaviour ? OBSERVED[result.behaviour] : explain(result.stability, result.delayed)}{!result.behaviour && result.saturates && " Ce verdict vaut tant qu'aucune saturation n'est atteinte."}</p>
          {h && (
            <div>
              <p className="text-xs text-ink-2">Transfert de la consigne vers « {scope!.label} »</p>
              <p className="mt-1 overflow-x-auto pb-1 text-[15px]"><Fraction num={formatPoly(h.num)} den={formatPoly(h.den)} /></p>
            </div>
          )}
          {!result.behaviour && result.stability.poles.length > 0 && (
            <div>
              <p className="text-xs text-ink-2">Pôles</p>
              <p className="text-[15px]"><MathText>{poles(result.stability.poles)}</MathText></p>
            </div>
          )}
        </div>
      )}
      <label className="flex cursor-pointer items-center gap-2">
        <input type="checkbox" className="h-4 w-4 accent-accent" checked={duration === null}
          onChange={(e) => onDuration(e.target.checked ? null : result.ok ? result.duration : 10)} />
        Durée automatique{duration === null && result.ok && ` (${fmt(result.duration)} s)`}
      </label>
      {duration !== null && <div className="mt-2"><NumberInput label="Durée" unit="s" above={0} atMost={1000} value={duration} onChange={onDuration} /></div>}
    </section>
  );
}

const OBSERVED: Record<Behaviour, string> = {
  settles: "La boucle contient un bloc non linéaire : elle n'a pas de pôles. Sur la durée simulée, toutes les sorties se posent.",
  oscillates: "La boucle contient un bloc non linéaire : elle n'a pas de pôles. Elle oscille d'elle-même, toujours avec la même amplitude : c'est un cycle limite.",
  diverges: "La boucle contient un bloc non linéaire : elle n'a pas de pôles. Un signal grandit sans limite et la simulation s'arrête.",
  moving: "La boucle contient un bloc non linéaire : elle n'a pas de pôles. Les sorties bougent encore à la fin ; allongez la durée pour voir la suite.",
};

/** Mesures du schéma actuel et des essais gardés, pour la sortie choisie. */
function Comparison({ scope, color, kept, now }: { scope: ScopeResult; color: string; kept: Trial[]; now: Model }) {
  const rows = [
    { id: "now", name: "Actuel", dash: undefined, scope },
    ...kept.flatMap((k) => {
      const same = k.scopes.find((s) => s.id === scope.id);
      return same ? [{ id: k.id, name: trialName(k, now), dash: DASHES[(k.number - 1) % DASHES.length], scope: same }] : [];
    }),
  ];
  const cell = (v: number | null) => <td className="py-1 pl-2 text-right tabular-nums">{v === null ? "–" : fmt(v)}</td>;
  return (
    <div className="mb-4">
      <SectionTitle title="Comparaison" />
      <table className="w-full text-xs">
        <thead className="text-ink-2"><tr><th className="py-1 text-left font-medium">{scope.label}</th><th className="pl-2 text-right font-medium">Finale</th><th className="pl-2 text-right font-medium">Dép. %</th><th className="pl-2 text-right font-medium">Étab. s</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-line">
              <th className="py-1 text-left font-medium"><span className="flex items-center gap-1.5"><Stroke color={color} dash={r.dash} /><span className="line-clamp-2">{r.name}</span></span></th>
              {cell(r.scope.metrics.finalValue)}{cell(r.scope.metrics.overshoot)}{cell(r.scope.metrics.settlingTime)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function explain({ verdict, unstable, poles: p }: Stability, delayed: boolean): string {
  if (p.length === 0 && unstable === 0 && !delayed) return "Le schéma ne contient aucun bloc dynamique.";
  if (verdict === "stable") return "Tous les pôles ont une partie réelle négative.";
  if (unstable === Infinity) return "Le signal retardé revient trop fort : une infinité de pôles sont instables.";
  if (verdict === "marginal") return "Au moins un pôle est sur l'axe imaginaire : la réponse ne revient pas à l'équilibre d'elle-même.";
  if (unstable === 0) return "Un pôle multiple est sur l'axe imaginaire : la réponse diverge.";
  return `${unstable} pôle${unstable > 1 ? "s ont" : " a"} une partie réelle positive : la réponse diverge.`;
}

function poles(all: Complex[]): string {
  return all.filter((p) => p.im >= 0).sort((a, b) => b.re - a.re)
    .map((p) => (Math.abs(p.im) < 1e-9 ? fmt(p.re) : `${fmt(p.re)} ± ${fmt(p.im)}j`)).join(" ; ");
}
