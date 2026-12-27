import type { SimulationSystemType } from '@/features/simulation-workspace/model/modeDefinitions';
import { isFreqMode } from '@/features/simulation-workspace/model/modeDefinitions';

export type SimulationReportParams = {
  systemType: SimulationSystemType;
  gain: number;
  tau: number;
  duration: number;
  omega: number;
  zeta: number;
  kp: number;
  ki: number;
  kd: number;
  distTime: number;
  distAmp: number;
  numStr: string;
  denStr: string;
};

type Metrics = {
  overshoot: number;
  tm: number;
  tr_5: number;
};

function frNum(n: number, maxDigits = 4): string {
  return n.toLocaleString('fr-FR', {
    maximumFractionDigits: maxDigits,
    minimumFractionDigits: 0,
  });
}

function modeLabelFr(systemType: SimulationSystemType): string {
  switch (systemType) {
    case 'first':
      return 'Réponse temporelle — 1er ordre';
    case 'second':
      return 'Réponse temporelle — 2e ordre';
    case 'general':
      return 'Réponse temporelle — ordre N';
    case 'pid':
      return 'Réponse temporelle — régulation PID';
    case 'bode':
      return 'Analyse fréquentielle — Bode';
    case 'nyquist':
      return 'Analyse fréquentielle — Nyquist';
    case 'black':
      return 'Analyse fréquentielle — Black';
    default:
      return String(systemType);
  }
}

function formatParametersBlock(p: SimulationReportParams): string {
  const { systemType, gain, tau, duration, omega, zeta, kp, ki, kd, distTime, distAmp, numStr, denStr } =
    p;
  if (systemType === 'first') {
    return `- Gain K : ${frNum(gain)}\n- Constante de temps τ : ${frNum(tau)} s\n- Horizon T : ${frNum(duration)} s`;
  }
  if (systemType === 'second') {
    return `- Gain K : ${frNum(gain)}\n- Amortissement ζ : ${frNum(zeta)}\n- Pulsation naturelle ωn : ${frNum(omega)} rad/s\n- Horizon T : ${frNum(duration)} s`;
  }
  if (systemType === 'general') {
    return `- Numérateur (coeff.) : ${numStr.trim()}\n- Dénominateur (coeff.) : ${denStr.trim()}\n- Horizon T : ${frNum(duration)} s`;
  }
  if (systemType === 'pid') {
    return (
      `- Procédé : K = ${frNum(gain)}, τ = ${frNum(tau)} s\n` +
      `- Correcteur : Kp = ${frNum(kp)}, Ki = ${frNum(ki)}, Kd = ${frNum(kd)}\n` +
      `- Perturbation : instant t = ${frNum(distTime)} s, amplitude = ${frNum(distAmp)}\n` +
      `- Horizon T : ${frNum(duration)} s`
    );
  }
  return `- Gain K : ${frNum(gain)}\n- Amortissement ζ : ${frNum(zeta)}\n- Pulsation naturelle ωn : ${frNum(omega)} rad/s`;
}

function formatResultsBlock(
  systemType: SimulationSystemType,
  result: { metrics?: Metrics; omega?: number[]; magnitude?: number[] }
): string {
  if (isFreqMode(systemType)) {
    const n = result.omega?.length ?? 0;
    const mag = result.magnitude;
    let ext = '';
    if (mag && mag.length > 0) {
      const minDb = Math.min(...mag);
      const maxDb = Math.max(...mag);
      ext = `\n- Gain (dB) : min. ${frNum(minDb)} · max. ${frNum(maxDb)} sur l’échantillon courant`;
    }
    return `- Points de calcul : ${n}${ext}`;
  }
  const m = result.metrics;
  if (m && typeof m.overshoot === 'number') {
    return (
      `- Dépassement : ${frNum(m.overshoot)} %\n` +
      `- Temps de montée : ${frNum(m.tm)} s\n` +
      `- Temps de stabilisation (±5 %) : ${frNum(m.tr_5)} s`
    );
  }
  return '- Indicateurs KPI détaillés non fournis pour ce mode dans cette exécution. Les courbes temporelles restent exploitables pour lecture qualitative.';
}

function buildDeterministicAnalysis(
  systemType: SimulationSystemType,
  result: { metrics?: Metrics },
  params: SimulationReportParams
): string {
  if (isFreqMode(systemType)) {
    if (systemType === 'bode') {
      return (
        'La stabilité fréquentielle observée sur le diagramme de Bode permet d’estimer les marges de gain et de phase ' +
        'et d’orienter le réglage ou la synthèse de correcteur pour le jeu de paramètres simulé.'
      );
    }
    if (systemType === 'nyquist') {
      return (
        'Le lieu de Nyquist qualifie l’évolution du lieu de transfert par rapport au point critique et aide à ' +
        'structurer une analyse de stabilité en cohérence avec le modèle paramétré.'
      );
    }
    return (
      'Le diagramme de Black met en regard gain et phase ; il facilite la lecture des fréquences sensibles ' +
      'et complète une revue de robustesse fréquentielle du modèle courant.'
    );
  }

  if (systemType === 'first') {
    if (params.tau <= 1) {
      return (
        'Le système du premier ordre présente une dynamique dominée par une constante de temps relativement courte : ' +
        'la montée vers le régime permanent est attendue comme rapide et sans dépassement.'
      );
    }
    if (params.tau >= 4) {
      return (
        'La réponse est fortement amortie par une constante de temps élevée : le régime permanent est atteint ' +
        'progressivement, ce qui privilégie la douceur transitoire au détriment de la vivacité.'
      );
    }
    return (
      'Le comportement observé correspond au profil classique du premier ordre : réponse monotone, temps de réponse ' +
      'corrélé à τ et au gain K simulés.'
    );
  }

  if (systemType === 'pid') {
    return (
      'La simulation intègre la boucle PID et la perturbation paramétrée. L’analyse qualitative porte sur le rejet ' +
      'de perturbation, le temps d’établissement et l’absence d’oscillations excessives selon vos critères métier.'
    );
  }

  const m = result.metrics;
  if (!m || typeof m.overshoot !== 'number') {
    return (
      'Les paramètres du modèle ont été appliqués de façon cohérente ; pour une interprétation chiffrée des ' +
      'transitoires, privilégier les modes disposant d’indicateurs KPI ou une lecture directe des courbes.'
    );
  }

  const os = m.overshoot;
  if (os > 20) {
    return (
      'Le système présente une réponse dynamique marquée avec un dépassement significatif. ' +
      'Si le critère dépassement est contractuel, envisager un renforcement de l’amortissement ou une adaptation de boucle.'
    );
  }
  if (os > 8) {
    return (
      'Le système présente une réponse rapide avec un dépassement modéré, typique d’un compromis vivacité / confort ' +
      'sur la consigne simulée.'
    );
  }
  if (os > 1) {
    return (
      'La réponse reste rapide avec un dépassement contenu ; le comportement transitoire reste exploitable pour la ' +
      'plupart des exigences de régulation courantes.'
    );
  }
  return (
    'La réponse est peu oscillante avec un dépassement très limité : comportement transitoire apaisé, favorable ' +
    'lorsque la sobriété du transitoire prime sur la vivacité maximale.'
  );
}

export function buildSimulationReportMarkdown(
  params: SimulationReportParams,
  result: any
): string {
  const generatedAt = new Date().toLocaleString('fr-FR', {
    dateStyle: 'long',
    timeStyle: 'short',
  });

  const lines: string[] = [
    '# AutoLab Pro — Rapport de simulation',
    '',
    '## Informations de session',
    '',
    `- Date et heure de génération du rapport : ${generatedAt}`,
    `- Mode de simulation : ${modeLabelFr(params.systemType)}`,
    `- État de l’espace de travail : résultat courant disponible (graphiques, exports et comparaisons selon le mode)`,
    '',
    '## Paramètres actifs',
    '',
    formatParametersBlock(params),
    '',
    '## Résultats',
    '',
    formatResultsBlock(params.systemType, result),
    '',
    '## Synthèse d’analyse',
    '',
    buildDeterministicAnalysis(params.systemType, result, params),
    '',
    '---',
    '',
    '*Document généré par AutoLab Pro (Phase 1 — rapport structuré côté interface, sans assistance externe).*',
  ];

  return lines.join('\n');
}

export function downloadSimulationReportMarkdown(content: string, filename = 'rapport_simulation.md'): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
