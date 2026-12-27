"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { ReactNode, useEffect, useRef, useState } from "react";
import { BUTTON, FOCUS } from "./ui";

const SPACES = [
  { id: "lab", href: "/", title: "Laboratoire principal", text: "Régler un système et l'analyser en direct" },
  { id: "blocks", href: "/modelisation", title: "Modélisation par blocs", text: "Construire un schéma et simuler ce qui est câblé" },
] as const;

export function AppHeader({ space, title, subtitle, children }: {
  space: (typeof SPACES)[number]["id"];
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-surface">
      <div className="mx-auto flex max-w-[1720px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 md:px-6 lg:h-16 lg:px-8">
        <div className="flex items-center gap-3.5">
          <div aria-hidden className="grid h-9 w-9 place-items-center rounded-lg bg-ink text-xs font-semibold text-surface">AL</div>
          <div className="leading-tight">
            <h1 className="text-base font-semibold tracking-tight">{title}</h1>
            <p className="hidden text-xs text-ink-2 sm:block">{subtitle}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {children}
          <SpacesMenu current={space} />
          <button type="button" onClick={toggleTheme} className={BUTTON}>Thème</button>
        </div>
      </div>
    </header>
  );
}

function SpacesMenu({ current }: { current: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-controls="spaces" onClick={() => setOpen(!open)} className={BUTTON}>
        Espaces <span aria-hidden className="text-ink-2">▾</span>
      </button>
      {open && (
        <nav id="spaces" aria-label="Espaces de travail" className="absolute right-0 mt-2 grid w-[min(20rem,calc(100vw-2rem))] gap-2 rounded-2xl border border-line bg-surface p-2 shadow-lg">
          {SPACES.map((s) => (
            <Link key={s.id} href={s.href} aria-current={s.id === current ? "page" : undefined} onClick={() => setOpen(false)}
              className={clsx("rounded-xl border px-3 py-3", FOCUS, s.id === current ? "border-accent bg-accent-soft" : "border-line hover:bg-page")}>
              <span className="block text-sm font-semibold tracking-tight">{s.title}</span>
              <span className="mt-1 block text-xs leading-relaxed text-ink-2">{s.text}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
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
