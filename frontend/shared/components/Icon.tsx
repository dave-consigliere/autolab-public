import type { Icon as Drawing } from "@phosphor-icons/react";
import {
  ArrowClockwiseIcon, ArrowCounterClockwiseIcon, ArrowLeftIcon, ArrowRightIcon, ArrowsOutSimpleIcon, ArrowSquareOutIcon, ArrowUUpLeftIcon, ArrowUUpRightIcon,
  BoundingBoxIcon, BracketsSquareIcon, CaretDownIcon, CaretRightIcon, ChalkboardTeacherIcon, ChartScatterIcon, CheckIcon, CircleHalfIcon, ClockCounterClockwiseIcon, CopyIcon,
  CpuIcon, ExportIcon, FileIcon, FlaskIcon, FlowArrowIcon, GraduationCapIcon, HouseIcon, ImageSquareIcon, LinkSimpleIcon, MagicWandIcon,
  MagnifyingGlassIcon, MetronomeIcon, MinusIcon, PauseIcon, PlayIcon, PlusIcon, PrinterIcon, PushPinIcon, QuestionIcon, RowsIcon, SelectionPlusIcon, SelectionSlashIcon, SnowflakeIcon, SpiralIcon,
  SquaresFourIcon, StackIcon, TrashIcon, TreeStructureIcon, UploadSimpleIcon, WarningIcon, XIcon,
} from "@phosphor-icons/react/dist/ssr";

/** Pictogrammes de l'interface, tirés de Phosphor (licence MIT). */
const INTERFACE = {
  home: HouseIcon, lab: FlaskIcon, blocks: FlowArrowIcon, learn: GraduationCapIcon, measures: ChartScatterIcon, chip: CpuIcon, matrix: BracketsSquareIcon,
  rig: MetronomeIcon, MinusIcon, tools: SquaresFourIcon, theme: CircleHalfIcon, phase: SpiralIcon, minus: MinusIcon, plus: PlusIcon, teach: ChalkboardTeacherIcon,
  undo: ArrowUUpLeftIcon, redo: ArrowUUpRightIcon, tidy: TreeStructureIcon, trash: TrashIcon, copy: CopyIcon, rotate: ArrowClockwiseIcon, file: FileIcon,
  chevron: CaretRightIcon, down: CaretDownIcon, back: ArrowLeftIcon, direction: ArrowRightIcon, ArrowRightIcon, check: CheckIcon, close: XIcon, warning: WarningIcon, search: MagnifyingGlassIcon, help: QuestionIcon,
  wand: MagicWandIcon, upload: UploadSimpleIcon, play: PlayIcon, PlusIcon, pause: PauseIcon, reset: ArrowCounterClockwiseIcon, link: LinkSimpleIcon,
  export: ExportIcon, print: PrinterIcon, picture: ImageSquareIcon, freeze: SnowflakeIcon, SpiralIcon, history: ClockCounterClockwiseIcon, examples: StackIcon,
  group: BoundingBoxIcon, ungroup: SelectionSlashIcon, open: ArrowSquareOutIcon, select: SelectionPlusIcon, pin: PushPinIcon, split: RowsIcon, expand: ArrowsOutSimpleIcon,
} as const;

/**
 * Pictogrammes des blocs, dessinés sur une grille de 24 comme de petites courbes.
 * Le second tracé, s'il existe, est la surface sous la courbe ou le corps du bloc : il est posé en transparence.
 */
const SIGNALS = {
  "step-input": ["M3 18h7V7h11", "M10 18V7h11v11z"],
  constant: ["M3 9h18", "M3 9h18v9H3z"],
  ramp: ["M3 18h4L20 6", "M7 18 20 6v12z"],
  sine: ["M3 12c3-9 6-9 9 0s6 9 9 0", "M3 12c3-9 6-9 9 0s6 9 9 0z"],
  pulse: ["M3 18h3.500V7H12v11h5.500V7H21", "M6.500 18V7H12v11zM17.500 18V7H21v11z"],
  disturbance: ["M3 8h8v9h10M18 8V3.500M15.700 5.700 18 8l2.300-2.300", "M3 8h8v9H3z"],
  sum: ["M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17M12 8.500v7M8.500 12h7", "M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17"],
  gain: ["M6 4.500v15L19.500 12z", "M6 4.500v15L19.500 12z"],
  saturation: ["M3 17.500h4.500l9-11H21", "M7.500 17.500l9-11H21v11z"],
  pid: ["M4 7.500h7.500M16.500 7.500H20M4 16.500h3.500M12.500 16.500H20M14 10a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M10 19a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5", "M14 10a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M10 19a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5"],
  "first-order": ["M3 19C6 10 10 7 21 7", "M3 19C6 10 10 7 21 7v12z"],
  "second-order": ["M3 19C6 2 9 3.500 11 9s4 1.500 5 .500 3-.500 5-.500", "M3 19C6 2 9 3.500 11 9s4 1.500 5 .500 3-.500 5-.500v10z"],
  integrator: ["M16.500 5.500c-3-3-5 0-4.200 6.500s-1.300 9.500-4.300 6.500", ""],
  transfer: ["M5 12h14M9 7h6M7.500 17h9", ""],
  delay: ["M12 20.500a7.500 7.500 0 1 0 0-15 7.500 7.500 0 0 0 0 15M12 9v4l2.500 1.500M9.500 2.500h5", "M12 20.500a7.500 7.500 0 1 0 0-15 7.500 7.500 0 0 0 0 15"],
  scope: ["M5 4.500h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2M6 14.500c2-7.500 4-7.500 6-3s4 2 6 .500", "M5 4.500h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2"],
  product: ["M6.500 6.500l11 11M17.500 6.500l-11 11", ""],
  function: ["M4 5c2 16 14 16 16 0", "M4 5c2 16 14 16 16 0z"],
  minmax: ["M4 18 12 7l8 11M4 5.500h16", "M4 18 12 7l8 11z"],
  "dead-zone": ["M3 19.500 8 12h8l5-7.500", ""],
  compare: ["M7 5l10 7-10 7", "M7 5l10 7-10 7z"],
  gate: ["M6 5h5a7 7 0 0 1 0 14H6zM2.500 9H6M2.500 15H6M18 12h3.500", "M6 5h5a7 7 0 0 1 0 14H6z"],
  relay: ["M3 18h11V6h7M10 18V6h4", "M10 18V6h4v12z"],
  switch: ["M3 6h5M3 18h5M9.500 6.800 16 12h5", ""],
  latch: ["M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M9 9h6M9 15h6", "M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2"],
  subsystem: ["M10 9h9a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2M16 5.500V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2", "M10 9h9a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2"],
  inport: ["M3 12h10M9 8l4 4-4 4M17.500 5v14", ""],
  outport: ["M6.500 5v14M11 12h10M17 8l4 4-4 4", ""],
} as const;

export type IconName = keyof typeof INTERFACE | keyof typeof SIGNALS;

/** `duo` : deux tons, pour les grands pictogrammes et l'espace courant. */
export function Icon({ name, className = "h-[18px] w-[18px]", duo = false }: { name: IconName; className?: string; duo?: boolean }) {
  if (name in INTERFACE) {
    const Shape: Drawing = INTERFACE[name as keyof typeof INTERFACE];
    return <Shape aria-hidden weight={duo ? "duotone" : "regular"} className={`shrink-0 ${className}`} />;
  }
  const [line, body] = SIGNALS[name as keyof typeof SIGNALS];
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {body && <path d={body} fill="currentColor" stroke="none" opacity={0.24} />}
      <path d={line} />
    </svg>
  );
}

/** Le signe d'AutoLab : une réponse qui dépasse, puis se pose. */
export const Mark = ({ className = "h-7 w-7" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 20C6 1 9 3 11 9s4 1 5 0 3 0 5 0" />
  </svg>
);
