"use client";

import { clsx } from "clsx";
import type { CSSProperties } from "react";
import { Icon } from "@/shared/components/Icon";
import { NumberInput } from "@/shared/components/NumberInput";
import { FOCUS } from "@/shared/components/ui";
import { duration, PeriodAdvice } from "../model/digital";

/** Période en millisecondes, avec un curseur logarithmique, la valeur conseillée et la limite. */
export function PeriodControl({ period, advice, onChange }: { period: number; advice: PeriodAdvice; onChange: (s: number) => void }) {
  const { min, max, advised, limit } = advice;
  const at = (v: number) => Math.min(100, Math.max(0, (100 * Math.log(v / min)) / Math.log(max / min)));
  const round = (v: number) => Number(v.toPrecision(3));
  return (
    <div>
      <NumberInput label="Période Te" unit="ms" above={0} value={Number((period * 1000).toPrecision(4))} onChange={(v) => onChange(v / 1000)} />
      <div className="relative">
        <input type="range" aria-label="Période d’échantillonnage" aria-valuetext={duration(period)} min={0} max={100} step={0.5} value={at(period)}
          onChange={(e) => onChange(round(min * Math.pow(max / min, Number(e.target.value) / 100)))}
          style={{ "--fill": `${at(period)}%` } as CSSProperties} className="mt-1 h-5 w-full cursor-pointer" />
      </div>
      <dl className="mt-1 grid gap-1 text-sm">
        {advised !== null && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-2">Conseillée</dt>
            <dd><button type="button" onClick={() => onChange(advised)} disabled={period === advised} title="Utiliser cette période"
              className={clsx("tap rounded-full px-2.5 py-0.5 font-medium tabular-nums", FOCUS, period === advised ? "bg-good/10 text-good" : "bg-accent-soft text-accent hover:brightness-95")}>{duration(advised)}{period === advised && <Icon name="check" className="ml-1 inline h-3.5 w-3.5 align-[-0.15em]" />}</button></dd>
          </div>
        )}
        {advised !== null && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-2">Limite de stabilité</dt>
            <dd className="px-2.5 font-medium tabular-nums">{limit === null ? `au-delà de ${duration(max)}` : duration(limit)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
