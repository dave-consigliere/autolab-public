"use client";

import { clsx } from "clsx";
import { ReactNode, useDeferredValue, useMemo, useState } from "react";
import { analyse, Analysis, formatNumber, formatPoly } from "@/lib/engine";
import { applyLocusGain, buildScenario, DEFAULT_FORM, describeForm, Form } from "@/lib/form";
import { downloadCsv, downloadPng } from "@/lib/download";
import { BlackChart, BodeChart, LocusChart, NyquistChart, Run, TimeChart } from "./charts";
import Controls from "./Controls";
import Results from "./Results";

const VIEWS = [
  ["all", "Tout"], ["time", "Temporel"], ["bode", "Bode"], ["nyquist", "Nyquist"], ["black", "Black"], ["evans", "Evans"],
] as const;
type View = (typeof VIEWS)[number][0];

const FROZEN_STYLES = [
  { color: "var(--s2)", dash: "7 4" }, { color: "var(--s3)", dash: "2 4" }, { color: "var(--s4)", dash: "10 3 2 3" },
];

type State = { ok: true; a: Analysis } | { ok: false; error: string };

function compute(form: Form): State {
  const built = buildScenario(form);
  if (!built.ok) return built;
  try {
    return { ok: true, a: analyse(built.scenario) };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Ce système n'a pas pu être calculé. Vérifiez les ordres de grandeur saisis." };
  }
}

const initial = compute(DEFAULT_FORM);

export default function Lab() {
  const [form, setForm] = useState<Form>(DEFAULT_FORM);
  const deferred = useDeferredValue(form);
  const state = useMemo(() => compute(deferred), [deferred]);
  // Pendant une saisie invalide, on garde le dernier résultat valable, grisé.
  const [last, setLast] = useState<{ a: Analysis; form: Form } | null>(initial.ok ? { a: initial.a, form: DEFAULT_FORM } : null);
  if (state.ok && last?.a !== state.a) setLast({ a: state.a, form: deferred });

  const [view, setView] = useState<View>("all");
  const [frozen, setFrozen] = useState<(Run & { slot: number })[]>([]);
  const [w, setW] = useState<number | null>(null);
  const [t, setT] = useState<number | null>(null);
  const [zoomNyquist, setZoomNyquist] = useState(false);
  const [zoomEvans, setZoomEvans] = useState(true);

  const patch = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));
  const a = state.ok ? state.a : last?.a;

  const freeze = () => {
    if (!state.ok) return;
    const slot = [0, 1, 2].find((s) => !frozen.some((r) => r.slot === s));
    if (slot === undefined) return;
    setFrozen([...frozen, { id: slot + 1, slot, label: describeForm(deferred), a: state.a, ...FROZEN_STYLES[slot] }]);
  };

  if (!a) return null;
  const runs: Run[] = [{ id: 0, label: "Actuel", color: "var(--s1)", a }, ...frozen];
  const loopName = a.scenario.pid ? "L = C·G" : "G";
  const hasFrequency = a.frequency.w.length > 0;

  const time = (tall: boolean) => (
    <Panel key="time" title="Réponse à un échelon" file="reponse" wide sticky heights={tall ? "h-56 sm:h-72 lg:h-[26rem]" : "h-52 sm:h-72"}>
      <TimeChart runs={runs} signal="y" cursor={t} onCursor={setT} />
    </Panel>
  );
  const command = a.time.u && (
    <Panel key="u" title="Commande" file="commande" wide heights="h-44">
      <TimeChart runs={runs} signal="u" cursor={t} onCursor={setT} />
    </Panel>
  );
  const bode = (big: boolean) => (
    <div key="bode" className={clsx("grid gap-4", big && "lg:col-span-2")}>
      <Panel title={`Bode, gain de ${loopName}`} file="bode-gain" heights={big ? "h-64 lg:h-72" : "h-52"}>
        <BodeChart part="gain" runs={runs} w={w} onW={setW} />
      </Panel>
      <Panel title={`Bode, phase de ${loopName}`} file="bode-phase" heights={big ? "h-64 lg:h-72" : "h-52"}>
        <BodeChart part="phase" runs={runs} w={w} onW={setW} />
      </Panel>
    </div>
  );
  const tall = (big: boolean) => (big ? "h-[22rem] lg:h-[36rem]" : "h-80");
  const nyquist = (big: boolean) => (
    <Panel key="nyquist" title={`Nyquist de ${loopName}`} file="nyquist" wide={big} heights={tall(big)}
      toggle={{ label: "Zoom sur −1", on: zoomNyquist, set: setZoomNyquist }}>
      <NyquistChart runs={runs} w={w} onW={setW} zoom={zoomNyquist} />
    </Panel>
  );
  const black = (big: boolean) => (
    <Panel key="black" title={`Black de ${loopName}, avec abaque`} file="black" wide={big} heights={tall(big)}>
      <BlackChart runs={runs} w={w} onW={setW} />
    </Panel>
  );
  const evans = (big: boolean) => (
    <Panel key="evans" title="Lieu d'Evans" file="evans" wide={big} heights={big ? tall(true) : "h-80 lg:h-[29.75rem]"}
      note={a.locus.approximated ? "Retard approché (Padé, ordre 3)" : undefined}
      toggle={{ label: "Pôles dominants", on: zoomEvans, set: setZoomEvans }}>
      <LocusChart runs={runs} zoom={zoomEvans} onPick={(k) => setForm(applyLocusGain(form, k))} />
    </Panel>
  );

  const secondary =
    view === "all" ? [command, hasFrequency && bode(false), evans(false), hasFrequency && nyquist(false), hasFrequency && black(false)]
      : view === "time" ? [command]
        : view === "bode" ? [bode(true)]
          : view === "nyquist" ? [nyquist(true)]
            : view === "black" ? [black(true)]
              : [evans(true)];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-4 lg:px-6">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 font-bold text-white">A</span>
          <h1 className="text-lg font-bold">AutoLab <span className="text-accent">Pro</span></h1>
          <span className="ml-auto hidden text-sm text-ink-2 sm:block">Mr David</span>
          <button onClick={toggleTheme} className={clsx(BUTTON, "ml-auto sm:ml-0")}>Thème</button>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1440px] grid-cols-[minmax(0,1fr)] items-start gap-4 p-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-6 lg:p-6">
        <div className="contents lg:sticky lg:top-20 lg:block lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
          <div className="order-2 lg:order-none">
            <Controls form={form} patch={patch} duration={a.scenario.duration} />
          </div>
        </div>

        <div className="contents lg:grid lg:gap-4">
          <div className="order-1 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 lg:order-none">
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Vue" className="flex max-w-full overflow-x-auto rounded-lg border border-line bg-surface p-0.5">
                {VIEWS.map(([id, name]) => (
                  <button key={id} aria-pressed={view === id} onClick={() => setView(id)}
                    className={clsx("rounded-md px-3 py-1.5 text-sm whitespace-nowrap", view === id ? "bg-accent-soft font-semibold text-accent" : "text-ink-2 hover:text-ink")}>
                    {name}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 sm:ml-auto">
                <button className={BUTTON} onClick={freeze} disabled={!state.ok || frozen.length >= 3} title="Garde cette réponse pour la comparer (3 au maximum)">Figer</button>
                <button className={BUTTON} onClick={() => exportTime(a)}>CSV temps</button>
                <button className={BUTTON} onClick={() => exportFrequency(a)} disabled={!hasFrequency}>CSV fréquence</button>
              </div>
            </div>
            <SystemLine a={a} />
            {!state.ok && <p role="alert" className="rounded-lg border border-bad bg-surface px-3 py-2 text-sm text-bad">{state.error} Les courbes affichées sont celles du dernier réglage valable.</p>}
            {frozen.length > 0 && (
              <ul className="flex flex-wrap gap-2 text-sm">
                {runs.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pr-2 pl-3">
                    <svg width="22" height="6" aria-hidden><line x1="0" x2="22" y1="3" y2="3" stroke={r.color} strokeWidth="2.5" strokeDasharray={r.dash} /></svg>
                    {r.label}
                    {r.id > 0 && <button aria-label={`Retirer l'essai ${r.label}`} className="px-1 text-ink-2 hover:text-bad" onClick={() => setFrozen(frozen.filter((q) => q.id !== r.id))}>×</button>}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {(view === "all" || view === "time") && (
            <div className={clsx("sticky top-14 z-30 order-1 min-w-0 lg:static lg:order-none", !state.ok && "opacity-50")}>{time(view === "time")}</div>
          )}
          <div className="order-3 grid min-w-0 gap-4 lg:order-none">
            <Results a={a} />
            <div className={clsx("grid min-w-0 gap-4 lg:grid-cols-2", !state.ok && "opacity-50")}>{secondary}</div>
          </div>
        </div>
      </main>
    </>
  );
}

const BUTTON = "rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink hover:border-accent hover:text-accent disabled:pointer-events-none disabled:opacity-45";

function toggleTheme() {
  const root = document.documentElement;
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try {
    localStorage.setItem("theme", next);
  } catch {
    // Stockage indisponible : le choix vaut pour cette visite.
  }
}

function exportTime({ time: { t, y, u } }: Analysis) {
  downloadCsv("autolab-temps.csv", ["Temps (s)", "Sortie", ...(u ? ["Commande"] : [])], u ? [t, y, u] : [t, y]);
}

function exportFrequency({ frequency: f }: Analysis) {
  downloadCsv("autolab-frequence.csv", ["Pulsation (rad/s)", "Gain (dB)", "Phase (deg)", "Partie reelle", "Partie imaginaire"], [f.w, f.db, f.phase, f.re, f.im]);
}

/** Le système étudié, écrit comme dans le cours. */
function SystemLine({ a }: { a: Analysis }) {
  const { plant, pid } = a.scenario;
  return (
    <p className="flex flex-wrap items-center gap-x-6 gap-y-2 overflow-x-auto font-mono text-sm">
      <span className="flex items-center gap-2">
        G(s) = <Fraction num={formatPoly(plant.num)} den={formatPoly(plant.den)} />
        {plant.delay > 0 && <span>· e<sup>−{formatNumber(plant.delay)}s</sup></span>}
      </span>
      {pid && (
        <span className="flex items-center gap-2">
          C(s) = {formatNumber(pid.kp)}
          {pid.ki !== 0 && <> + <Fraction num={formatNumber(pid.ki)} den="s" /></>}
          {pid.kd !== 0 && <> + <Fraction num={formatPoly([pid.kd, 0])} den={formatPoly([pid.tf, 1])} /></>}
        </span>
      )}
    </p>
  );
}

function Fraction({ num, den }: { num: string; den: string }) {
  if (den === "1") return <span>{num}</span>;
  return (
    <span className="inline-grid text-center whitespace-nowrap">
      <span className="border-b border-ink px-1.5">{num}</span>
      <span className="px-1.5">{den}</span>
    </span>
  );
}

function Panel({ title, file, wide, sticky, heights, note, toggle, children }: {
  title: string;
  file: string;
  wide?: boolean;
  sticky?: boolean;
  heights: string;
  note?: string;
  toggle?: { label: string; on: boolean; set: (v: boolean) => void };
  children: ReactNode;
}) {
  return (
    <section className={clsx("min-w-0 rounded-xl border border-line bg-surface p-3", wide && "lg:col-span-2", sticky && "max-lg:shadow-md")}>
      <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        {note && <span className="text-xs text-ink-2">{note}</span>}
        <span className="ml-auto flex items-center gap-3 text-xs">
          {toggle && (
            <label className="flex cursor-pointer items-center gap-1.5 text-ink-2">
              <input type="checkbox" className="accent-accent" checked={toggle.on} onChange={(e) => toggle.set(e.target.checked)} />
              {toggle.label}
            </label>
          )}
          <button className="text-ink-2 hover:text-accent" onClick={(e) => {
            const svg = e.currentTarget.closest("section")?.querySelector<SVGSVGElement>("svg");
            if (svg) downloadPng(svg, `autolab-${file}.png`, title);
          }}>PNG</button>
        </span>
      </div>
      <div className={heights}>{children}</div>
    </section>
  );
}
