"use client";

import { clsx } from "clsx";
import { ReactNode, useEffect, useRef, useState } from "react";
import type { Run } from "@/features/charts/components/charts";
import { downloadCsv } from "@/features/charts/exporters/download";
import { AppHeader } from "@/shared/components/AppHeader";
import { Fraction } from "@/shared/components/Fraction";
import { Icon } from "@/shared/components/Icon";
import { Menu, MenuItem } from "@/shared/components/Menu";
import { FOCUS, TOOL, TOOLBAR } from "@/shared/components/ui";
import { Analysis, formatNumber, formatPoly } from "@/shared/lib/engine";
import { MAX_FROZEN, useSimulationWorkspace } from "../hooks/useSimulationWorkspace";
import { labLink, readLabLink } from "../model/link";
import { Preset, PRESETS, VIEWS } from "../model/presets";
import { downloadReport } from "../model/simulationReport";
import { DetailPanels, TimePanel } from "./ChartArea";
import { AutoTune } from "./AutoTune";
import Controls from "./Controls";
import { PrintReport } from "./PrintReport";
import Results from "./Results";
import { ComparisonPanel, HistoryList } from "./SessionPanels";

export type WorkspaceState = ReturnType<typeof useSimulationWorkspace>;

/** Un TP fournit son réglage de départ et un guide, affiché à côté des courbes. */
export default function Workspace({ start, guide }: { start?: Preset; guide?: (ws: WorkspaceState, a: Analysis) => ReactNode }) {
  const ws = useSimulationWorkspace(start);
  const [toast, setToast] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  const [tuner, setTuner] = useState<"open" | "reveal" | null>(null);
  useLabLink(({ tune, ...p }) => {
    ws.applyPreset(p);
    if (tune && !guide) setTuner("reveal");
  }, setToast, guide ? null : labLink(ws.form, ws.view));
  const [t, setT] = useState<number | null>(null);
  const { analysis: a, view, frozen, error } = ws;
  if (!a) return null;
  const runs: Run[] = [{ id: 0, label: "Actuel", color: "var(--s1)", a }, ...frozen];
  const stale = error && "opacity-50";

  const temporal = view === "all" || view === "time";
  const current = JSON.stringify(ws.form);

  const tools = (
    <>
      <Menu label="Exemples" icon="examples" compact>
        {(close) => PRESETS.map((p) => (
          <MenuItem key={p.title} title={p.title} text={p.text} active={p.view === view && JSON.stringify(p.form) === current} onClick={() => {
            ws.applyPreset(p);
            close();
          }} />
        ))}
      </Menu>
      <button type="button" className={TOOL} onClick={ws.freeze} disabled={Boolean(error) || frozen.length >= MAX_FROZEN}
        title={`Garde cette courbe pour la comparer (${MAX_FROZEN} au maximum)`}><Icon name="freeze" />Geler</button>
      <Menu label="Historique" icon="history" compact align="right">
        {(close) => (
          <HistoryList history={ws.history} onClear={ws.clearHistory} onRestore={(h) => {
            ws.restore(h);
            close();
          }} />
        )}
      </Menu>
      <Menu label="Exporter" icon="export" compact align="right" width="w-64">
        {(close) => (
          <>
            <MenuItem title="Copier le lien" text="Ce réglage exact, à envoyer à un camarade." onClick={() => {
              void copyLink(labLink(ws.form, view), setToast);
              close();
            }} />
            <MenuItem title="Compte rendu PDF" text="Courbes, mesures et calculs, prêts à imprimer ou à enregistrer." onClick={() => {
              setReport(true);
              close();
            }} />
            <MenuItem title="Rapport Markdown" text="Système, mesures et comparaisons, en texte." onClick={() => {
              downloadReport(a, frozen);
              close();
            }} />
            <MenuItem title="Données CSV" text={temporal ? "Réponse temporelle." : "Réponse fréquentielle."} onClick={() => {
              exportCsv(a, temporal);
              close();
            }} />
          </>
        )}
      </Menu>
    </>
  );

  return (
    <>
      <AppHeader space={guide ? "learn" : "lab"} setting={guide ? undefined : labLink(ws.form).slice(1)}><div className="hidden items-center gap-0.5 lg:flex">{tools}</div></AppHeader>
      {toast && <p role="status" className="pop fixed top-17 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-center text-sm text-surface shadow-float">{toast}</p>}
      {report && <PrintReport a={a} runs={runs} onDone={() => setReport(false)} />}
      {guide && <div className="px-3 pt-3 lg:px-4 lg:pt-4 xl:hidden">{guide(ws, a)}</div>}
      {/* Sur mobile : vues, courbe épinglée, réglages puis analyse. */}
      <main className="mx-auto grid max-w-[1800px] grid-cols-[minmax(0,1fr)] items-start gap-3 p-3 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-4 lg:p-4 xl:grid-cols-[18rem_minmax(0,1fr)_18rem]">
        <aside aria-label="Réglages" className="order-3 min-w-0 lg:sticky lg:top-18 lg:order-none lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto xl:row-span-1">
          <Controls form={ws.form} patch={ws.patch} duration={a.scenario.duration} tuner={guide ? undefined : {
            digital: `/numerique${labLink(ws.form).slice(1)}`,
            state: `/etat${labLink(ws.form).slice(1)}`,
            open: () => setTuner("open"),
            panel: tuner && <AutoTune form={ws.form} a={a} reveal={tuner === "reveal"} onClose={() => setTuner(null)} onApply={(p) => {
              // L'ancien réglage reste affiché à côté du nouveau.
              if (ws.form.loop && !error && frozen.length < MAX_FROZEN) ws.freeze();
              ws.patch(p);
            }} />,
          }} />
        </aside>

        <div className="contents min-w-0 lg:grid lg:gap-3">
          <div className="order-1 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 lg:order-none">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
              <div role="group" aria-label="Vue" className="segmented max-w-full overflow-x-auto">
                {VIEWS.map(([id, name]) => (
                  <button key={id} type="button" aria-pressed={view === id} onClick={() => ws.setView(id)}
                    className={clsx("px-3 py-1.5 whitespace-nowrap", FOCUS)}>
                    {name}
                  </button>
                ))}
              </div>
              <div className={clsx(TOOLBAR, "lg:hidden")}>{tools}</div>
              <SystemLine a={a} />
            </div>
            {error && <p role="alert" className="rounded-xl border border-bad bg-surface px-3 py-2 text-sm text-bad">{error} Les courbes affichées sont celles du dernier réglage valable.</p>}
          </div>

          {temporal && (
            <div className={clsx("order-2 min-w-0 max-lg:sticky max-lg:top-14 max-lg:z-30 lg:order-none", stale)}>
              <TimePanel runs={runs} view={view} cursor={t} onCursor={setT} />
            </div>
          )}
          <div className={clsx("order-5 min-w-0 empty:hidden lg:order-none", stale)}>
            <DetailPanels runs={runs} view={view} cursor={t} onCursor={setT} onPickGain={ws.pickGain} />
          </div>
        </div>

        <aside aria-label="Analyse et comparaisons" className="order-4 grid min-w-0 gap-3 lg:order-none lg:col-start-2 xl:col-start-auto">
          {guide && <div className="hidden xl:block">{guide(ws, a)}</div>}
          <ComparisonPanel frozen={frozen} onRemove={ws.unfreeze} onClear={ws.clearFrozen} />
          <Results a={a} />
        </aside>
      </main>
    </>
  );
}

function exportCsv({ time: { t, y, u }, frequency: f }: Analysis, temporal: boolean) {
  if (temporal) downloadCsv("autolab-temps.csv", ["Temps (s)", "Sortie", ...(u ? ["Commande"] : [])], u ? [t, y, u] : [t, y]);
  else downloadCsv("autolab-frequence.csv", ["Pulsation (rad/s)", "Gain (dB)", "Phase (deg)", "Partie reelle", "Partie imaginaire"], [f.w, f.db, f.phase, f.re, f.im]);
}

const STORE = "autolab-laboratoire";

/** Ouvre un réglage reçu par lien, sinon celui laissé en quittant la page. `link` : réglage à garder, null pendant un TP. */
function useLabLink(apply: (got: NonNullable<ReturnType<typeof readLabLink>>) => void, notify: (text: string | null) => void, link: string | null) {
  const latest = useRef(apply);
  const keeps = link !== null;
  useEffect(() => {
    latest.current = apply;
  });
  useEffect(() => {
    const receive = () => {
      const { hash, pathname, search } = window.location;
      const got = readLabLink(hash);
      if (!got) return;
      window.history.replaceState(window.history.state, "", pathname + search);
      latest.current(got);
      window.scrollTo(0, 0);
      notify(null);
    };
    const timer = setTimeout(() => {
      if (window.location.hash || !keeps) return receive();
      try {
        const got = readLabLink((sessionStorage.getItem(STORE) ?? "").slice(1));
        if (got) latest.current(got);
      } catch {
        // Stockage indisponible : on part du réglage de base.
      }
    }, 0);
    window.addEventListener("hashchange", receive);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", receive);
    };
  }, [notify, keeps]);
  // Le réglage de base, affiché avant la reprise, n'efface pas celui qui est gardé.
  const first = useRef(link);
  useEffect(() => {
    if (link === null || link === first.current) return;
    first.current = null;
    try {
      sessionStorage.setItem(STORE, link);
    } catch {
      // Stockage indisponible : le réglage vaut pour cette page.
    }
  }, [link]);
}

async function copyLink(link: string, notify: (text: string | null) => void) {
  const url = window.location.origin + link;
  try {
    await navigator.clipboard.writeText(url);
    notify("Lien copié. Il contient votre réglage.");
    setTimeout(() => notify(null), 3500);
  } catch {
    window.prompt("Copiez ce lien :", url);
  }
}

/** Le système étudié, écrit comme dans le cours. */
export function SystemLine({ a }: { a: Analysis }) {
  const { plant, pid } = a.scenario;
  return (
    <p className="flex flex-wrap items-center gap-x-6 gap-y-2 overflow-x-auto px-1 font-math text-[17px]">
      <span className="flex items-center gap-2">
        <span><i>G</i>(<i>s</i>) =</span> <Fraction num={formatPoly(plant.num)} den={formatPoly(plant.den)} />
        {plant.delay > 0 && <span>· <i>e</i><sup>−{formatNumber(plant.delay)}<i>s</i></sup></span>}
      </span>
      {pid && (
        <span className="flex items-center gap-2">
          <span><i>C</i>(<i>s</i>) =</span> {formatNumber(pid.kp)}
          {pid.ki !== 0 && <> + <Fraction num={formatNumber(pid.ki)} den="s" /></>}
          {pid.kd !== 0 && <> + <Fraction num={formatPoly([pid.kd, 0])} den={formatPoly([pid.tf, 1])} /></>}
        </span>
      )}
    </p>
  );
}
