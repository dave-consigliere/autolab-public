/** Pictogrammes au trait, sur une grille de 24. */
const PATHS = {
  undo: "M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2",
  redo: "m15 7 5 5-5 5M20 12H10a5 5 0 0 0 0 10h2",
  tidy: "M3 5h7v5H3zM14 5h7v5h-7zM14 15h7v5h-7zM10 7.5h4M17.5 10v5",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  copy: "M9 9h11v11H9zM15 9V4H4v11h5",
  chevron: "M9 5l7 7-7 7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  rotate: "M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6",
  file: "M6 3h8l5 5v13H6zM14 3v5h5",
  measures: "M4 4v16h16M8 15l3-4 3 2 5-7M8 15v.1M11 11v.1M14 13v.1",
  wand: "M5 19 15 9M17 3v4M15 5h4M8 4v3M6.5 5.5h3M19 12v3M17.5 13.5h3",
  upload: "M12 16V5M7 9l5-5 5 5M4 20h16",
  chip: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4",
  play: "M7 4v16l13-8z",
  pause: "M8 5v14M16 5v14",
  reset: "M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5",
  tools: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6",
  rig: "M4 20h16M12 20 9.2 9.8M8.5 9.8a3 3 0 1 1 .1 0",
  matrix: "M7 4H4v16h3M17 4h3v16h-3M9.5 9v.1M14.5 9v.1M9.5 15v.1M14.5 15v.1",
  link: "M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.8v.2",
  theme: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 3v18M12 7h6M12 12h9M12 17h6",
  down: "m6 9 6 6 6-6",
  close: "M6 6l12 12M18 6 6 18",
  export: "M12 4v11M7 11l5 5 5-5M4 20h16",
  freeze: "M3 17c4 0 4-10 8-10s4 10 10 10M3 21h18",
  history: "M4 12a8 8 0 1 1 2.5 5.8M4 12l-2-2M4 12l2.5-2M12 8v4l3 2",
  examples: "M4 5h16M4 12h16M4 19h10",
  "step-input": "M3 18h7V6h11",
  ramp: "M3 19h5L19 6",
  sine: "M3 12c3-10 6-10 9 0s6 10 9 0",
  saturation: "M3 18h5l8-12h5",
  delay: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16M12 9v4l2.5 2M9.5 2h5",
  disturbance: "M3 7h8v11h10M15 7l3-3M18 7V4h-3",
  sum: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v10M7 12h10",
  gain: "M5 4v16l15-8z",
  pid: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  "first-order": "M3 20c3-11 7-13 18-13",
  "second-order": "M3 20C6 1 9 3 11 9s4 1 5 0 3 0 5 0",
  integrator: "M16 5c-3-3-5 0-4 7s-1 10-4 7",
  transfer: "M5 12h14M9 7h6M8 17h8",
  scope: "M3 5h18v14H3zM6 14c2-8 4-8 6-3s4 2 6 0",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "h-4 w-4" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
