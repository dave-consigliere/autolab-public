"use client";

import { ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { BodeChart, NyquistChart, Run, TimeChart } from "@/features/charts/components/charts";
import { Steps } from "@/shared/components/Steps";
import { VERDICTS } from "@/shared/components/VerdictBadge";
import { Analysis, formatNumber } from "@/shared/lib/engine";
import { details, stabilityProof } from "../model/details";
import { explain, measures } from "../model/explain";
import { Proof } from "./Results";
import { SystemLine } from "./SystemLine";

const idle = () => {};

/** Compte rendu sur papier : le navigateur l'imprime ou l'enregistre en PDF. */
export function PrintReport({ a, runs, onDone }: { a: Analysis; runs: Run[]; onDone: () => void }) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const finish = () => done.current();
    window.addEventListener("afterprint", finish);
    // Laisse aux graphiques le temps de prendre leur taille.
    const timer = setTimeout(() => window.print(), 300);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", finish);
    };
  }, []);

  const { saturation, disturbance } = a.scenario;
  const { time, robust, robustTitle } = measures(a);
  const proof = stabilityProof(a);
  const n = (v: number) => formatNumber(v);
  const name = a.scenario.pid ? "L = C·G" : "G";
  const calculated = [...time, ...robust].filter(([, value]) => value !== "–");

  return createPortal(
    <article className="paper" aria-hidden>
      <header className="mb-5 border-b border-line pb-3">
        <h1 className="text-xl font-semibold tracking-tight">Compte rendu de simulation</h1>
        <p className="mt-1 text-sm text-ink-2">AutoLab Pro, {new Date().toLocaleDateString("fr-FR", { dateStyle: "long" })}</p>
        <p className="mt-4 flex gap-6 text-sm"><Blank label="Nom" /><Blank label="Groupe" /></p>
      </header>
      <Part title="Système étudié">
        <SystemLine a={a} />
        {(saturation || disturbance) && (
          <p className="mt-2 text-sm">
            {saturation && `Commande limitée entre ${n(saturation.min)} et ${n(saturation.max)}. `}
            {disturbance && `Perturbation de ${n(disturbance.amplitude)} à l'entrée du procédé, à ${n(disturbance.time)} s.`}
          </p>
        )}
      </Part>
      <Part title="Réponse à un échelon unité">
        <div className="h-64"><TimeChart runs={runs} signal="y" cursor={null} onCursor={idle} /></div>
        {runs.length > 1 && (
          <ul className="flex flex-wrap gap-x-5 text-xs">
            {runs.map((r) => (
              <li key={r.id} className="flex items-center gap-1.5">
                <svg width="22" height="6"><line x1="0" x2="22" y1="3" y2="3" stroke={r.color} strokeWidth="2.5" strokeDasharray={r.dash} /></svg>{r.label}
              </li>
            ))}
          </ul>
        )}
      </Part>
      {a.time.u && <Part title="Commande"><div className="h-44"><TimeChart runs={runs} signal="u" cursor={null} onCursor={idle} /></div></Part>}
      <Part title="Résultats">
        <p className="mb-2 text-sm"><strong>{VERDICTS[a.stability.verdict]}.</strong> {explain(a)}</p>
        <div className="grid grid-cols-2 gap-x-8">
          {([["Réponse temporelle", time], [robustTitle, robust]] as const).map(([title, items]) => (
            <table key={title} className="w-full self-start text-sm">
              <caption className="pb-1 text-left text-xs text-ink-2">{title}</caption>
              <tbody>{items.map(([label, value]) => <tr key={label} className="border-t border-line"><th className="py-1 text-left font-normal">{label}</th><td className="text-right font-semibold">{value}</td></tr>)}</tbody>
            </table>
          ))}
        </div>
      </Part>
      {a.frequency.w.length > 0 && (
        <>
          <Part title={`Bode de ${name}`}>
            <div className="h-44"><BodeChart part="gain" runs={runs} w={null} onW={idle} /></div>
            <div className="h-44"><BodeChart part="phase" runs={runs} w={null} onW={idle} /></div>
          </Part>
          <Part title={`Nyquist de ${name}`}><div className="h-72"><NyquistChart runs={runs} w={null} onW={idle} zoom={false} /></div></Part>
        </>
      )}
      {proof && <Part title="Étude de la stabilité"><Proof proof={proof} /></Part>}
      <h2 className="mb-2 text-base font-semibold">Détail des calculs</h2>
      <div className="grid grid-cols-2 gap-x-8 gap-y-4">
        {calculated.map(([label, , id]) => (
          <section key={id}>
            <h3 className="mb-1 text-sm font-semibold">{label}</h3>
            <Steps compact steps={details(id, a)} />
          </section>
        ))}
      </div>
    </article>, document.body);
}

const Blank = ({ label }: { label: string }) => <span className="flex flex-1 items-end gap-2">{label} : <span className="flex-1 border-b border-dotted border-ink-2" /></span>;

function Part({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mb-5"><h2 className="mb-2 text-base font-semibold">{title}</h2>{children}</section>;
}
