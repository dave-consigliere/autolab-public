import {
  degree, Diagram, DiagramBlock, isZero, parsePoly, pidTransfer, ProbeResult, simulateDiagram, Stability, TransferFunction,
} from "@/shared/lib/engine";
import { BlockKind, DEFINITIONS, Params } from "./blockDefinitions";

/** Le schéma tel qu'il est calculé et enregistré, sans rien de l'affichage. */
export interface ModelNode {
  id: string;
  kind: BlockKind;
  params: Params;
  /** Nom choisi par l'utilisateur. */
  label?: string;
}
export interface ModelEdge {
  source: string;
  target: string;
  /** Numéro de l'entrée sur le bloc d'arrivée. */
  input: number;
}
export interface Model {
  nodes: ModelNode[];
  edges: ModelEdge[];
  duration: number | null;
}

export interface ScopeResult extends ProbeResult {
  label: string;
}

export type ModelResult =
  | { ok: true; duration: number; stability: Stability; scopes: ScopeResult[]; reference: string | null; notices: string[]; delayed: boolean; saturates: boolean }
  | { ok: false; error: string };

export const MAX_SCOPES = 4;

/** Transfert d'un bloc, ou message si ses paramètres ne sont pas utilisables. */
export function blockTransfer(kind: BlockKind, p: Params): TransferFunction | string {
  const n = (key: string) => Number(p[key]);
  switch (kind) {
    case "gain": return { num: [n("K")], den: [1] };
    case "first-order": return { num: [n("K")], den: [n("tau"), 1] };
    case "second-order": {
      const w = n("omega_n");
      return { num: [n("K") * w * w], den: [1, 2 * n("zeta") * w, w * w] };
    }
    case "integrator": return { num: [n("K")], den: [1, 0] };
    case "pid": return pidTransfer({ kp: n("Kp"), ki: n("Ki"), kd: n("Kd"), tf: n("Tf") });
    case "transfer": {
      const num = parsePoly(String(p.num));
      if (!num.ok) return `numérateur illisible. ${num.error}`;
      const den = parsePoly(String(p.den));
      if (!den.ok) return `dénominateur illisible. ${den.error}`;
      if (isZero(den.poly)) return "le dénominateur ne peut pas être nul.";
      if (degree(num.poly) > degree(den.poly)) return "le degré du numérateur dépasse celui du dénominateur.";
      return { num: num.poly, den: den.poly };
    }
    default: return { num: [1], den: [1] };
  }
}

/** Nom d'un bloc, numéroté s'il en existe plusieurs du même type. */
export function nameOf(nodes: ModelNode[], id: string): string {
  const node = nodes.find((n) => n.id === id);
  if (!node) return "?";
  if (node.label) return node.label;
  const same = nodes.filter((n) => n.kind === node.kind && !n.label);
  const { label } = DEFINITIONS[node.kind];
  return same.length > 1 ? `${label} ${same.indexOf(node) + 1}` : label;
}

export function runModel({ nodes, edges, duration }: Model): ModelResult {
  const name = (id: string) => nameOf(nodes, id);
  const scopes = nodes.filter((n) => n.kind === "scope");
  if (scopes.length === 0) return { ok: false, error: "Ajoutez une « Sortie / Scope » pour choisir le signal à tracer." };
  const wired = scopes.filter((s) => edges.some((e) => e.target === s.id));
  if (wired.length === 0) return { ok: false, error: "Reliez la « Sortie / Scope » au bloc dont vous voulez voir la sortie." };

  // Seuls les blocs dont dépend une sortie comptent.
  const used = new Set<string>();
  const queue = wired.map((s) => s.id);
  while (queue.length) {
    const id = queue.pop()!;
    if (used.has(id)) continue;
    used.add(id);
    queue.push(...edges.filter((e) => e.target === id).map((e) => e.source));
  }

  const notices = nodes.filter((n) => !used.has(n.id)).map((n) =>
    n.kind === "scope" ? `« ${name(n.id)} » n'est reliée à rien.` : `« ${name(n.id)} » ne mène à aucune sortie : ce bloc est ignoré.`);

  const diagram: Diagram = { sources: [], blocks: [], probes: wired.map((s) => s.id) };
  for (const n of nodes) {
    if (!used.has(n.id)) continue;
    if (DEFINITIONS[n.kind].badge === "Source") {
      const reference = n.kind !== "disturbance";
      diagram.sources.push({
        id: n.id, amplitude: Number(n.kind === "ramp" ? n.params.slope : n.params.amplitude), time: reference ? 0 : Number(n.params.time),
        role: reference ? "reference" : "disturbance",
        ...(n.kind === "ramp" && { wave: "ramp" }), ...(n.kind === "sine" && { wave: "sine", omega: Number(n.params.omega) }),
      });
      continue;
    }
    if (n.kind === "saturation" && Number(n.params.min) >= Number(n.params.max)) {
      return { ok: false, error: `« ${name(n.id)} » : le minimum doit être inférieur au maximum.` };
    }
    const h = blockTransfer(n.kind, n.params);
    if (typeof h === "string") return { ok: false, error: `« ${name(n.id)} » : ${h}` };
    const incoming = edges.filter((e) => e.target === n.id);
    // Un sommateur peut garder des entrées libres.
    if (incoming.length === 0) notices.push(`« ${name(n.id)} » ne reçoit aucun signal : sa sortie reste nulle.`);
    diagram.blocks.push({
      id: n.id, h,
      ...(n.kind === "delay" && { delay: Number(n.params.L) }), ...(n.kind === "saturation" && { limits: [Number(n.params.min), Number(n.params.max)] as [number, number] }),
      inputs: incoming.map((e): DiagramBlock["inputs"][number] => ({
        from: e.source, sign: n.kind === "sum" && String(n.params.signs)[e.input] === "-" ? -1 : 1,
      })),
    });
    if (n.kind === "pid" && !inLoop(n.id, edges)) {
      notices.push(`« ${name(n.id)} » n'est pas dans une boucle : il ne corrige pas la sortie. Ramenez-la vers l'entrée « − » d'un sommateur.`);
    }
  }
  if (diagram.sources.length === 0) return { ok: false, error: "Aucune source n'alimente la sortie. Reliez un bloc source, par exemple « Entrée échelon »." };

  const r = simulateDiagram(diagram, duration);
  if (!r.ok) return r;
  return {
    ok: true, duration: r.duration, stability: r.stability, notices,
    delayed: diagram.blocks.some((b) => b.delay), saturates: diagram.blocks.some((b) => b.limits),
    reference: diagram.sources.find((s) => s.role === "reference")?.id ?? null,
    scopes: r.probes.map((p) => ({ ...p, label: name(edges.find((e) => e.target === p.id)!.source) })),
  };
}

function inLoop(start: string, edges: ModelEdge[]): boolean {
  const seen = new Set<string>();
  const queue = [start];
  while (queue.length) {
    const id = queue.pop()!;
    for (const e of edges) {
      if (e.source !== id) continue;
      if (e.target === start) return true;
      if (!seen.has(e.target)) {
        seen.add(e.target);
        queue.push(e.target);
      }
    }
  }
  return false;
}
