"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/shared/components/AppHeader";
import { BUTTON, CARD, FOCUS } from "@/shared/components/ui";
import { useJob } from "@/shared/hooks/useJob";
import { checkRecord, ModelKind, resample } from "@/shared/lib/engine";
import { guess, readTable, Settings, Table, toRecord } from "../model/table";
import { ColumnSettings } from "./ColumnSettings";
import { DropZone } from "./DropZone";
import { MeasureCharts } from "./MeasureCharts";
import { ModelPanel } from "./ModelPanel";

interface Source {
  name: string;
  table: Table;
  settings: Settings;
}

const STORE = "autolab-mesures";

/** D'un essai réel à un modèle : import, choix des colonnes, comparaison, puis laboratoire. */
export default function MeasuresPage() {
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = (text: string, name: string) => {
    const read = readTable(text);
    if (!read.ok) return setError(read.error);
    setError(null);
    setSource({ name, table: read.value, settings: guess(read.value) });
    window.scrollTo(0, 0);
  };
  // L'essai en cours revient quand on repasse par cette page depuis le laboratoire.
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const kept = sessionStorage.getItem(STORE);
        if (kept) setSource(JSON.parse(kept) as Source);
      } catch {
        // Rien à reprendre.
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!source) return;
    try {
      sessionStorage.setItem(STORE, JSON.stringify(source));
    } catch {
      // Essai trop volumineux ou stockage refusé : il vaut pour cette page.
    }
  }, [source]);
  const close = () => {
    setSource(null);
    try {
      sessionStorage.removeItem(STORE);
    } catch {
      // Stockage indisponible.
    }
  };

  return (
    <>
      <AppHeader space="lab" />
      <main className={clsx("mx-auto px-4 py-6 lg:py-8", source ? "max-w-[1500px]" : "max-w-4xl")}>
        <Link href="/" className={clsx("rounded text-sm font-medium text-ink-2 hover:text-accent", FOCUS)}>← Laboratoire</Link>
        <div className="mt-3 mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold tracking-tight text-balance lg:text-3xl">Partir de vos mesures</h2>
            <p className="mt-1.5 max-w-2xl leading-relaxed break-words text-ink-2">{source ? source.name : "Importez un essai réel. AutoLab en tire un modèle, que vous pouvez ensuite régler dans le laboratoire."}</p>
          </div>
          {source && <button type="button" onClick={close} className={clsx(BUTTON, "!rounded-xl !py-2")}>Changer de fichier</button>}
        </div>
        {error && !source && <p role="alert" className="mb-4 rounded-xl border border-bad bg-surface px-4 py-3 text-sm text-bad">{error}</p>}
        {source
          ? <Study source={source} patch={(p) => setSource({ ...source, settings: { ...source.settings, ...p } })} />
          : <DropZone onText={open} onError={setError} />}
      </main>
    </>
  );
}

function Study({ source: { table, settings }, patch }: { source: Source; patch: (p: Partial<Settings>) => void }) {
  const end = useMemo(() => {
    const all = toRecord(table, { ...settings, from: 0, to: null });
    return all.ok ? all.value.t[all.value.t.length - 1] : 0;
  }, [table, settings]);
  const read = useMemo(() => toRecord(table, settings), [table, settings]);
  const record = read.ok ? read.value : null;
  const problem = read.ok ? checkRecord(read.value) : read.error;
  const { value: found, busy, failed } = useJob("identify", problem ? null : record, 250);
  // Un choix de modèle ne vaut que pour l'essai affiché.
  const [choice, setChoice] = useState<{ of: unknown; kind: ModelKind } | null>(null);
  const kind = found && (choice?.of === found ? choice.kind : found.best);
  const raw = useMemo(() => (record && record.t.length > 1 ? resample(record) : null), [record]);
  const ready = found && kind && !busy && !problem && !failed;
  const shown = ready ? found.data : raw;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)_20rem]">
      <div className="order-3 lg:order-none"><ColumnSettings table={table} settings={settings} end={end} patch={patch} /></div>
      <section aria-label="Courbes" className="panel min-w-0 p-3">
        {problem && <p role="alert" className="m-1 mb-3 rounded-xl border border-bad px-3 py-2 text-sm text-bad">{problem}</p>}
        {shown && <MeasureCharts data={shown} model={ready ? found.models[kind] : null} names={{ y: table.header[settings.output], u: settings.input === null ? "Commande" : table.header[settings.input] }} />}
      </section>
      <div aria-live="polite" aria-busy={busy} className={clsx("min-w-0 lg:col-start-2 xl:col-start-auto", found && busy && "opacity-45")}>
        {found && kind && !problem && !failed
          ? <ModelPanel found={found} kind={kind} onKind={(k) => setChoice({ of: found, kind: k })} />
          : !problem && <p className={clsx(CARD, "text-sm", failed ? "text-bad" : "text-ink-2")}>{failed ? "Le calcul n'a pas abouti. Vérifiez les colonnes choisies." : "Recherche du modèle…"}</p>}
      </div>
    </div>
  );
}
