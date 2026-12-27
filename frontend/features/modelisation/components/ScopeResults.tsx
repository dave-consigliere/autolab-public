import { Fraction } from "@/shared/components/Fraction";
import { SectionTitle } from "@/shared/components/SectionTitle";
import { CARD } from "@/shared/components/ui";
import { VerdictBadge } from "@/shared/components/VerdictBadge";
import { Complex, formatNumber, formatPoly, Stability } from "@/shared/lib/engine";
import type { ModelResult, ScopeResult } from "../model/diagramModel";
import { SCOPE_COLORS } from "./ScopeChart";

const fmt = (v: number) => formatNumber(v, 3);

export function ScopeResults({ result }: { result: Extract<ModelResult, { ok: true }> }) {
  const { stability, scopes, reference } = result;
  return (
    <section className={CARD}>
      <SectionTitle title="Analyse du schéma" />
      <p className="text-sm leading-6" aria-live="polite"><VerdictBadge verdict={stability.verdict} /> {explain(stability)}</p>
      {stability.poles.length > 0 && (
        <p className="mt-1 text-sm leading-6 text-ink-2">Pôles : <span className="font-mono text-ink">{poles(stability.poles)}</span></p>
      )}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-ink-2">
            <tr>
              {["Sortie", "Transfert depuis la consigne", "Valeur finale", "Dépassement", "Montée 10-90 %", "Établissement à 5 %"].map((h) => (
                <th key={h} scope="col" className="border-b border-line py-2 pr-4 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>{scopes.map((s, i) => <Row key={s.id} scope={s} color={SCOPE_COLORS[i]} reference={reference} />)}</tbody>
        </table>
      </div>
    </section>
  );
}

function Row({ scope: { label, metrics: m, transfers }, color, reference }: { scope: ScopeResult; color: string; reference: string | null }) {
  const h = transfers.find((t) => t.source === reference)?.h;
  const cell = (v: number | null, unit = "") => (v === null ? "–" : `${fmt(v)}${unit}`);
  return (
    <tr className="[&>td]:border-b [&>td]:border-line [&>td]:py-2.5 [&>td]:pr-4">
      <td><span className="flex items-center gap-2 whitespace-nowrap"><span className="h-0.5 w-4 shrink-0 rounded" style={{ background: color }} />{label}</span></td>
      <td className="font-mono text-xs">{h ? <Fraction num={formatPoly(h.num)} den={formatPoly(h.den)} /> : "–"}</td>
      <td className="tabular-nums">{cell(m.finalValue)}</td>
      <td className="tabular-nums">{cell(m.overshoot, " %")}</td>
      <td className="tabular-nums">{cell(m.riseTime, " s")}</td>
      <td className="tabular-nums">{cell(m.settlingTime, " s")}</td>
    </tr>
  );
}

function explain({ verdict, unstable, poles: p }: Stability): string {
  if (p.length === 0) return "Le schéma ne contient aucun bloc dynamique.";
  if (verdict === "stable") return "Tous les pôles du schéma ont une partie réelle négative.";
  if (verdict === "marginal") return "Au moins un pôle est sur l'axe imaginaire : la réponse ne revient pas à l'équilibre d'elle-même.";
  if (unstable === 0) return "Un pôle multiple est sur l'axe imaginaire : la réponse diverge.";
  return `${unstable} pôle${unstable > 1 ? "s ont" : " a"} une partie réelle positive : la réponse diverge.`;
}

function poles(all: Complex[]): string {
  return all.filter((p) => p.im >= 0).sort((a, b) => b.re - a.re)
    .map((p) => (Math.abs(p.im) < 1e-9 ? fmt(p.re) : `${fmt(p.re)} ± ${fmt(p.im)}j`)).join(" ; ");
}
