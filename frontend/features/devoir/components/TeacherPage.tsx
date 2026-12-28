"use client";

import { clsx } from "clsx";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AppNav } from "@/shared/components/AppNav";
import { PageHead } from "@/shared/components/PageHead";
import { FOCUS } from "@/shared/components/ui";
import { store, useStored } from "../hooks/useStored";
import { collect, Copy, copyCodes, decodeCopy, encodeCopy } from "../model/homework";
import { Compose } from "./Compose";
import { Review } from "./Review";

const COPIES = "autolab-copies";
const TABS = [["preparer", "Préparer"], ["corriger", "Corriger"]] as const;
type Tab = (typeof TABS)[number][0];

const onTab = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
const readTab = (): Tab => (/^#(corriger|copie=)/.test(window.location.hash) ? "corriger" : "preparer");
const showTab = (id: Tab) => {
  window.history.replaceState(window.history.state, "", `#${id}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
};
const readCopies = (text: string | null): Copy[] => (text ? text.split("\n").flatMap((code) => decodeCopy(code) ?? []) : []);
const count = (n: number, one: string, many: string) => (n ? `${n} ${n > 1 ? many : one}` : "");

/** Préparer un devoir, puis corriger les copies reçues. Rien ne passe par un serveur. */
export default function TeacherPage() {
  const tab = useSyncExternalStore(onTab, readTab, (): Tab => "preparer");
  const text = useStored(COPIES);
  const copies = useMemo(() => readCopies(text), [text]);
  const [note, setNote] = useState<string | null>(null);

  const receive = (pasted: string) => {
    const codes = copyCodes(pasted);
    const read = codes.map(decodeCopy);
    const sound = read.filter((c) => c !== null);
    const { copies: next, added, replaced } = collect(copies, sound);
    if (added + replaced) store(COPIES, next.map(encodeCopy).join("\n"));
    const parts = [count(added, "copie ajoutée", "copies ajoutées"), count(replaced, "copie remplacée par une remise plus récente", "copies remplacées par une remise plus récente"),
      count(sound.length - added - replaced, "copie déjà reçue", "copies déjà reçues"), count(read.length - sound.length, "lien incomplet, à redemander", "liens incomplets, à redemander")].filter(Boolean);
    setNote(parts.length ? `${parts.join(", ")}.` : "Aucun lien de copie dans ce texte.");
  };

  // Le lien d'une copie s'ouvre ici : elle rejoint les autres.
  useEffect(() => {
    if (text === null) return;
    const open = () => {
      const { hash } = window.location;
      if (!hash.startsWith("#copie=")) return;
      receive(hash);
      showTab("corriger");
    };
    const timer = setTimeout(open, 0);
    window.addEventListener("hashchange", open);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", open);
    };
  });

  return (
    <>
      <AppNav space="teach" />
      <main className="mx-auto min-h-[70vh] max-w-6xl px-4 py-5 lg:py-8">
        <PageHead title="Espace enseignant" text="Composez un devoir, partagez son lien, et retrouvez ici les copies déjà corrigées.">
          <div role="group" aria-label="Rubriques" className="segmented">
            {TABS.map(([id, name]) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => showTab(id)} className={clsx("px-4 py-1.5", FOCUS)}>
                {name}{id === "corriger" && copies.length > 0 && <span className="ml-1.5 text-xs text-ink-2 tabular-nums">{copies.length}</span>}
              </button>
            ))}
          </div>
        </PageHead>
        {text !== null && (tab === "preparer" ? <Compose /> : (
          <Review copies={copies} note={note} onReceive={receive} onRemove={(gone) => {
            store(COPIES, copies.filter((c) => !gone.includes(c)).map(encodeCopy).join("\n"));
            setNote(null);
          }} />
        ))}
      </main>
    </>
  );
}
