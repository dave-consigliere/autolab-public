import type { Edge, Node } from 'reactflow';
import type { BlockKind, ModelingNodeData } from './blockTypes';
import {
  buildFirstOrderPayload,
  buildPidPayload,
  buildSecondOrderPayload,
} from '@/features/simulation-workspace/model/simulationModel';

export type MappedSimulation =
  | { ok: true; mode: 'first' | 'second' | 'pid'; payload: unknown }
  | { ok: false; message: string };

type Graph = {
  nodes: Array<Node<ModelingNodeData>>;
  edges: Edge[];
};

function kindCounts(nodes: Array<Node<ModelingNodeData>>) {
  const counts: Partial<Record<BlockKind, number>> = {};
  for (const n of nodes) {
    counts[n.data.kind] = (counts[n.data.kind] ?? 0) + 1;
  }
  return counts;
}

function buildOutgoingIndex(edges: Edge[]) {
  const out = new Map<string, Edge[]>();
  for (const e of edges) {
    const arr = out.get(e.source) ?? [];
    arr.push(e);
    out.set(e.source, arr);
  }
  return out;
}

function buildIncomingIndex(edges: Edge[]) {
  const incoming = new Map<string, Edge[]>();
  for (const e of edges) {
    const arr = incoming.get(e.target) ?? [];
    arr.push(e);
    incoming.set(e.target, arr);
  }
  return incoming;
}

function findSingleNode(
  nodes: Array<Node<ModelingNodeData>>,
  kind: BlockKind
) {
  return nodes.find((n) => n.data.kind === kind) ?? null;
}

function followSingleChain(
  startId: string,
  nodesById: Map<string, Node<ModelingNodeData>>,
  outgoing: Map<string, Edge[]>
): Array<Node<ModelingNodeData>> | null {
  const visited = new Set<string>();
  const chain: Array<Node<ModelingNodeData>> = [];
  let currentId: string | null = startId;
  while (currentId) {
    if (visited.has(currentId)) return null;
    visited.add(currentId);
    const n = nodesById.get(currentId);
    if (!n) return null;
    chain.push(n);
    const nextEdges: Edge[] = outgoing.get(currentId) ?? [];
    if (nextEdges.length === 0) break;
    if (nextEdges.length > 1) return null;
    currentId = nextEdges[0].target;
  }
  return chain;
}

function labelForChain(chain: Array<Node<ModelingNodeData>>) {
  return chain.map((n) => n.data.label).join(' → ');
}

export function mapDiagramToSimulation(graph: Graph): MappedSimulation {
  const nodes = graph.nodes;
  const edges = graph.edges;

  if (nodes.length === 0) {
    return {
      ok: false,
      message:
        "Aucun bloc n’est présent. Glissez des blocs depuis la bibliothèque pour construire un modèle.",
    };
  }

  const counts = kindCounts(nodes);
  if ((counts['step-input'] ?? 0) !== 1) {
    return {
      ok: false,
      message:
        "Le modèle doit contenir exactement une « Entrée échelon » pour l’instant (Phase 1).",
    };
  }
  if ((counts['scope'] ?? 0) !== 1) {
    return {
      ok: false,
      message:
        "Le modèle doit contenir exactement une « Sortie / Scope » pour l’instant (Phase 1).",
    };
  }

  const step = findSingleNode(nodes, 'step-input');
  const scope = findSingleNode(nodes, 'scope');
  if (!step || !scope) {
    return {
      ok: false,
      message:
        "Modèle incomplet : ajoutez une « Entrée échelon » et une « Sortie / Scope ».",
    };
  }

  const outgoing = buildOutgoingIndex(edges);
  const incoming = buildIncomingIndex(edges);
  const nodesById = new Map(nodes.map((n) => [n.id, n]));

  if ((incoming.get(step.id) ?? []).length > 0) {
    return {
      ok: false,
      message:
        "L’« Entrée échelon » ne doit pas avoir de connexion entrante. Vérifiez le câblage.",
    };
  }
  if ((outgoing.get(scope.id) ?? []).length > 0) {
    return {
      ok: false,
      message:
        "La « Sortie / Scope » ne doit pas avoir de connexion sortante. Vérifiez le câblage.",
    };
  }

  const chain = followSingleChain(step.id, nodesById, outgoing);
  if (!chain) {
    return {
      ok: false,
      message:
        'Le modèle contient une branche ou une boucle. Pour la Phase 1, utilisez une chaîne simple (sans branches).',
    };
  }
  const last = chain[chain.length - 1];
  if (last.id !== scope.id) {
    return {
      ok: false,
      message:
        "La chaîne ne termine pas sur la « Sortie / Scope ». Reliez le dernier bloc à la sortie.",
    };
  }

  // Phase 1: supported patterns
  // - Step → FirstOrder → Scope
  // - Step → SecondOrder → Scope
  // - Step → PID → FirstOrder → Scope (optional Disturbance anywhere before FirstOrder)
  // - Step → PID → SecondOrder → Scope (optional Disturbance anywhere before SecondOrder)
  //
  // Sum blocks are allowed on canvas, but not executable yet (Phase 2).
  const unsupportedKinds = chain.filter((n) =>
    ['sum'].includes(n.data.kind)
  );
  if (unsupportedKinds.length > 0) {
    return {
      ok: false,
      message:
        "Le bloc « Sommateur » est disponible pour la modélisation, mais la simulation automatique de boucles/sommes n’est pas encore incluse en Phase 1. Essayez une chaîne directe Entrée → (PID) → Système → Scope.",
    };
  }

  const kinds = chain.map((n) => n.data.kind);
  const chainLabel = labelForChain(chain);

  const disturbance = chain.find((n) => n.data.kind === 'disturbance');

  const systemNode =
    chain.find((n) => n.data.kind === 'first-order') ??
    chain.find((n) => n.data.kind === 'second-order');
  if (!systemNode) {
    return {
      ok: false,
      message:
        "Ajoutez un bloc « Système 1er ordre » ou « Système 2e ordre » dans la chaîne pour pouvoir simuler.",
    };
  }

  const pidNode = chain.find((n) => n.data.kind === 'pid') ?? null;

  const pidIndex = pidNode ? kinds.indexOf('pid') : -1;
  const systemIndex = kinds.indexOf(systemNode.data.kind);
  if (systemIndex < 0) {
    return {
      ok: false,
      message:
        "Le système n’a pas été trouvé dans la chaîne. Vérifiez le câblage.",
    };
  }

  if (pidNode && pidIndex !== 1) {
    return {
      ok: false,
      message:
        "Pour la Phase 1, le correcteur PID doit être directement après l’entrée (Entrée → PID → ...).",
    };
  }

  if (systemIndex < 1 || systemIndex > 2) {
    return {
      ok: false,
      message:
        'Chaîne non supportée en Phase 1. Modèles acceptés : Entrée → Système → Scope, ou Entrée → PID → Système → Scope.',
    };
  }

  if (pidNode && systemIndex !== 2) {
    return {
      ok: false,
      message:
        "Pour la Phase 1, le système doit venir juste après le PID (Entrée → PID → Système → Scope).",
    };
  }

  // Enforce disturbance placement: optional, but only meaningful with PID in Phase 1
  if (disturbance && !pidNode) {
    return {
      ok: false,
      message:
        "La perturbation est supportée en Phase 1 uniquement dans un scénario de régulation (avec un bloc PID).",
    };
  }

  if (!pidNode) {
    if (systemNode.data.kind === 'first-order') {
      const p = systemNode.data.params as any;
      return {
        ok: true,
        mode: 'first',
        payload: buildFirstOrderPayload(p.K, p.tau, p.duration),
      };
    }
    const p = systemNode.data.params as any;
    return {
      ok: true,
      mode: 'second',
      payload: buildSecondOrderPayload(p.K, p.omega_n, p.zeta, p.duration),
    };
  }

  // PID scenarios reuse existing backend contract:
  // backend expects process_K/process_tau from a 1st-order process.
  // For phase 1, we map:
  // - First-order process: process_K = K, process_tau = tau
  // - Second-order process: approximate by mapping omega/zeta to an equivalent tau for a believable MVP.
  const pidParams = pidNode.data.params as any;
  const distAmp = disturbance ? (disturbance.data.params as any).amplitude : 0;
  const distTime = disturbance ? (disturbance.data.params as any).time : 0;

  if (systemNode.data.kind === 'first-order') {
    const sys = systemNode.data.params as any;
    return {
      ok: true,
      mode: 'pid',
      payload: buildPidPayload(
        sys.K,
        sys.tau,
        pidParams.Kp,
        pidParams.Ki,
        pidParams.Kd,
        pidParams.duration,
        distTime,
        distAmp
      ),
    };
  }

  // Second-order → equivalent first-order approximation for PID endpoint.
  const sys2 = systemNode.data.params as any;
  const tauEq = 2 / Math.max(0.2, sys2.zeta * sys2.omega_n);
  return {
    ok: true,
    mode: 'pid',
    payload: buildPidPayload(
      sys2.K,
      tauEq,
      pidParams.Kp,
      pidParams.Ki,
      pidParams.Kd,
      pidParams.duration,
      distTime,
      distAmp
    ),
  };
}

export function explainMappedSimulation(mapping: MappedSimulation): string {
  if (!mapping.ok) return mapping.message;
  if (mapping.mode === 'first')
    return 'Exécution : simulation temporelle (1er ordre).';
  if (mapping.mode === 'second')
    return 'Exécution : simulation temporelle (2e ordre).';
  return 'Exécution : régulation PID (procédé 1er ordre ou approximation).';
}

