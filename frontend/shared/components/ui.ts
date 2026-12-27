/** Styles communs aux deux espaces de travail. */
export const FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface";

export const CARD = "rounded-2xl border border-line bg-surface p-4";

export const BUTTON = `rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink hover:border-accent hover:text-accent disabled:pointer-events-none disabled:opacity-40 ${FOCUS}`;

/** Bouton d'une barre d'outils, sans cadre. */
export const TOOL = `flex h-9 min-w-9 items-center justify-center gap-2 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-ink hover:bg-accent-soft hover:text-accent disabled:pointer-events-none disabled:opacity-35 ${FOCUS}`;

export const TOOLBAR = "flex items-center gap-0.5 rounded-xl border border-line bg-surface p-0.5";
