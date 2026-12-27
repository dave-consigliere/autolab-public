import { SectionTitle } from "@/shared/components/SectionTitle";
import { CARD } from "@/shared/components/ui";
import { VerdictBadge } from "@/shared/components/VerdictBadge";
import type { Analysis } from "@/shared/lib/engine";
import { explain, measures } from "../model/explain";
import { MetricCard } from "./MetricCard";

const TONES = ["rose", "blue", "emerald", "neutral"] as const;

/** Verdict de stabilité et grandeurs mesurées sur le réglage courant. */
export default function Results({ a }: { a: Analysis }) {
  const { time, robust, robustTitle } = measures(a);
  return (
    <section aria-label="Analyse" className={CARD}>
      <SectionTitle title="Analyse" />
      <p className="mb-4 text-sm leading-6" aria-live="polite">
        <VerdictBadge verdict={a.stability.verdict} /> {explain(a)}
      </p>
      <dl className="grid grid-cols-2 gap-2">
        {time.map(([name, value], i) => <MetricCard key={name} label={name} value={value} tone={TONES[i]} />)}
      </dl>
      <h3 className="mt-4 mb-2 text-xs text-ink-2">{robustTitle}</h3>
      <dl className="grid grid-cols-2 gap-2">
        {robust.map(([name, value]) => <MetricCard key={name} label={name} value={value} />)}
      </dl>
    </section>
  );
}
