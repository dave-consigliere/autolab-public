"use client";

import { clsx } from "clsx";
import { memo, ReactNode, useMemo, useState } from "react";
import { downloadCsv, downloadPng } from "@/features/charts/exporters/download";
import { nearestIndex } from "@/features/charts/lib/scale";
import { Icon, type IconName } from "@/shared/components/Icon";
import { Menu, MenuItem } from "@/shared/components/Menu";
import { FOCUS, TOOL } from "@/shared/components/ui";
import { VerdictBadge } from "@/shared/components/VerdictBadge";
import { Behaviour, formatNumber } from "@/shared/lib/engine";
import { DASHES, Trial, trialName } from "../model/compare";
import type { Model, ModelResult, ScopeResult } from "../model/diagramModel";
import { Curve, SCOPE_COLORS, ScopeChart, Stroke } from "./ScopeChart";

/** Réponse du schéma, toujours visible sous le canevas, avec les réglages ou l'analyse à droite. */
export function ResultDock({ editing, children, ...response }: ResponseProps & {
  /** Un bloc est choisi : sur mobile, ses réglages passent avant la courbe. */
  editing: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-2.5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Response {...response} />
      <div className={clsx("panel min-h-0 p-4 lg:overflow-y-auto", editing && "max-lg:order-first")}>{children}</div>
    </div>
  );
}

interface ResponseProps {
  result: ModelResult;
  shown: number;
  onShow: (i: number) => void;
  /** Essais gardés, et schéma qui a donné `result`, pour nommer ce qui les distingue. */
  kept: Trial[];
  computed: string;
  onKeep: (scopes: ScopeResult[]) => void;
  onForget: (id: string) => void;
  /** Le graphique prend la place du canevas. */
  tall: boolean;
  onTall: (on: boolean) => void;
}

const Response = memo(function Response({ result, shown, onShow, kept, computed, onKeep, onForget, tall, onTall }: ResponseProps) {
  const [apart, setApart] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const trials = useMemo(() => {
    const now = JSON.parse(computed) as Model;
    return kept.map((k) => ({ ...k, dash: DASHES[(k.number - 1) % DASHES.length], name: trialName(k, now) }));
  }, [kept, computed]);
  const panes = useMemo(() => {
    if (!result.ok) return [];
    const { scopes } = result;
    const live = scopes.map((s, i): Curve => ({ id: s.id, label: s.label, t: s.time.t, y: s.time.y, color: SCOPE_COLORS[i] }));
    const past = (i: number) => trials.flatMap((k): Curve[] => {
      const same = k.scopes.find((s) => s.id === scopes[i].id);
      return same ? [{ id: k.id, label: k.name, t: same.time.t, y: same.time.y, color: SCOPE_COLORS[i], dash: k.dash }] : [];
    });
    if (apart) return scopes.map((s, i) => ({ title: s.label, curves: [live[i], ...past(i)] }));
    // Comparer des essais demande une seule sortie à la fois : sinon trop de courbes se croisent.
    return trials.length ? [{ title: scopes[shown].label, curves: [{ ...live[shown], label: "Schéma actuel" }, ...past(shown)] }] : [{ title: scopes.length === 1 ? scopes[0].label : undefined, curves: live }];
  }, [result, trials, apart, shown]);
  if (!result.ok) {
    return (
      <div className="panel grid min-h-48 place-items-center p-6 text-center">
        <p role="status" className="max-w-md text-sm leading-relaxed text-ink-2">{result.error}</p>
      </div>
    );
  }
  const { scopes, duration, stability, notices, behaviour } = result;
  const scope = scopes[shown];
  return (
    <section aria-label="Réponse du schéma" className="panel flex min-h-0 flex-col px-3 pt-2 pb-1">
      <div className="flex items-start gap-2 px-1 text-sm">
        <div className="flex min-h-9 min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-1">
        <span aria-live="polite">{behaviour ? <BehaviourBadge behaviour={behaviour} /> : <VerdictBadge verdict={stability.verdict} />}</span>
        {scopes.length > 1 && (
          <div role="group" aria-label="Sortie mesurée" className="flex flex-wrap gap-1">
            {scopes.map((s, i) => (
              <button key={s.id} type="button" aria-pressed={i === shown} onClick={() => onShow(i)}
                className={clsx("flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs", FOCUS, i === shown ? "bg-accent-soft font-semibold" : "text-ink-2 hover:text-ink")}>
                <Stroke color={SCOPE_COLORS[i]} />{s.label}
              </button>
            ))}
          </div>
        )}
          {scopes.length === 1 && <Metrics scope={scope} />}
        </div>
        <div className="flex shrink-0 items-center">
          <button type="button" title="Garder cette courbe pour la comparer à la suivante" onClick={() => onKeep(scopes)} className={TOOL}><Icon name="pin" /><span className="max-sm:sr-only">Garder</span></button>
          {scopes.length > 1 && (
            <button type="button" aria-label="Séparer les courbes" title="Un graphique par sortie, chacun à son échelle" aria-pressed={apart} onClick={() => setApart(!apart)}
              className={clsx(TOOL, apart && "bg-accent-soft text-accent")}><Icon name="split" /></button>
          )}
          <button type="button" aria-label="Agrandir le graphique" title="Agrandir le graphique" aria-pressed={tall} onClick={() => onTall(!tall)}
            className={clsx(TOOL, "max-lg:hidden", tall && "bg-accent-soft text-accent")}><Icon name="expand" /></button>
          <Menu label="Exporter" icon="export" compact align="right" width="w-52">
            {(close) => (
              <>
                <MenuItem title="Image PNG" onClick={() => {
                  const svg = document.querySelector<SVGSVGElement>(`#schema-plot [data-pane="${apart ? shown : 0}"] svg`);
                  if (svg) downloadPng(svg, "autolab-schema.png", "Réponse du schéma");
                  close();
                }} />
                <MenuItem title="Données CSV" onClick={() => {
                  exportCsv(scopes, trials);
                  close();
                }} />
              </>
            )}
          </Menu>
        </div>
      </div>
      {scopes.length > 1 && <div className="px-1"><Metrics scope={scope} /></div>}
      {notices.length > 0 && <ul role="status" className="px-1 text-xs leading-5 text-warn">{notices.map((n) => <li key={n}>{n}</li>)}</ul>}
      {trials.length > 0 && (
        <ul aria-label="Courbes gardées" className="flex flex-wrap gap-1.5 px-1 pt-1">
          {trials.map((k) => (
            <li key={k.id} className="flex items-center gap-1.5 rounded-lg bg-field py-0.5 pr-0.5 pl-2 text-xs">
              <Stroke color="var(--ink-2)" dash={k.dash} />{k.name}
              <button type="button" aria-label={`Retirer « ${k.name} »`} title="Retirer" onClick={() => onForget(k.id)} className={clsx("grid h-6 w-6 place-items-center rounded-md text-ink-2 hover:text-bad", FOCUS)}><Icon name="close" className="h-3 w-3" /></button>
            </li>
          ))}
        </ul>
      )}
      <div id="schema-plot" className={clsx("lg:min-h-0 lg:flex-1", panes.length > 1 ? "grid auto-rows-[11rem] sm:grid-cols-2 lg:auto-rows-[minmax(8rem,1fr)] lg:overflow-y-auto" : "h-60 lg:h-auto")}>
        {panes.map((p, i) => (
          <div key={i} data-pane={i} className="h-full min-h-0"><ScopeChart curves={p.curves} title={p.title} duration={duration} cursor={cursor} onCursor={setCursor} /></div>
        ))}
      </div>
    </section>
  );
});

function Metrics({ scope: { metrics: m, cycle } }: { scope: ScopeResult }) {
  const items: [string, number | null, string][] = cycle ? [["Crête à crête", cycle.swing, ""], ["Période", cycle.period, " s"]] : [
    ["Valeur finale", m.finalValue, ""], ["Dépassement", m.overshoot, " %"], ["Montée 10-90 %", m.riseTime, " s"], ["Établissement à 5 %", m.settlingTime, " s"],
  ];
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1">
      {items.map(([name, v, unit]) => v !== null && (
        <div key={name} className="flex items-baseline gap-1.5">
          <dt className="text-xs text-ink-2">{name}</dt>
          <dd className="text-[15px] font-semibold tracking-tight tabular-nums">{formatNumber(v, 3)}{unit}</dd>
        </div>
      ))}
    </dl>
  );
}

const BEHAVIOURS: Record<Behaviour, [icon: IconName, name: string, color: string]> = {
  settles: ["check", "Se stabilise", "text-good"], oscillates: ["sine", "Oscillation entretenue", "text-warn"],
  diverges: ["close", "Diverge", "text-bad"], moving: ["function", "Non linéaire", "text-ink"],
};

/** Ce qui est observé sur la courbe, quand des pôles ne suffisent plus à conclure. */
function BehaviourBadge({ behaviour }: { behaviour: Behaviour }) {
  const [icon, name, color] = BEHAVIOURS[behaviour];
  return <strong className={clsx("mr-1 font-semibold", color)}><Icon name={icon} className="mr-1 inline h-4 w-4 align-[-0.2em]" />{name}.</strong>;
}

function exportCsv(scopes: ScopeResult[], trials: (Trial & { name: string })[]) {
  // Toutes les sorties partagent la même grille ; une courbe divergente est seulement plus courte.
  const { t } = scopes.reduce((a, b) => (b.time.t.length > a.time.t.length ? b : a)).time;
  const past = trials.flatMap((k) => scopes.flatMap((s) => {
    const same = k.scopes.find((o) => o.id === s.id);
    if (!same) return [];
    const { t: own, y } = same.time;
    // Un essai gardé a sa propre grille : ses valeurs sont relues aux instants du schéma actuel.
    const last = own[own.length - 1];
    return [{ name: `${s.label} (${k.name})`, y: t.filter((v) => v <= last).map((v) => y[nearestIndex(own, v)]) }];
  }));
  downloadCsv("autolab-schema.csv", ["Temps (s)", ...scopes.map((s) => s.label), ...past.map((p) => p.name)], [t, ...scopes.map((s) => s.time.y), ...past.map((p) => p.y)]);
}
