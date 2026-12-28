"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Run } from "@/features/charts/components/charts";
import { analyse, Analysis } from "@/shared/lib/engine";
import { applyLocusGain, buildScenario, DEFAULT_FORM, describeForm, Form } from "../model/form";
import type { Preset, View } from "../model/presets";

export const MAX_FROZEN = 3;
const FROZEN_STYLES = [
  { color: "var(--s2)", dash: "7 4" }, { color: "var(--s3)", dash: "2 4" }, { color: "var(--s4)", dash: "10 3 2 3" },
];
/** Un réglage laissé en place aussi longtemps entre dans l'historique. */
const SETTLE_MS = 1200;

type State = { ok: true; a: Analysis } | { ok: false; error: string };

export interface HistoryEntry {
  id: number;
  time: string;
  form: Form;
  view: View;
}

function compute(form: Form): State {
  const built = buildScenario(form);
  if (!built.ok) return built;
  try {
    return { ok: true, a: analyse(built.scenario) };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Ce système n’a pas pu être calculé. Vérifiez les ordres de grandeur saisis." };
  }
}

export function useSimulationWorkspace(start?: Preset) {
  const [form, setForm] = useState<Form>(start?.form ?? DEFAULT_FORM);
  const [view, setView] = useState<View>(start?.view ?? "time");
  const deferred = useDeferredValue(form);
  const state = useMemo(() => compute(deferred), [deferred]);
  // Pendant une saisie invalide, on garde le dernier résultat valable, grisé.
  const [last, setLast] = useState<Analysis | null>(state.ok ? state.a : null);
  if (state.ok && last !== state.a) setLast(state.a);

  const [frozen, setFrozen] = useState<(Run & { slot: number })[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const lastSaved = useRef(JSON.stringify(form));
  const nextId = useRef(1);

  useEffect(() => {
    if (!state.ok) return;
    const key = JSON.stringify(deferred);
    const timer = setTimeout(() => {
      if (key === lastSaved.current) return;
      lastSaved.current = key;
      const time = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      setHistory((h) => [{ id: nextId.current++, time, form: deferred, view }, ...h].slice(0, 30));
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [deferred, state.ok, view]);

  const freeze = () => {
    const slot = [0, 1, 2].find((s) => !frozen.some((r) => r.slot === s));
    if (!state.ok || slot === undefined) return;
    setFrozen([...frozen, { id: slot + 1, slot, label: describeForm(deferred), a: state.a, ...FROZEN_STYLES[slot] }]);
  };

  return {
    form, view, setView, frozen, history,
    analysis: state.ok ? state.a : last,
    error: state.ok ? null : state.error,
    patch: (p: Partial<Form>) => setForm((f) => ({ ...f, ...p })),
    applyPreset: (p: Pick<Preset, "form" | "view">) => {
      setForm(p.form);
      setView(p.view);
    },
    restore: (h: HistoryEntry) => {
      // Revenir à un réglage déjà noté n'ajoute pas une ligne.
      lastSaved.current = JSON.stringify(h.form);
      setForm(h.form);
      setView(h.view);
    },
    pickGain: (k: number) => setForm((f) => applyLocusGain(f, k)),
    freeze,
    unfreeze: (id: number) => setFrozen((f) => f.filter((r) => r.id !== id)),
    clearFrozen: () => setFrozen([]),
    clearHistory: () => setHistory([]),
  };
}
