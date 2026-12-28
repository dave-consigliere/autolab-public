import {
  Behaviour, degree, Diagram, DiagramBlock, isZero, Op, parsePoly, pidTransfer, ProbeResult, simulateDiagram, Stability, TransferFunction,
} from "@/shared/lib/engine";
import { BlockKind, DEFINITIONS, inputsOf, Params } from "./blockDefinitions";

/** Le schéma tel qu'il est calculé et enregistré, sans rien de l'affichage. */
export interface ModelNode {
  id: string;
  kind: BlockKind;
  params: Params;
  /** Nom choisi par l'utilisateur. */
  label?: string;
  /** Sous-système qui contient le bloc. Absent : schéma principal. */
  parent?: string;
}
export interface ModelEdge {
  source: string;
  /** Numéro de la sortie d'un sous-système. Absent : la première. */
  output?: number;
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
  | { ok: true; duration: number; stability: Stability; scopes: ScopeResult[]; reference: string | null; notices: string[]; delayed: boolean; saturates: boolean; hybrid: boolean; behaviour: Behaviour | null }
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

/** Opération d'un bloc mathématique ou logique, ou message si ses réglages se contredisent. Null pour un bloc linéaire. */
function blockOp(kind: BlockKind, p: Params): Op | string | null {
  const n = (key: string) => Number(p[key]);
  switch (kind) {
    case "product": return { type: p.op === "div" ? "divide" : "product" };
    case "function": return { type: "function", fn: p.fn } as Op;
    case "minmax": return { type: p.keep === "max" ? "max" : "min" };
    case "dead-zone": return n("min") < n("max") ? { type: "dead-zone", low: n("min"), high: n("max") } : "le seuil bas doit être inférieur au seuil haut.";
    case "relay": return n("off") <= n("on") ? { type: "relay", on: n("on"), off: n("off"), high: n("high"), low: n("low") } : "le relâchement doit se faire sous le seuil d’enclenchement.";
    case "compare": return { type: "compare", test: p.test } as Op;
    case "gate": return { type: "gate", gate: p.gate } as Op;
    case "switch": case "latch": return { type: kind };
    default: return null;
  }
}

/** Nom d'un bloc, numéroté s'il en existe plusieurs du même type au même endroit. */
export function nameOf(nodes: ModelNode[], id: string): string {
  const node = nodes.find((n) => n.id === id);
  if (!node) return "?";
  if (node.label) return node.label;
  const { label } = DEFINITIONS[node.kind];
  if (node.kind === "inport" || node.kind === "outport") return `${label} ${Number(node.params.index) + 1}`;
  const same = nodes.filter((n) => n.kind === node.kind && n.parent === node.parent && !n.label);
  return same.length > 1 ? `${label} ${same.indexOf(node) + 1}` : label;
}

/** Nom précédé des sous-systèmes qui le contiennent. */
function pathOf(nodes: ModelNode[], id: string): string {
  const parent = nodes.find((n) => n.id === id)?.parent;
  return (parent ? `${pathOf(nodes, parent)} › ` : "") + nameOf(nodes, id);
}

/** Port d'un sous-système : son entrée ou sa sortie numéro `index`, dessinée à l'intérieur. */
const portOf = (nodes: ModelNode[], kind: "inport" | "outport", parent: string, index: number) =>
  nodes.find((n) => n.kind === kind && n.parent === parent && Number(n.params.index) === index);

/** Remonte un signal à travers les frontières des sous-systèmes jusqu'au bloc qui le produit. */
export function originOf({ nodes, edges }: Pick<Model, "nodes" | "edges">, start: { source: string; output?: number }): string | null {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let at: { source: string; output?: number } | undefined = start;
  // Un signal qui traverse chaque liaison sans trouver de bloc tourne en rond.
  for (let i = 0; at && i <= edges.length; i++) {
    const node = byId.get(at.source);
    if (!node) return null;
    let target: [id: string, input: number] | null;
    if (node.kind === "subsystem") {
      const port = portOf(nodes, "outport", node.id, at.output ?? 0);
      target = port ? [port.id, 0] : null;
    } else if (node.kind === "inport") target = node.parent ? [node.parent, Number(node.params.index)] : null;
    else return node.id;
    at = target ? edges.find((e) => e.target === target[0] && e.input === target[1]) : undefined;
  }
  return null;
}

/** Le même schéma sans sous-systèmes : chaque liaison part d'un vrai bloc et arrive sur un vrai bloc. */
export function flatten(m: Pick<Model, "nodes" | "edges">): { nodes: ModelNode[]; edges: ModelEdge[] } {
  const nodes = m.nodes.filter((n) => DEFINITIONS[n.kind].badge !== "Structure");
  if (nodes.length === m.nodes.length) return m;
  const kept = new Set(nodes.map((n) => n.id));
  const edges = m.edges.filter((e) => kept.has(e.target)).flatMap((e): ModelEdge[] => {
    const source = originOf(m, e);
    return source ? [{ source, target: e.target, input: e.input }] : [];
  });
  return { nodes, edges };
}

const MAX_NOTICES = 4;

export function runModel(model: Model): ModelResult {
  const { nodes, edges } = flatten(model);
  const name = (id: string) => pathOf(model.nodes, id);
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
    n.kind === "scope" ? `« ${name(n.id)} » n’est reliée à rien.` : `« ${name(n.id)} » ne mène à aucune sortie : ce bloc est ignoré.`);

  const diagram: Diagram = { sources: [], blocks: [], probes: wired.map((s) => s.id) };
  for (const n of nodes) {
    if (!used.has(n.id)) continue;
    const p = n.params;
    if (DEFINITIONS[n.kind].badge === "Source") {
      const reference = n.kind !== "disturbance";
      diagram.sources.push({
        id: n.id, amplitude: Number(n.kind === "ramp" ? p.slope : p.amplitude), time: reference ? 0 : Number(p.time),
        role: reference ? "reference" : "disturbance",
        ...(n.kind === "ramp" && { wave: "ramp" }), ...(n.kind === "sine" && { wave: "sine", omega: Number(p.omega) }),
        ...(n.kind === "pulse" && Number(p.duty) < 100 && { wave: "pulse", period: Number(p.period), duty: Number(p.duty) / 100 }),
      });
      continue;
    }
    if (n.kind === "saturation" && Number(p.min) >= Number(p.max)) {
      return { ok: false, error: `« ${name(n.id)} » : le minimum doit être inférieur au maximum.` };
    }
    const op = blockOp(n.kind, p);
    const h = blockTransfer(n.kind, p);
    if (typeof op === "string") return { ok: false, error: `« ${name(n.id)} » : ${op}` };
    if (typeof h === "string") return { ok: false, error: `« ${name(n.id)} » : ${h}` };
    const incoming = edges.filter((e) => e.target === n.id);
    // Un sommateur peut garder des entrées libres.
    if (incoming.length === 0) notices.push(`« ${name(n.id)} » ne reçoit aucun signal${op ? " : ses entrées valent 0." : " : sa sortie reste nulle."}`);
    else if (op && incoming.length < inputsOf(n.kind, p)) notices.push(`« ${name(n.id)} » a une entrée libre : elle vaut 0.`);
    diagram.blocks.push({
      id: n.id, h, ...(op && { op }),
      ...(n.kind === "delay" && { delay: Number(p.L) }), ...(n.kind === "saturation" && { limits: [Number(p.min), Number(p.max)] as [number, number] }),
      inputs: incoming.map((e): DiagramBlock["inputs"][number] => ({
        from: e.source, sign: n.kind === "sum" && String(p.signs)[e.input] === "-" ? -1 : 1, ...(op && { port: e.input }),
      })),
    });
    if (n.kind === "pid" && !inLoop(n.id, edges)) {
      notices.push(`« ${name(n.id)} » n’est pas dans une boucle : il ne corrige pas la sortie. Ramenez-la vers l’entrée « − » d’un sommateur.`);
    }
  }
  if (diagram.sources.length === 0) return { ok: false, error: "Aucune source n’alimente la sortie. Reliez un bloc source, par exemple « Entrée échelon »." };
  if (notices.length > MAX_NOTICES) notices.splice(MAX_NOTICES - 1, Infinity, `Et ${notices.length - MAX_NOTICES + 1} autres blocs à relier.`);

  const r = simulateDiagram(diagram, model.duration);
  if (!r.ok) return { ok: false, error: r.at ? `« ${name(r.at)} » : ${r.error}` : r.error };
  const constants = new Set(nodes.filter((n) => n.kind === "constant").map((n) => n.id));
  const references = diagram.sources.filter((s) => s.role === "reference");
  return {
    ok: true, duration: r.duration, stability: r.stability, behaviour: r.behaviour, notices,
    delayed: diagram.blocks.some((b) => b.delay), saturates: diagram.blocks.some((b) => b.limits), hybrid: diagram.blocks.some((b) => b.op),
    reference: (references.find((s) => !constants.has(s.id)) ?? references[0])?.id ?? null,
    scopes: r.probes.map((p) => ({ ...p, label: signalName(model, p.id) })),
  };
}

/** Nom du signal reçu par une sortie : celui de la sortie si on l'a renommée, sinon celui du bloc relié. */
function signalName({ nodes, edges }: Model, scope: string): string {
  const own = nodes.find((n) => n.id === scope)!;
  if (own.label) return own.label;
  const { source, output = 0 } = edges.find((e) => e.target === scope)!;
  const from = nodes.find((n) => n.id === source)!;
  if (from.kind !== "subsystem" || Number(from.params.outs) < 2) return pathOf(nodes, source);
  return `${pathOf(nodes, source)} · ${nameOf(nodes, portOf(nodes, "outport", source, output)?.id ?? "")}`;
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
