import type { BlockDefinition } from './blockTypes';

export const BLOCK_LIBRARY: BlockDefinition[] = [
  {
    kind: 'step-input',
    label: 'Entrée échelon',
    description: 'Générateur de consigne (échelon) pour la chaîne.',
    badge: 'Source',
    inputs: 0,
    outputs: 1,
    defaultParams: { amplitude: 1 },
  },
  {
    kind: 'first-order',
    label: 'Système 1er ordre',
    description: 'Procédé \(K, \\tau\) pour réponse temporelle.',
    badge: 'Procédé',
    inputs: 1,
    outputs: 1,
    defaultParams: { K: 2, tau: 1.5, duration: 10 },
  },
  {
    kind: 'second-order',
    label: 'Système 2e ordre',
    description: 'Procédé \(K, \\zeta, \\omega_n\) pour dynamique oscillatoire.',
    badge: 'Procédé',
    inputs: 1,
    outputs: 1,
    defaultParams: { K: 2, zeta: 0.4, omega_n: 5, duration: 12 },
  },
  {
    kind: 'pid',
    label: 'Correcteur PID',
    description: 'Régulateur \(Kp, Ki, Kd\) en boucle simple.',
    badge: 'Commande',
    inputs: 1,
    outputs: 1,
    defaultParams: { Kp: 2, Ki: 1, Kd: 0, duration: 15 },
  },
  {
    kind: 'sum',
    label: 'Sommateur',
    description: 'Point de somme (utile pour perturbations et boucles).',
    badge: 'Opérateur',
    inputs: 2,
    outputs: 1,
    defaultParams: {},
  },
  {
    kind: 'disturbance',
    label: 'Perturbation',
    description: 'Injection d’un échelon perturbateur \(A\) à \(t_0\).',
    badge: 'Perturbation',
    inputs: 0,
    outputs: 1,
    defaultParams: { amplitude: -1, time: 5 },
  },
  {
    kind: 'scope',
    label: 'Sortie / Scope',
    description: 'Visualisation de la réponse (courbe et indicateurs).',
    badge: 'Mesure',
    inputs: 1,
    outputs: 0,
    defaultParams: {},
  },
];

export const BLOCK_DEFINITIONS_BY_KIND = Object.fromEntries(
  BLOCK_LIBRARY.map((b) => [b.kind, b])
) as Record<string, BlockDefinition>;

