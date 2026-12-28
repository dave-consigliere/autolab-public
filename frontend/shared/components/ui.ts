/** Styles communs aux deux espaces de travail. */
export const FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface";

export const CARD = "panel p-4";

export const BUTTON = `rounded-xl border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-ink-2 hover:bg-field disabled:pointer-events-none disabled:opacity-40 ${FOCUS}`;

/** Bouton d'une barre d'outils, sans cadre. */
export const TOOL = `flex h-9 min-w-9 items-center justify-center gap-2 rounded-xl px-2.5 text-sm font-medium whitespace-nowrap text-ink transition-colors hover:bg-ink/6 disabled:pointer-events-none disabled:opacity-35 ${FOCUS}`;

export const TOOLBAR = "flex items-center gap-0.5 rounded-2xl border border-line bg-surface/90 p-1 backdrop-blur-xl";

export const PRIMARY = `inline-flex items-center rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-surface transition-colors hover:bg-ink/85 disabled:pointer-events-none disabled:opacity-40 ${FOCUS}`;
