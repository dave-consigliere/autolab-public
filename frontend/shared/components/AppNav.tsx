"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon, Mark } from "./Icon";
import { useDismiss } from "./Menu";
import { MAIN, Space, SpaceId, TOOLS } from "./spaces";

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

const RING = "outline-none focus-visible:ring-2 focus-visible:ring-signal";
const ENTRY = `flex flex-col items-center justify-center gap-1 rounded-2xl text-[11px] leading-none font-medium transition-colors ${RING}`;
/** Sur un écran peu haut, les entrées se resserrent pour rester toutes visibles. */
const RAIL = "h-14 [@media(max-height:50rem)]:h-12 [@media(max-height:44rem)]:h-10";
const state = (on: boolean) => (on ? "bg-night-2 text-night-ink shadow-[inset_0_0_0_1px_var(--night-line)] [&_svg]:text-signal" : "text-night-quiet hover:text-night-ink");

/**
 * Tous les espaces, toujours visibles : un rail à gauche sur grand écran, une barre en bas sur téléphone.
 * `setting` : réglage en cours (`#reglage?…`), repris par l'outil ouvert.
 */
export function AppNav({ space, setting = "" }: { space: SpaceId; setting?: string }) {
  useOpenAtTop();
  const [more, setMore] = useState(false);
  const sheet = useDismiss(more, () => setMore(false));
  const link = (s: Space, className: string) => (
    <Link key={s.id} href={s.carries ? s.href + setting : s.href} aria-label={s.title} title={s.title} aria-current={s.id === space ? "page" : undefined}
      className={clsx(ENTRY, className, state(s.id === space))}>
      <Icon duo={s.id === space} name={s.icon} className="h-[22px] w-[22px]" />{s.short}
    </Link>
  );
  const inTools = TOOLS.some((t) => t.id === space);
  return (
    <>
      {/* Ces deux espaces n'affichent pas de titre : le schéma ou la courbe parle d'abord. */}
      {(space === "lab" || space === "blocks") && <h1 className="sr-only">{MAIN.find((s) => s.id === space)?.title}</h1>}
      <header className="rail fixed inset-y-0 left-0 z-50 flex w-21 flex-col items-center overflow-y-auto bg-night px-1.5 py-3 [scrollbar-width:none] max-lg:hidden">
        <Link href="/" aria-label="AutoLab Pro, accueil" className={clsx("mb-3 grid h-11 w-11 [@media(max-height:44rem)]:mb-0 shrink-0 place-items-center rounded-2xl text-signal", RING)}><Mark /></Link>
        <nav aria-label="Espaces de travail" className="flex w-full flex-col gap-1 [@media(max-height:44rem)]:gap-0.5">
          {MAIN.map((s) => link(s, RAIL))}
          <span aria-hidden className="mx-4 my-1.5 border-t border-night-line" />
          {TOOLS.map((s) => link(s, RAIL))}
        </nav>
        <button type="button" onClick={toggleTheme} aria-label="Changer de thème" title="Thème clair ou sombre" className={clsx(ENTRY, "mt-auto h-12 w-12 shrink-0", state(false))}><Icon name="theme" className="h-5 w-5" /></button>
      </header>

      <div ref={sheet} className="tabs fixed inset-x-0 bottom-0 z-50 bg-night pb-[env(safe-area-inset-bottom)] lg:hidden">
        {more && (
          <div className="on-night pop absolute inset-x-2 bottom-full mb-2 rounded-3xl border border-night-line bg-night p-2 shadow-float">
            {TOOLS.map((t) => (
              <Link key={t.id} href={t.carries ? t.href + setting : t.href} aria-current={t.id === space ? "page" : undefined} onClick={() => setMore(false)}
                className={clsx("flex items-center gap-3.5 rounded-2xl p-3", RING, t.id === space && "bg-night-2")}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-night-2 text-signal"><Icon duo name={t.icon} className="h-[22px] w-[22px]" /></span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium text-night-ink">{t.title}</span>
                  <span className="block text-xs leading-relaxed text-night-quiet">{t.text}</span>
                </span>
              </Link>
            ))}
            <span aria-hidden className="mx-3 my-1 block border-t border-night-line" />
            <button type="button" onClick={toggleTheme} className={clsx("flex w-full items-center gap-3.5 rounded-2xl p-3 text-left text-[15px] text-night-ink", RING)}>
              <span className="grid h-10 w-10 shrink-0 place-items-center text-night-quiet"><Icon name="theme" className="h-5 w-5" /></span>Thème clair ou sombre
            </button>
          </div>
        )}
        <nav aria-label="Espaces de travail" className="mx-auto grid h-16 max-w-lg grid-cols-5 gap-1 p-1.5">
          {MAIN.map((s) => link(s, ""))}
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className={clsx(ENTRY, state(inTools || more))}><Icon duo={inTools || more} name="tools" className="h-[22px] w-[22px]" />Outils</button>
        </nav>
      </div>
    </>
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
