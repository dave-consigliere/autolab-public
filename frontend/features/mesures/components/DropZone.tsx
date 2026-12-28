"use client";

import { clsx } from "clsx";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/shared/components/Icon";
import { BUTTON, FOCUS, PRIMARY } from "@/shared/components/ui";
import { SAMPLES } from "../model/samples";

const MAX_BYTES = 20e6;

/** Choix d'un fichier, dépôt, collage depuis un tableur, ou essai d'exemple. */
export function DropZone({ onText, onError }: { onText: (text: string, name: string) => void; onError: (message: string) => void }) {
  const [over, setOver] = useState(false);
  const [pasting, setPasting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const read = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) onError("Ce fichier dépasse 20 Mo. Gardez une partie de l'essai.");
    else {
      try {
        const bytes = await file.arrayBuffer();
        // Excel sous Windows enregistre souvent dans l'ancien encodage occidental.
        let text = new TextDecoder("utf-8").decode(bytes);
        if (text.includes("\ufffd")) text = new TextDecoder("windows-1252").decode(bytes);
        onText(text, file.name);
      } catch {
        onError("Ce fichier n'a pas pu être lu.");
      }
    }
  };
  // Un Ctrl+V n'importe où dans la page, hors d'un champ, importe les cellules copiées.
  const latest = useRef(onText);
  useEffect(() => {
    latest.current = onText;
  });
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if ((e.target as Element | null)?.closest?.("input, textarea")) return;
      const text = e.clipboardData?.getData("text") ?? "";
      if (text.trim()) latest.current(text, "Données collées");
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, []);
  return (
    <div className="grid gap-8">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void read(e.dataTransfer.files[0]);
        }}
        className={clsx("panel grid justify-items-center gap-4 !border-2 !border-dashed px-5 py-10 text-center transition-colors lg:py-14", over && "!border-accent !bg-accent-soft")}
      >
        <span aria-hidden className="grid h-12 w-12 place-items-center rounded-2xl bg-night text-signal"><Icon name="upload" className="h-6 w-6" /></span>
        <div>
          <p className="text-lg font-semibold tracking-tight"><span className="max-sm:hidden">Déposez votre fichier CSV ici</span><span className="sm:hidden">Choisissez votre fichier CSV</span></p>
          <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-ink-2">Une colonne pour le temps, une pour la mesure, et si possible une pour la commande. Votre fichier reste sur votre appareil.</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className={PRIMARY} onClick={() => input.current?.click()}>Choisir un fichier</button>
          <button type="button" className={clsx(BUTTON, "!rounded-xl !px-4 !py-2")} aria-expanded={pasting} onClick={() => setPasting(!pasting)}>Coller des cellules</button>
        </div>
        <input ref={input} type="file" accept=".csv,.txt,.tsv,.dat,text/csv,text/plain" aria-label="Fichier de mesures" className="sr-only" tabIndex={-1} onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = "";
        }} />
        {pasting && (
          <textarea autoFocus rows={4} aria-label="Cellules copiées depuis un tableur" placeholder="Collez ici les cellules copiées depuis Excel ou LibreOffice" value=""
            onChange={(e) => e.target.value.trim() && onText(e.target.value, "Données collées")}
            className={clsx("pop w-full max-w-md rounded-xl border border-line bg-field p-3 font-mono text-sm", FOCUS)} />
        )}
      </div>
      <section>
        <h2 className="text-sm font-semibold tracking-tight">Pas encore de mesures ?</h2>
        <p className="mt-0.5 text-sm text-ink-2">Essayez avec un exemple simulé, bruit de capteur compris.</p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-3">
          {SAMPLES.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => onText(s.csv(), `Exemple : ${s.title.toLowerCase()}`)}
                className={clsx("panel group h-full w-full p-4 text-left transition-[border-color,box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:border-accent hover:shadow-float", FOCUS)}>
                <span className="block font-semibold tracking-tight group-hover:text-accent">{s.title}</span>
                <span className="mt-1 block text-sm leading-relaxed text-ink-2">{s.text}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
