"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useState } from "react";
import { Icon, IconName } from "./Icon";
import { useDismiss } from "./Menu";
import { FOCUS } from "./ui";

/** Les outils spécialisés. `carries` : la page sait reprendre le réglage du laboratoire. */
const TOOLS: { id: string; href: string; icon: IconName; title: string; text: string; carries?: boolean }[] = [
  { id: "measures", href: "/mesures", icon: "measures", title: "Mesures", text: "Un fichier CSV devient un modèle." },
  { id: "digital", href: "/numerique", icon: "chip", title: "Commande numérique", text: "Échantillonnage et programme Arduino.", carries: true },
  { id: "state", href: "/etat", icon: "matrix", title: "Espace d'état", text: "Matrices, pôles, LQR et observateur.", carries: true },
  { id: "rigs", href: "/maquettes", icon: "rig", title: "Maquettes animées", text: "Pendule, moteur, cuve et suspension." },
];

/** Menu des outils. Sur l'un d'eux, le bouton porte son nom. */
export function ToolsMenu({ space, setting = "" }: { space: string; setting?: string }) {
  const [open, setOpen] = useState(false);
  const box = useDismiss(open, () => setOpen(false));
  const current = TOOLS.find((t) => t.id === space);
  return (
    <div ref={box} className="sm:relative">
      <button type="button" aria-expanded={open} aria-label={current ? `Outils : ${current.title}` : "Outils"} onClick={() => setOpen(!open)}
        className={clsx("flex h-full items-center gap-1.5 rounded-[9px] px-2 py-1.5 whitespace-nowrap sm:px-3", FOCUS, current ? "nav-current" : open && "text-ink")}>
        <Icon name={current?.icon ?? "tools"} className="h-4 w-4 sm:hidden" />
        <span className="max-sm:hidden">{current?.title ?? "Outils"}</span>
        <Icon name="down" className={clsx("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul className="panel pop absolute top-full z-40 mt-2.5 p-1.5 !shadow-float max-sm:inset-x-3 sm:left-0 sm:w-80">
          {TOOLS.map((t) => (
            <li key={t.id}>
              <Link href={t.carries ? t.href + setting : t.href} aria-current={t.id === space ? "page" : undefined} onClick={() => setOpen(false)}
                className={clsx("group flex items-center gap-3 rounded-xl p-2.5", FOCUS, t.id === space ? "bg-accent-soft" : "hover:bg-page")}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-accent-soft text-accent"><Icon name={t.icon} className="h-[18px] w-[18px]" /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{t.title}</span>
                  <span className="block text-xs leading-relaxed font-normal text-ink-2">{t.text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
