"use client";

import { clsx } from "clsx";
import { useState } from "react";
import { ChartPanel } from "@/features/charts/components/ChartPanel";
import { BlackChart, BodeChart, LocusChart, NyquistChart, Run, TimeChart } from "@/features/charts/components/charts";
import type { View } from "../model/presets";

const WIDE = "2xl:col-span-2";
const BIG = "h-[22rem] lg:h-[36rem]";

/** Réponse temporelle, toujours en tête de la vue « Tout » et de la vue « Temporel ». */
export function TimePanel({ runs, view, cursor, onCursor }: {
  runs: Run[];
  view: View;
  cursor: number | null;
  onCursor: (t: number | null) => void;
}) {
  const { a } = runs[0];
  return (
    <ChartPanel title="Réponse à un échelon" file="reponse"
      heights={view === "time" ? a.time.u ? "h-56 sm:h-72 lg:h-[calc(100dvh-23.75rem)] lg:min-h-72" : "h-56 sm:h-72 lg:h-[calc(100dvh-8.75rem)] lg:min-h-72 lg:max-h-[52rem]" : "h-52 sm:h-72 lg:h-[22rem]"}>
      <TimeChart runs={runs} signal="y" cursor={cursor} onCursor={onCursor} />
    </ChartPanel>
  );
}

/** Les autres vues du même système. Bode, Nyquist et Black partagent la pulsation survolée. */
export function DetailPanels({ runs, view, cursor, onCursor, onPickGain }: {
  runs: Run[];
  view: View;
  cursor: number | null;
  onCursor: (t: number | null) => void;
  onPickGain: (k: number) => void;
}) {
  const [w, setW] = useState<number | null>(null);
  const [zoomNyquist, setZoomNyquist] = useState(false);
  const [zoomEvans, setZoomEvans] = useState(true);
  const a = runs[0].a;
  const all = view === "all";
  const name = a.scenario.pid ? "L = C·G" : "G";
  const freq = { runs, w, onW: setW };
  const hasFrequency = a.frequency.w.length > 0;
  const shows = (v: View) => (all || view === v) && (v === "evans" || hasFrequency);
  const wide = all ? undefined : WIDE;

  return (
    <div className="grid min-w-0 gap-4 2xl:grid-cols-2">
      {a.time.u && (all || view === "time") && (
        <ChartPanel title="Commande" file="commande" heights="h-44" className={WIDE}>
          <TimeChart runs={runs} signal="u" cursor={cursor} onCursor={onCursor} />
        </ChartPanel>
      )}
      {shows("bode") && (
        <div className={clsx("grid min-w-0 gap-4", wide)}>
          <ChartPanel title={`Bode, gain de ${name}`} file="bode-gain" heights={all ? "h-52" : "h-64 lg:h-72"}>
            <BodeChart part="gain" {...freq} />
          </ChartPanel>
          <ChartPanel title={`Bode, phase de ${name}`} file="bode-phase" heights={all ? "h-52" : "h-64 lg:h-72"}>
            <BodeChart part="phase" {...freq} />
          </ChartPanel>
        </div>
      )}
      {shows("evans") && (
        <ChartPanel title="Lieu d’Evans" file="evans" className={wide} heights={all ? "h-80 2xl:h-[29.75rem]" : BIG}
          note={a.locus.approximated ? "Retard approché (Padé, ordre 3)" : undefined}
          toggle={{ label: "Pôles dominants", on: zoomEvans, set: setZoomEvans }}>
          <LocusChart runs={runs} zoom={zoomEvans} onPick={onPickGain} />
        </ChartPanel>
      )}
      {shows("nyquist") && (
        <ChartPanel title={`Nyquist de ${name}`} file="nyquist" className={wide} heights={all ? "h-80" : BIG}
          toggle={{ label: "Zoom sur −1", on: zoomNyquist, set: setZoomNyquist }}>
          <NyquistChart {...freq} zoom={zoomNyquist} />
        </ChartPanel>
      )}
      {shows("black") && (
        <ChartPanel title={`Black de ${name}, avec abaque`} file="black" className={wide} heights={all ? "h-80" : BIG}>
          <BlackChart {...freq} />
        </ChartPanel>
      )}
    </div>
  );
}
