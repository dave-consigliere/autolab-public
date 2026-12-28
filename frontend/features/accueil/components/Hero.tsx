"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useState } from "react";
import { tpKey, useProgress } from "@/features/apprendre/hooks/useProgress";
import { TPS } from "@/features/apprendre/model/tps";
import { buildScenario, DEFAULT_FORM, Form } from "@/features/simulation-workspace/model/form";
import { labLink } from "@/features/simulation-workspace/model/link";
import Field from "@/shared/components/Field";
import { FOCUS } from "@/shared/components/ui";
import { analyse, formatNumber } from "@/shared/lib/engine";

const CALL = `inline-flex items-center rounded-xl px-4 py-3 text-[15px] font-semibold sm:px-5 ${FOCUS}`;
const W = 1200;
const H = 320;
const DURATION = 6;
/** Sortie en haut du cadre : le plus grand dépassement possible est de 100 %. */
const TOP = 2.05;

/** Vraie réponse à un échelon, en tracé SVG, et son dépassement en pourcentage. */
function draw(zeta: number): { path: string; overshoot: number } {
  const built = buildScenario({ ...DEFAULT_FORM, K: 1, wn: 5, zeta, autoDuration: false, duration: DURATION });
  if (!built.ok) return { path: "", overshoot: 0 };
  const { time: { t, y }, metrics } = analyse(built.scenario);
  const skip = Math.max(1, Math.floor(t.length / 400));
  const kept = t.map((_, i) => i).filter((i) => i % skip === 0 || i === t.length - 1);
  return {
    path: kept.map((i, k) => `${k ? "L" : "M"}${((t[i] / DURATION) * W).toFixed(1)} ${(H - 6 - (y[i] / TOP) * (H - 12)).toFixed(1)}`).join(""),
    overshoot: metrics.overshoot ?? 0,
  };
}

const character = (zeta: number) => (zeta < 0.4 ? "Nerveux" : zeta <= 0.85 ? "Équilibré" : "Lent, sans à-coup");

/** Le produit en un geste : un curseur, et la vraie réponse derrière le titre. */
export function Hero() {
  const [zeta, setZeta] = useState(0.2);
  const done = useProgress();
  const next = TPS.find((t) => !done.has(tpKey(t.id)));
  const form: Partial<Form> = { kind: "second", K: 1, wn: 5, zeta };
  const { path, overshoot } = draw(zeta);
  const goal = H - 6 - (H - 12) / TOP;

  return (
    <section aria-label="Présentation" className="on-night relative isolate overflow-hidden rounded-[28px] border border-night-line bg-night text-night-ink">
      <div className="p-6 pb-2 sm:p-10 sm:pb-72 lg:p-14 lg:pb-80">
        <h1 className="max-w-4xl font-display text-[2.35rem] leading-[1.02] font-bold tracking-tight text-balance sm:text-6xl xl:text-7xl">L&apos;automatique, sans une ligne de code</h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-night-quiet sm:text-lg">Réglez, observez, comprenez : la réponse suit chaque geste.</p>
        <div className="mt-6 flex flex-wrap gap-2.5 sm:mt-7">
          <Link href={labLink(form)} className={clsx(CALL, "bg-night-ink text-night transition-opacity hover:opacity-85")}>Ouvrir le laboratoire</Link>
          {next && <Link href={`/apprendre/tp/${next.id}`} className={clsx(CALL, "border border-night-line bg-night-2 transition-colors hover:border-night-quiet")}>{done.has(tpKey(TPS[0].id)) ? "Continuer" : "Commencer"} le TP {TPS.indexOf(next) + 1}</Link>}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className="pointer-events-none block h-44 w-full sm:absolute sm:inset-x-0 sm:bottom-0 sm:-z-10 sm:h-72 lg:h-80">
        <path d={`M0 ${goal}H${W}`} stroke="var(--night-quiet)" strokeOpacity={0.45} strokeWidth={1.5} strokeDasharray="3 7" vectorEffect="non-scaling-stroke" />
        <path d={`${path}V${H}H0Z`} fill="var(--signal)" opacity={0.13} />
        <path d={path} fill="none" stroke="var(--signal)" strokeWidth={3.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="border-t border-night-line p-5 sm:absolute sm:right-8 sm:bottom-6 sm:w-80 sm:rounded-2xl sm:border sm:bg-night/85 sm:p-4 sm:backdrop-blur-md">
        <Field label="Amortissement ζ" value={zeta} onChange={setZeta} min={0.05} max={1.5} step={0.05} above={0} />
        <p className="mt-2 flex justify-between gap-3 text-sm text-night-quiet" aria-live="polite">
          <span className="font-medium text-night-ink">{character(zeta)}</span>
          <span>Dépassement <strong className="ml-1 font-semibold text-night-ink tabular-nums">{formatNumber(overshoot, 2)} %</strong></span>
        </p>
      </div>
    </section>
  );
}
