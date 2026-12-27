"use client";

import { clsx } from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { FOCUS, TOOL } from "./ui";

const SPACES = [
  { id: "lab", href: "/", title: "Laboratoire" },
  { id: "blocks", href: "/modelisation", title: "Atelier de blocs" },
] as const;

/** Titre du produit et passage direct d'un espace à l'autre. */
export function AppHeader({ space, children }: { space: (typeof SPACES)[number]["id"]; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-50 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-3 backdrop-blur-xl lg:gap-6 lg:px-4">
      <div className="flex items-center gap-2.5">
        <div aria-hidden className="logo grid h-8 w-8 place-items-center rounded-[10px] text-white"><Icon name="second-order" className="h-5 w-5" /></div>
        <h1 className="text-base font-semibold tracking-tight max-sm:sr-only">AutoLab Pro</h1>
      </div>
      <nav aria-label="Espaces de travail" className="segmented">
        {SPACES.map((s) => (
          <Link key={s.id} href={s.href} aria-current={s.id === space ? "page" : undefined}
            className={clsx("px-3 py-1.5", FOCUS)}>
            {s.title}
          </Link>
        ))}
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
