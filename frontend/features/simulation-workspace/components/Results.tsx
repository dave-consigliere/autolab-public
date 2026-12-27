import { SectionTitle } from "@/shared/components/SectionTitle";
import { CARD } from "@/shared/components/ui";
import { VerdictBadge } from "@/shared/components/VerdictBadge";
import type { Analysis } from "@/shared/lib/engine";
import { explain, measures } from "../model/explain";

/** Verdict de stabilité et grandeurs mesurées sur le réglage courant. */
export default function Results({ a }: { a: Analysis }) {
  const { time, robust, robustTitle } = measures(a);
  return (
    <section aria-label="Analyse" className={CARD}>
      <SectionTitle title="Analyse" />
      <p className="mb-3 text-sm leading-6 text-ink-2" aria-live="polite">
        <VerdictBadge verdict={a.stability.verdict} /> {explain(a)}
      </p>
      <Values items={time} />
      <h3 className="mt-4 mb-1 text-xs text-ink-2">{robustTitle}</h3>
      <Values items={robust} />
    </section>
  );
}

function Values({ items }: { items: [name: string, value: string][] }) {
  return (
    <dl className="divide-y divide-line">
      {items.map(([name, value]) => (
        <div key={name} className="flex items-baseline justify-between gap-3 py-2">
          <dt className="text-sm text-ink-2">{name}</dt>
          <dd className="text-base font-semibold whitespace-nowrap tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
