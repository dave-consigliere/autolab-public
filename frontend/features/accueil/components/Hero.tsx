"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useState } from "react";
import { tpKey, useProgress } from "@/features/apprendre/hooks/useProgress";
import { TPS } from "@/features/apprendre/model/tps";
import { buildScenario, DEFAULT_FORM, Form } from "@/features/simulation-workspace/model/form";
import { labLink } from "@/features/simulation-workspace/model/link";
import { Fade } from "@/shared/components/Fade";
import Field from "@/shared/components/Field";
import { Icon } from "@/shared/components/Icon";
import { FOCUS } from "@/shared/components/ui";
import { analyse, formatNumber } from "@/shared/lib/engine";

const CALL = `inline-flex items-center gap-2 rounded-2xl max-sm:w-full max-sm:justify-center px-5 py-3.5 text-[15px] font-semibold ${FOCUS}`;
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
    <section aria-label="Présentation" className="on-night relative isolate overflow-hidden rounded-[32px] border border-night-line bg-night text-night-ink">
      <div aria-hidden className="graticule absolute inset-0 -z-20 [--rule:var(--night-line)]" />
      <div className="p-6 pt-9 pb-2 sm:p-10 sm:pb-72 lg:p-16 lg:pb-96">
        <h1 className="title max-w-4xl text-[2.6rem] leading-[1] sm:text-6xl lg:text-[4.75rem] xl:text-[5.5rem]">L’automatique, <span className="block text-night-quiet">sans une ligne de code</span></h1>
        <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-night-quiet sm:mt-6 sm:text-xl">Réglez, observez, comprenez : la réponse suit chaque geste.</p>
        <div className="mt-7 flex flex-wrap gap-2.5 sm:mt-8">
          <Link href={labLink(form)} className={clsx(CALL, "group bg-night-ink text-night transition-colors hover:bg-white")}>
            Ouvrir le laboratoire<Icon name="direction" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          {next && <Link href={`/apprendre/tp/${next.id}`} className={clsx(CALL, "border border-night-line bg-night-2/80 transition-colors hover:border-night-quiet")}>{done.has(tpKey(TPS[0].id)) ? "Continuer" : "Commencer"} le TP {TPS.indexOf(next) + 1}</Link>}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className="pointer-events-none block h-44 w-full overflow-visible sm:absolute sm:inset-x-0 sm:bottom-0 sm:-z-10 sm:h-72 lg:h-96">
        <Fade id="reponse" color="var(--signal)" strength={0.38} />
        <defs>
          <linearGradient id="trace" x1="0" x2="1">
            <stop offset="0" stopColor="#2f7ff0" />
            <stop offset="0.35" stopColor="#8cc2ff" />
            <stop offset="1" stopColor="var(--signal)" />
          </linearGradient>
        </defs>
        <path d={`M0 ${goal}H${W}`} stroke="var(--night-quiet)" strokeOpacity={0.5} strokeWidth={1.25} strokeDasharray="2 7" vectorEffect="non-scaling-stroke" />
        <path d={`${path}V${H}H0Z`} fill="url(#reponse)" />
        {/* Halo : le même tracé, large et presque transparent. */}
        <path d={path} fill="none" stroke="var(--signal)" strokeOpacity={0.14} strokeWidth={14} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <path d={path} fill="none" stroke="url(#trace)" strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="border-t border-night-line bg-night/70 p-5 sm:absolute sm:right-8 sm:bottom-8 sm:w-88 sm:rounded-3xl sm:border sm:shadow-float sm:backdrop-blur-xl">
        <Field label="Amortissement ζ" value={zeta} onChange={setZeta} min={0.05} max={1.5} step={0.05} above={0} />
        <p className="mt-3 flex items-baseline justify-between gap-3 text-sm text-night-quiet" aria-live="polite">
          <span className="font-medium text-night-ink">{character(zeta)}</span>
          <span>Dépassement <strong className="ml-1 text-lg font-semibold tracking-tight text-night-ink">{formatNumber(overshoot, 2)} %</strong></span>
        </p>
      </div>
    </section>
  );
}
