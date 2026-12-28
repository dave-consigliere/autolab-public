"use client";

import { clsx } from "clsx";
import { useState } from "react";
import { save } from "@/features/charts/exporters/download";
import { Icon } from "@/shared/components/Icon";
import { BUTTON, FOCUS, PRIMARY } from "@/shared/components/ui";

/** Programme prêt à copier. */
export function CodePanel({ code, limited }: { code: string; limited: boolean }) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
    } catch {
      window.prompt("Copiez ce programme :", code);
    }
  };
  return (
    <section aria-label="Programme Arduino" className="panel min-w-0 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-tight">Programme Arduino</h2>
        <div className="flex gap-2">
          <button type="button" className={clsx(BUTTON, "!rounded-xl !py-2")} onClick={() => save(new Blob([code], { type: "text/plain" }), "pid_autolab.ino")}>Télécharger</button>
          <button type="button" aria-live="polite" className={PRIMARY} onClick={() => void copy()}><Icon name={copied === code ? "check" : "copy"} className="mr-2 h-4 w-4" />{copied === code ? "Copié" : "Copier"}</button>
        </div>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-ink-2">
        Il contient votre réglage et votre période. Adaptez les broches, la conversion de la mesure{limited ? "" : ", les limites de la commande"} et la consigne à votre montage.
      </p>
      <pre tabIndex={0} aria-label="Code du programme" className={clsx("mt-3 max-h-96 overflow-auto rounded-xl border border-line bg-field p-4 font-mono text-[12.5px] leading-relaxed", FOCUS)}>{code}</pre>
    </section>
  );
}
