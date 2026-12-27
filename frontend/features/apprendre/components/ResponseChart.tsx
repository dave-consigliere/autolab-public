"use client";

import { useMemo, useState } from "react";
import { TimeChart } from "@/features/charts/components/charts";
import { buildScenario, DEFAULT_FORM, Form } from "@/features/simulation-workspace/model/form";
import { analyse, Analysis } from "@/shared/lib/engine";

/** Calcule un réglage du laboratoire, hors du laboratoire. */
export function useAnalysis(form: Partial<Form>): Analysis | null {
  const key = JSON.stringify(form);
  return useMemo(() => {
    const built = buildScenario({ ...DEFAULT_FORM, ...(JSON.parse(key) as Partial<Form>) });
    return built.ok ? analyse(built.scenario) : null;
  }, [key]);
}

export function ResponseChart({ a, className }: { a: Analysis; className: string }) {
  const [t, setT] = useState<number | null>(null);
  return <div className={className}><TimeChart runs={[{ id: 0, label: "Sortie", color: "var(--s1)", a }]} signal="y" cursor={t} onCursor={setT} /></div>;
}
