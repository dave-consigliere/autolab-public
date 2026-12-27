import { clsx } from "clsx";

const TONES = { rose: "text-bad", blue: "text-accent", emerald: "text-good", neutral: "text-ink" };

export function MetricCard({ label, value, tone = "neutral" }: { label: string; value: string; tone?: keyof typeof TONES }) {
  return (
    <div className="rounded-xl border border-line px-3.5 py-3">
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className={clsx("mt-1 text-xl leading-tight font-semibold tabular-nums", TONES[tone])}>{value}</dd>
    </div>
  );
}
