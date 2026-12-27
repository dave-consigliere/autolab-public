import { Fraction } from "@/shared/components/Fraction";
import { MathText } from "@/shared/components/MathText";
import { NumberInput } from "@/shared/components/NumberInput";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { Complex, formatNumber, formatPoly, Stability } from "@/shared/lib/engine";
import type { ModelResult } from "../model/diagramModel";

const fmt = (v: number) => formatNumber(v, 3);

/** Analyse du schéma entier, affichée quand aucun bloc n'est choisi. */
export function DiagramAnalysis({ result, shown, duration, onDuration }: {
  result: ModelResult;
  shown: number;
  duration: number | null;
  onDuration: (d: number | null) => void;
}) {
  const scope = result.ok ? result.scopes[shown] : undefined;
  const h = result.ok ? scope?.transfers.find((t) => t.source === result.reference)?.h : undefined;
  return (
    <section aria-label="Analyse du schéma" className="text-sm">
      <SectionTitle title="Analyse du schéma" />
      {result.ok && (
        <div className="mb-4 grid gap-3 leading-6">
          <p className="text-ink-2">{explain(result.stability, result.delayed)}{result.saturates && " Ce verdict vaut tant qu'aucune saturation n'est atteinte."}</p>
          {h && (
            <div>
              <p className="text-xs text-ink-2">Transfert de la consigne vers « {scope!.label} »</p>
              <p className="mt-1 overflow-x-auto pb-1 text-[15px]"><Fraction num={formatPoly(h.num)} den={formatPoly(h.den)} /></p>
            </div>
          )}
          {result.stability.poles.length > 0 && (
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
