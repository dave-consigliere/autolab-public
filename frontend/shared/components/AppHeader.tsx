"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { ReactNode, useEffect } from "react";
import { Icon } from "./Icon";
import { ToolsMenu } from "./ToolsMenu";
import { FOCUS, TOOL } from "./ui";

const SPACES = [
  { id: "lab", href: "/", title: "Laboratoire", short: "Labo" },
  { id: "blocks", href: "/modelisation", title: "Atelier de blocs", short: "Atelier" },
  { id: "learn", href: "/apprendre", title: "Apprendre", short: "Apprendre" },
] as const;

/** Comment la page courante a été atteinte. */
let arrival: "load" | "link" | "back" = "load";

/**
 * Nos adresses portent un réglage après le #. Next y cherche une ancre, n'en trouve pas
 * et garde le défilement de la page précédente : on remonte en haut, sauf au retour en arrière.
 */
function useOpenAtTop() {
  useEffect(() => {
    if (arrival === "link" && window.location.hash) window.scrollTo(0, 0);
    arrival = "link";
    const back = () => { arrival = "back"; };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
}

type Space = (typeof SPACES)[number]["id"] | "measures" | "digital" | "state" | "rigs";

/** Titre du produit et passage direct d'un espace à l'autre. `setting` : réglage en cours (`#reglage?…`), repris par l'outil ouvert. */
export function AppHeader({ space, setting, children }: { space: Space; setting?: string; children?: ReactNode }) {
  useOpenAtTop();
  const Title = space === "lab" || space === "blocks" ? "h1" : "p";
  return (
    <header className="sticky top-0 z-50 flex h-14 items-center gap-2 sm:gap-3 border-b border-line bg-surface/95 px-2.5 backdrop-blur-xl lg:gap-6 lg:px-4">
      <div className="flex items-center gap-2.5">
        <div aria-hidden className="logo grid h-8 w-8 place-items-center rounded-[10px] text-white"><Icon name="second-order" className="h-5 w-5" /></div>
        {/* Les autres pages ont leur propre titre. */}
        <Title className={clsx("text-base font-semibold tracking-tight whitespace-nowrap", children ? "max-xl:sr-only" : "max-md:sr-only")}>AutoLab Pro</Title>
      </div>
      <nav aria-label="Espaces de travail" className="segmented">
        {SPACES.map((s) => (
          <Link key={s.id} href={s.href} aria-current={s.id === space ? "page" : undefined}
            className={clsx("px-2 py-1.5 whitespace-nowrap sm:px-3", FOCUS)}>
            <span className="sm:hidden">{s.short}</span><span className="max-sm:hidden">{s.title}</span>
          </Link>
        ))}
        <ToolsMenu space={space} setting={setting} />
      </nav>
      <div className="ml-auto flex items-center gap-1">
        {children}
        <button type="button" onClick={toggleTheme} aria-label="Changer de thème" title="Thème clair ou sombre" className={TOOL}>
          <Icon name="theme" className="h-[18px] w-[18px]" />
        </button>
      </div>
    </header>
  );
}

function toggleTheme() {
  const root = document.documentElement;
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try {
    localStorage.setItem("theme", next);
  } catch {
    // Stockage indisponible : le thème vaut pour cette visite.
  }
}
